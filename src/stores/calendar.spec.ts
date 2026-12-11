// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import type { AgendaEvent, CalendarInfo } from '@/types'
import { CalendarAuthError, type TokenState } from '@/lib/googleAuth'
import { CalendarOfflineError } from '@/lib/calendarApi'

vi.mock('@/lib/firebase', () => ({ auth: { currentUser: { uid: 'u1' } }, db: {} }))
const setDocMock = vi.fn(async () => {})
vi.mock('firebase/firestore', () => ({
  doc: vi.fn(() => ({})),
  getDoc: vi.fn(async () => ({ exists: () => false })),
  setDoc: setDocMock,
}))

import { useCalendarStore, setCalendarDeps } from './calendar'

const cals: CalendarInfo[] = [
  { id: 'primary', summary: 'Eu', color: '#111', primary: true, isTrail: false },
  { id: 'trail', summary: 'Trilha Musical', color: '#8b5cf6', primary: false, isTrail: true },
  { id: 'other', summary: 'Outra', color: '#222', primary: false, isTrail: false },
]
const T = new Date(2026, 11, 9, 10, 0)
function ev(id: string, calendarId: string, start = T): AgendaEvent {
  return {
    id, calendarId, title: id, start, end: new Date(start.getTime() + 3600_000),
    color: '#000', trailId: null, extra: false, recurringEventId: null, editable: calendarId === 'trail',
  }
}

function setup(over: Record<string, unknown> = {}) {
  const state = ref<TokenState>('connected')
  const auth = { state, connect: vi.fn(async () => { state.value = 'connected' }), getToken: vi.fn(), invalidate: vi.fn(), disconnect: vi.fn() }
  const api = {
    listCalendars: vi.fn(async () => cals),
    ensureTrailCalendar: vi.fn(async () => 'trail'),
    listEvents: vi.fn(async (id: string) => (id === 'trail' ? [ev('a', 'trail')] : id === 'other' ? [ev('o', 'other')] : [ev('p', 'primary')])),
    createSlot: vi.fn(), updateSlot: vi.fn(), deleteSlot: vi.fn(),
    ...over,
  }
  setCalendarDeps({ auth, api } as never)
  const store = useCalendarStore()
  store.calendars = cals
  store.trailCalendarId = 'trail'
  store.visibleIds = ['primary', 'trail']
  return { store, api, auth }
}

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  setDocMock.mockClear()
})

describe('calendar store', () => {
  it('usa o cache dentro de 5 min e ignora com force', async () => {
    const { store, api } = setup()
    await store.loadWindow(T)
    const n = api.listEvents.mock.calls.length
    await store.loadWindow(T)
    expect(api.listEvents.mock.calls.length).toBe(n)
    await store.loadWindow(T, { force: true })
    expect(api.listEvents.mock.calls.length).toBe(n * 2)
  })

  it('offline: usa o cache do localStorage e marca offline', async () => {
    const { store, api } = setup()
    await store.loadWindow(T)
    setActivePinia(createPinia())
    const s2 = setup({ listEvents: vi.fn(async () => { throw new CalendarOfflineError() }) }).store
    await s2.loadWindow(T, { force: true })
    expect(s2.offline).toBe(true)
    expect(s2.events.map((e) => e.id).sort()).toEqual(['a', 'p'])
    expect(s2.events[0]!.start).toBeInstanceOf(Date)
    expect(api.listEvents).toHaveBeenCalled()
  })

  it('moveSlot com 401 desfaz e vira needsReconnect', async () => {
    const { store, auth } = setup({ updateSlot: vi.fn(async () => { throw new CalendarAuthError('x') }) })
    await store.loadWindow(T)
    const orig = store.events.find((e) => e.id === 'a')!
    const before = store.events
    await expect(store.moveSlot(orig, new Date(2026, 11, 10, 8), new Date(2026, 11, 10, 9), 'one')).rejects.toBeInstanceOf(CalendarAuthError)
    expect(store.events).toBe(before)
    expect(store.events.find((e) => e.id === 'a')!.start).toEqual(T)
    expect(store.tokenState).toBe('needsReconnect')
    expect(auth.invalidate).toHaveBeenCalled()
  })

  it('createSlot offline rejeita com a mensagem e não altera events', async () => {
    const { store, api } = setup()
    await store.loadWindow(T)
    store.offline = true
    const before = store.events
    await expect(store.createSlot({ trailId: null, title: 'x', start: T, end: T })).rejects.toThrow('Sem conexão: não dá para alterar a agenda agora.')
    expect(store.events).toBe(before)
    expect(api.createSlot).not.toHaveBeenCalled()
  })

  it('agendas não visíveis não aparecem em events', async () => {
    const { store } = setup()
    await store.loadWindow(T)
    expect(store.events.some((e) => e.calendarId === 'other')).toBe(false)
    await store.setVisible('other', true)
    expect(store.events.some((e) => e.calendarId === 'other')).toBe(true)
  })
})
