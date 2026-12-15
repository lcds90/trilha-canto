import { ref } from 'vue'
import type { AgendaEvent, CalendarInfo } from '@/types'
import type { CalendarDeps } from '@/stores/calendar'
import type { TokenState } from '@/lib/googleAuth'

/** Semente do calendário falso (E2E): datas em ISO porque vêm de `window.__E2E_CALENDAR__`. */
export interface FakeCalendarSeed {
  calendars: CalendarInfo[]
  trailCalendarId: string
  events: Array<Omit<AgendaEvent, 'start' | 'end'> & { start: string | Date; end: string | Date }>
  /** Estado inicial do token; padrão 'connected'. */
  tokenState?: TokenState
  /** Não pré-carrega os horários antes de montar (os horários chegam depois da rota de abertura). */
  skipPreload?: boolean
}

/**
 * Auth e API em memória com a mesma forma de createGoogleAuth/createCalendarApi.
 * Só é carregado por import dinâmico em dev ou com VITE_E2E=true (ver main.ts).
 */
export function createFakeCalendarDeps(seed: FakeCalendarSeed): CalendarDeps {
  const state = ref<TokenState>(seed.tokenState ?? 'connected')
  const auth = {
    state,
    connect: async () => { state.value = 'connected' },
    reconnect: async () => { state.value = 'connected' },
    getToken: async () => 'fake',
    invalidate: () => {},
    preload: () => {},
    disconnect: () => { state.value = 'disconnected' },
    forget: () => { state.value = 'disconnected' },
  }

  const store: AgendaEvent[] = seed.events.map((e) => ({ ...e, start: new Date(e.start), end: new Date(e.end) }))
  let seq = 0

  const api = {
    listCalendars: async () => seed.calendars.map((c) => ({ ...c })),
    ensureTrailCalendar: async () => seed.trailCalendarId,
    listEvents: async (calendarId: string, timeMin: Date, timeMax: Date, trailCalendarId: string, color?: string) =>
      store
        .filter((e) => e.calendarId === calendarId && e.end > timeMin && e.start < timeMax)
        .map((e) => ({ ...e, color: color ?? e.color, editable: calendarId === trailCalendarId && e.editable }))
        .sort((a, b) => a.start.getTime() - b.start.getTime()),
    getEvent: async (calendarId: string, id: string) => {
      const found = store.find((e) => e.id === id && e.calendarId === calendarId)
      return found ? { ...found, editable: true } : null
    },
    createSlot: async (calendarId: string, input: { trailId: string | null; title: string; start: Date; end: Date; extra?: boolean; id?: string; description?: string }) => {
      const same = input.id ? store.find((e) => e.id === input.id && e.calendarId === calendarId) : undefined
      if (same) return { ...same }
      const ev: AgendaEvent = {
        id: input.id ?? `fake-${++seq}`, calendarId, description: input.description, title: input.title, start: input.start, end: input.end,
        color: seed.calendars.find((c) => c.id === calendarId)?.color ?? '#8b5cf6',
        trailId: input.trailId, extra: !!input.extra, recurringEventId: null, editable: true,
      }
      store.push(ev)
      return { ...ev }
    },
    updateSlot: async (calendarId: string, ev: AgendaEvent, patch: { start?: Date; end?: Date; trailId?: string | null; title?: string; description?: string }) => {
      const i = store.findIndex((e) => e.id === ev.id && e.calendarId === calendarId)
      if (i >= 0) store[i] = { ...store[i]!, ...patch }
    },
    deleteSlot: async (calendarId: string, ev: AgendaEvent) => {
      const i = store.findIndex((e) => e.id === ev.id && e.calendarId === calendarId)
      if (i >= 0) store.splice(i, 1)
    },
  }
  return { auth, api } as unknown as CalendarDeps
}
