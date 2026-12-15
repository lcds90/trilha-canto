import type { AgendaEvent, CalendarInfo } from '@/types'
import { CalendarAuthError } from '@/lib/googleAuth'

const BASE = 'https://www.googleapis.com/calendar/v3'
const TRAIL_CALENDAR_NAME = 'Trilha Musical'
const DEFAULT_COLOR = '#8b5cf6'

/** Falha de rede (fetch rejeitado): a agenda cai para o cache offline. */
export class CalendarOfflineError extends Error {
  constructor(message = 'Sem conexão com o Google Agenda') {
    super(message)
    this.name = 'CalendarOfflineError'
  }
}

/** Resposta HTTP de erro que não é 401 (403, 404, 5xx...). */
export class CalendarApiError extends Error {
  status: number
  constructor(status: number, message?: string) {
    super(message ?? `Google Agenda respondeu ${status}`)
    this.name = 'CalendarApiError'
    this.status = status
  }
}

export interface SlotInput {
  trailId: string | null
  title: string
  start: Date
  end: Date
  rrule?: string
  extra?: boolean
  /** Id escolhido pelo app (base32hex): repetir o envio não duplica o evento. */
  id?: string
  description?: string
}

export interface SlotPatch {
  start?: Date
  end?: Date
  trailId?: string | null
  title?: string
  rrule?: string | null
  description?: string
}

export type SlotScope = 'one' | 'following'

interface RawEvent {
  id: string
  status?: string
  summary?: string
  description?: string
  location?: string
  start?: { dateTime?: string; date?: string }
  end?: { dateTime?: string; date?: string }
  recurringEventId?: string
  recurrence?: string[]
  extendedProperties?: { private?: Record<string, string> }
}

/** Monta o corpo do evento enviado ao Google. */
export function toGoogleEvent(input: SlotInput): Record<string, unknown> {
  const priv: Record<string, string> = { app: 'trilha' }
  if (input.trailId) priv.trailId = input.trailId
  if (input.extra) priv.kind = 'extra'
  const body: Record<string, unknown> = {
    summary: input.title,
    start: { dateTime: input.start.toISOString() },
    end: { dateTime: input.end.toISOString() },
    extendedProperties: { private: priv },
    reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 10 }] },
  }
  if (input.id) body.id = input.id
  if (input.description !== undefined) body.description = input.description
  if (input.rrule) {
    body.recurrence = [input.rrule.startsWith('RRULE:') ? input.rrule : `RRULE:${input.rrule}`]
  }
  return body
}

function parseDate(p?: { dateTime?: string; date?: string }): Date {
  if (p?.dateTime) return new Date(p.dateTime)
  if (p?.date) {
    const [y, m, d] = p.date.split('-').map(Number)
    return new Date(y!, (m ?? 1) - 1, d ?? 1)
  }
  return new Date(NaN)
}

export function fromGoogleEvent(
  raw: RawEvent,
  calendarId: string,
  color: string,
  trailCalendarId: string,
): AgendaEvent {
  const priv = raw.extendedProperties?.private ?? {}
  const allDay = !!raw.start?.date
  return {
    id: raw.id,
    calendarId,
    title: raw.summary ?? '',
    description: raw.description,
    location: raw.location,
    start: parseDate(raw.start),
    end: parseDate(raw.end),
    color,
    trailId: priv.trailId ?? null,
    extra: priv.kind === 'extra',
    recurringEventId: raw.recurringEventId ?? null,
    editable: calendarId === trailCalendarId && !allDay,
  }
}

function untilStamp(d: Date): string {
  return d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '')
}

/** Remove UNTIL/COUNT de uma linha `RRULE:...`. */
function cleanRule(line: string): string {
  const parts = line
    .replace(/^RRULE:/, '')
    .split(';')
    .filter((p) => p && !/^(UNTIL|COUNT)=/.test(p))
  return `RRULE:${parts.join(';')}`
}

