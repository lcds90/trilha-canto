import { CalendarApiError, type SlotInput } from '@/lib/calendarApi'
import { dropOutbox, pushOutbox, readOutbox, type OutboxItem } from '@/lib/outbox'
import { appBlock, eventIdOf, hasAppBlock, pickSlot, withAppBlock } from '@/lib/training'
import type { AgendaEvent, SessionRecord } from '@/types'

/** Esvazia a fila: primeiro grava no Firestore, depois leva para o Google Agenda. */

export interface TrainingCalendar {
  eventsOn(date: string): Promise<AgendaEvent[] | null>
  get(id: string): Promise<AgendaEvent | null>
  create(input: SlotInput): Promise<void>
  patch(ev: AgendaEvent, patch: { start?: Date; end?: Date; description?: string }): Promise<void>
  remove(ev: AgendaEvent): Promise<void>
}

export interface SyncDeps {
  uid: string
  /** `null` sem acesso ao Google: o que é da agenda espera na fila. */
  calendar: TrainingCalendar | null
  write(record: SessionRecord): Promise<{ rec: SessionRecord; written: boolean }>
  record(id: string): Promise<SessionRecord | null>
  recordsOn(date: string): Promise<SessionRecord[]>
  patchRecord(id: string, patch: Partial<SessionRecord>): Promise<void>
  dropMissed(eventId: string): Promise<void>
  trailName(trailId: string): string
  linkFor(trailId: string): string
  written(record: SessionRecord): void
}

/** Erros que repetir não resolve: segurariam a fila para sempre. */
const PERMANENT = [400, 404, 409, 410]

let chain: Promise<unknown> = Promise.resolve()

/** Em ordem, uma execução por vez; o item que falha fica na fila. */
export function flushOutbox(deps: SyncDeps): Promise<void> {
  const next = chain.then(() => run(deps))
  chain = next.catch(() => {})
  return next
}

async function run(deps: SyncDeps): Promise<void> {
  // Uma falha do Google segura só o que é da agenda (a ordem importa); as gravações no Firestore seguem
  let calendarError: { err: unknown } | null = null
  for (;;) {
    const item = readOutbox(deps.uid).find((i) => i.op === 'write' || (deps.calendar && !calendarError))
    if (!item) break
    try {
      await handle(deps, item)
    } catch (err) {
      if (!(err instanceof CalendarApiError && PERMANENT.includes(err.status))) {
        if (item.op === 'write') throw err
        calendarError = { err }
        continue
      }
      console.error('Envio descartado pelo Google Agenda', item, err)
    }
    dropOutbox(item)
  }
  if (calendarError) throw calendarError.err
}

async function handle(deps: SyncDeps, item: OutboxItem): Promise<void> {
  if (item.op === 'write') {
    const { rec, written } = await deps.write(item.record)
    // Registrado sobre um horário: o "Perdido" dele sai
    if (rec.eventId && rec.eventId !== rec.id) await deps.dropMissed(rec.eventId)
    pushOutbox(deps.uid, { op: 'event', recordId: rec.id, date: rec.date })
    if (written) deps.written(rec)
    return
  }
  const cal = deps.calendar!
  if (item.op === 'event') return sendEvent(deps, cal, item.recordId)
  if (item.op === 'restore') {
    const ev = await cal.get(item.eventId)
    if (!ev) return
    const block = appBlock({ trailName: deps.trailName(item.trailId), link: deps.linkFor(item.trailId) })
    await cal.patch(ev, { start: new Date(item.start), end: new Date(item.end), description: withAppBlock(ev.description, block) })
  } else if (item.op === 'remove') {
    const ev = await cal.get(item.eventId)
    if (ev) await cal.remove(ev)
  } else {
    const ev = await cal.get(item.eventId)
    if (!ev || hasAppBlock(ev.description)) return
    const block = appBlock({ trailName: deps.trailName(item.trailId), link: deps.linkFor(item.trailId) })
    await cal.patch(ev, { description: withAppBlock(ev.description, block) })
  }
}

async function sendEvent(deps: SyncDeps, cal: TrainingCalendar, recordId: string): Promise<void> {
  const rec = await deps.record(recordId)
  if (!rec?.trailId || rec.realStart === null || rec.realEnd === null) return
  let eventId = eventIdOf(rec) ?? (await claimSlot(deps, cal, rec))
  let existing = await cal.get(eventId)
  if (!existing && eventId !== rec.id) {
    eventId = rec.id
    await deps.patchRecord(rec.id, { eventId })
    existing = await cal.get(eventId)
  }
  const title = deps.trailName(rec.trailId)
  const block = appBlock({
    trailName: title,
    link: deps.linkFor(rec.trailId),
    training: { realStart: rec.realStart, realEnd: rec.realEnd, minutes: rec.minutes, cards: rec.cards },
  })
  const times = { start: new Date(rec.realStart), end: new Date(rec.realEnd) }
  if (existing) await cal.patch(existing, { ...times, description: withAppBlock(existing.description, block) })
  else await cal.create({ id: rec.id, trailId: rec.trailId, title, ...times, extra: true, description: block })
}

/** Decide qual evento é o do treino e grava no registro antes de escrever no Google. */
async function claimSlot(deps: SyncDeps, cal: TrainingCalendar, rec: SessionRecord): Promise<string> {
  const events = await cal.eventsOn(rec.date)
  if (!events) throw new Error('Agenda indisponível')
  const others = (await deps.recordsOn(rec.date)).filter((r) => r.id !== rec.id)
  const slot = pickSlot(events, others, rec.trailId!, new Date(rec.realStart!))
  if (!slot) {
    await deps.patchRecord(rec.id, { eventId: rec.id })
    return rec.id
  }
  await deps.dropMissed(slot.id)
  await deps.patchRecord(rec.id, { eventId: slot.id, plannedStart: slot.start.getTime(), plannedEnd: slot.end.getTime() })
  return slot.id
}