export function createCalendarApi(getToken: () => Promise<string>, fetchFn: typeof fetch = fetch) {
  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const token = await getToken()
    const headers: Record<string, string> = { Authorization: `Bearer ${token}` }
    const init: RequestInit = { method, headers }
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json'
      init.body = JSON.stringify(body)
    }
    let res: Response
    try {
      res = await fetchFn(`${BASE}${path}`, init)
    } catch {
      throw new CalendarOfflineError()
    }
    if (res.status === 401) throw new CalendarAuthError('Token do Google Agenda recusado')
    if (!res.ok) throw new CalendarApiError(res.status)
    if (res.status === 204) return undefined as T
    const text = await res.text()
    return (text ? JSON.parse(text) : undefined) as T
  }

  async function listCalendars(): Promise<CalendarInfo[]> {
    const out: CalendarInfo[] = []
    let pageToken: string | undefined
    do {
      const q = pageToken ? `?pageToken=${encodeURIComponent(pageToken)}` : ''
      const data = await call<{
        items?: {
          id: string
          summary?: string
          summaryOverride?: string
          backgroundColor?: string
          primary?: boolean
        }[]
        nextPageToken?: string
      }>('GET', `/users/me/calendarList${q}`)
      for (const c of data.items ?? []) {
        const summary = c.summaryOverride ?? c.summary ?? ''
        out.push({
          id: c.id,
          summary,
          color: c.backgroundColor ?? DEFAULT_COLOR,
          primary: !!c.primary,
          isTrail: summary === TRAIL_CALENDAR_NAME,
        })
      }
      pageToken = data.nextPageToken
    } while (pageToken)
    return out
  }

  async function ensureTrailCalendar(knownId: string | null): Promise<string> {
    const list = await listCalendars()
    if (knownId && list.some((c) => c.id === knownId)) return knownId
    // Reaproveita a agenda "Trilha Musical" já existente (outro aparelho, prefs perdidas) antes de criar outra
    const existing = list.find((c) => c.isTrail)
    if (existing) return existing.id
    const created = await call<{ id: string }>('POST', '/calendars', {
      summary: TRAIL_CALENDAR_NAME,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    })
    return created.id
  }

  async function listEvents(
    calendarId: string,
    timeMin: Date,
    timeMax: Date,
    trailCalendarId: string,
    color = DEFAULT_COLOR,
  ): Promise<AgendaEvent[]> {
    const out: AgendaEvent[] = []
    let pageToken: string | undefined
    do {
      const params = new URLSearchParams({
        singleEvents: 'true',
        orderBy: 'startTime',
        timeMin: timeMin.toISOString(),
        timeMax: timeMax.toISOString(),
      })
      if (pageToken) params.set('pageToken', pageToken)
      const data = await call<{ items?: RawEvent[]; nextPageToken?: string }>(
        'GET',
        `/calendars/${encodeURIComponent(calendarId)}/events?${params}`,
      )
      for (const raw of data.items ?? []) {
        out.push(fromGoogleEvent(raw, calendarId, color, trailCalendarId))
      }
      pageToken = data.nextPageToken
    } while (pageToken)
    return out
  }

  async function createSlot(calendarId: string, input: SlotInput): Promise<AgendaEvent> {
    try {
      const raw = await call<RawEvent>(
        'POST',
        `/calendars/${encodeURIComponent(calendarId)}/events`,
        toGoogleEvent(input),
      )
      return fromGoogleEvent(raw, calendarId, DEFAULT_COLOR, calendarId)
    } catch (err) {
      // Id já usado: o envio anterior chegou. Apagado pelo usuário, o 409 segue para quem chamou
      if (input.id && err instanceof CalendarApiError && err.status === 409) {
        const existing = await getEvent(calendarId, input.id)
        if (existing) return existing
      }
      throw err
    }
  }

  /** Um evento pelo id; `null` quando não existe mais. */
  async function getEvent(calendarId: string, id: string): Promise<AgendaEvent | null> {
    try {
      const raw = await call<RawEvent>('GET', evPath(calendarId, id))
      if (raw.status === 'cancelled') return null
      return fromGoogleEvent(raw, calendarId, DEFAULT_COLOR, calendarId)
    } catch (err) {
      if (err instanceof CalendarApiError && (err.status === 404 || err.status === 410)) return null
      throw err
    }
  }

  const evPath = (calendarId: string, id: string) =>
    `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(id)}`

  function oneBody(patch: SlotPatch): Record<string, unknown> {
    const body: Record<string, unknown> = {}
    if (patch.title !== undefined) body.summary = patch.title
    if (patch.description !== undefined) body.description = patch.description
    if (patch.start) body.start = { dateTime: patch.start.toISOString() }
    if (patch.end) body.end = { dateTime: patch.end.toISOString() }
    if (patch.trailId !== undefined) {
      // null limpa a propriedade na API de eventos
      body.extendedProperties = { private: { trailId: patch.trailId } }
    }
    return body
  }

  type Plan =
    | { kind: 'one' }
    | { kind: 'whole'; masterId: string }
    | { kind: 'split'; masterId: string; lines: string[]; idx: number }

  /** Decide como aplicar "following": instância, série inteira ou corte por UNTIL. */
  async function plan(calendarId: string, ev: AgendaEvent, scope: SlotScope): Promise<Plan> {
    if (scope !== 'following' || !ev.recurringEventId) return { kind: 'one' }
    const masterId = ev.recurringEventId
    const master = await call<RawEvent>('GET', evPath(calendarId, masterId))
    const lines = master.recurrence ?? []
    const idx = lines.findIndex((l) => l.startsWith('RRULE:'))
    if (idx < 0) return { kind: 'one' }
    if (ev.start.getTime() <= parseDate(master.start).getTime()) return { kind: 'whole', masterId }
    return { kind: 'split', masterId, lines, idx }
  }

  /** Encerra a série mestre antes da ocorrência; devolve a regra antiga (sem UNTIL/COUNT). */
  async function truncate(calendarId: string, ev: AgendaEvent, p: Plan & { kind: 'split' }) {
    const cleaned = cleanRule(p.lines[p.idx]!)
    const next = [...p.lines]
    next[p.idx] = `${cleaned};UNTIL=${untilStamp(new Date(ev.start.getTime() - 1000))}`
    await call('PATCH', evPath(calendarId, p.masterId), { recurrence: next })
    return cleaned
  }

  async function updateSlot(
    calendarId: string,
    ev: AgendaEvent,
    patch: SlotPatch,
    scope: SlotScope,
  ): Promise<void> {
    const p = await plan(calendarId, ev, scope)
    if (p.kind === 'one') {
      await call('PATCH', evPath(calendarId, ev.id), oneBody(patch))
      return
    }
    if (p.kind === 'whole') {
      const body = oneBody(patch)
      if (patch.rrule) {
        body.recurrence = [patch.rrule.startsWith('RRULE:') ? patch.rrule : `RRULE:${patch.rrule}`]
      }
      await call('PATCH', evPath(calendarId, p.masterId), body)
      return
    }
    const oldRule = await truncate(calendarId, ev, p)
    const rrule = patch.rrule !== undefined ? patch.rrule : oldRule
    const start = patch.start ?? ev.start
    const end = patch.end ?? new Date(start.getTime() + (ev.end.getTime() - ev.start.getTime()))
    const trailId = patch.trailId !== undefined ? patch.trailId : ev.trailId
    await call(
      'POST',
      `/calendars/${encodeURIComponent(calendarId)}/events`,
      toGoogleEvent({
        trailId,
        title: patch.title ?? ev.title,
        start,
        end,
        rrule: rrule ?? undefined,
        extra: ev.extra,
        description: patch.description ?? ev.description,
      }),
    )
  }

  async function deleteSlot(calendarId: string, ev: AgendaEvent, scope: SlotScope): Promise<void> {
    const p = await plan(calendarId, ev, scope)
    if (p.kind === 'one') await call('DELETE', evPath(calendarId, ev.id))
    else if (p.kind === 'whole') await call('DELETE', evPath(calendarId, p.masterId))
    else await truncate(calendarId, ev, p)
  }

  return { listCalendars, ensureTrailCalendar, listEvents, getEvent, createSlot, updateSlot, deleteSlot }
}
