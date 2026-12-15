// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import type { AgendaEvent, CalendarInfo } from '@/types'
import { CalendarAuthError, CalendarTokenError, CONNECTED_MARKER_KEY, type TokenState } from '@/lib/googleAuth'
import { CalendarOfflineError } from '@/lib/calendarApi'

const fbAuth = { currentUser: { uid: 'u1' } as { uid: string } | null }
vi.mock('@/lib/firebase', () => ({ auth: fbAuth, db: {} }))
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

function setup(over: Record<string, unknown> = {}, initial: TokenState = 'connected') {
  const state = ref<TokenState>(initial)
  const auth = {
    state,
    connect: vi.fn(async () => { state.value = 'connected' }),
    reconnect: vi.fn(async () => { state.value = 'connected' }),
    getToken: vi.fn(), invalidate: vi.fn(), disconnect: vi.fn(), preload: vi.fn(),
    forget: vi.fn(() => { state.value = 'disconnected' }),
  }
  const api = {
    listCalendars: vi.fn(async () => cals),
    ensureTrailCalendar: vi.fn(async () => 'trail'),
    listEvents: vi.fn(async (id: string, _from?: Date, _to?: Date) => (id === 'trail' ? [ev('a', 'trail')] : id === 'other' ? [ev('o', 'other')] : [ev('p', 'primary')])),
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
  fbAuth.currentUser = { uid: 'u1' }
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

  it('pré-carrega o script do Google ao abrir, com ou sem token', async () => {
    const { store, auth } = setup({}, 'needsReconnect')
    await store.loadWindow(T)
    expect(auth.preload).toHaveBeenCalledTimes(1)
    setActivePinia(createPinia())
    const c = setup()
    await c.store.loadWindow(T)
    expect(c.auth.preload).toHaveBeenCalledTimes(1)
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
    const updateSlot = vi.fn(async () => { throw new CalendarAuthError('x') })
    const { store, auth } = setup({ updateSlot })
    await store.loadWindow(T)
    const orig = store.events.find((e) => e.id === 'a')!
    const before = store.events
    await expect(store.moveSlot(orig, new Date(2026, 11, 10, 8), new Date(2026, 11, 10, 9), 'one')).rejects.toBeInstanceOf(CalendarAuthError)
    expect(store.events).toBe(before)
    expect(store.events.find((e) => e.id === 'a')!.start).toEqual(T)
    expect(store.tokenState).toBe('needsReconnect')
    expect(auth.invalidate).toHaveBeenCalled()
    expect(updateSlot).toHaveBeenCalledTimes(2)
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

  it('retry único: 401 e depois sucesso não desfaz', async () => {
    const updateSlot = vi.fn().mockRejectedValueOnce(new CalendarAuthError('x')).mockResolvedValueOnce(undefined)
    const { store, auth } = setup({ updateSlot })
    await store.loadWindow(T)
    const ev0 = store.events.find((e) => e.id === 'a')!
    const ns = new Date(2026, 11, 10, 8)
    await store.moveSlot(ev0, ns, new Date(2026, 11, 10, 9), 'one')
    expect(updateSlot).toHaveBeenCalledTimes(2)
    expect(auth.invalidate).toHaveBeenCalledTimes(1)
    expect(store.tokenState).toBe('connected')
    expect(store.events.find((e) => e.id === 'a')!.start).toEqual(ns)
  })

  it('CalendarOfflineError na mutação rejeita com a mensagem e mantém events', async () => {
    const { store } = setup({ deleteSlot: vi.fn(async () => { throw new CalendarOfflineError() }) })
    await store.loadWindow(T)
    const before = store.events
    await expect(store.deleteSlot(before[0]!, 'one')).rejects.toThrow('Sem conexão: não dá para alterar a agenda agora.')
    expect(store.events).toBe(before)
  })

  it('desconectado mas já conectou antes: mostra o cache', async () => {
    const { store } = setup()
    await store.loadWindow(T)
    localStorage.setItem(CONNECTED_MARKER_KEY, 'true')
    setActivePinia(createPinia())
    const s2 = setup({}, 'disconnected').store
    await s2.loadWindow(T)
    expect(s2.events.map((e) => e.id).sort()).toEqual(['a', 'p'])
  })

  it('após mutação, falha offline do reload mantém os eventos (cache stale)', async () => {
    const listEvents = vi.fn(async (id: string) => (id === 'trail' ? [ev('a', 'trail')] : []))
    const { store, api } = setup({ listEvents, updateSlot: vi.fn(async () => {}) })
    await store.loadWindow(T)
    api.listEvents.mockImplementation(async () => { throw new CalendarOfflineError() })
    await store.moveSlot(store.events[0]!, new Date(2026, 11, 10, 8), new Date(2026, 11, 10, 9), 'one')
    await vi.waitFor(() => expect(store.offline).toBe(true))
    expect(store.events.length).toBe(1)
  })

  it('load servido só do cache não altera offline', async () => {
    const { store } = setup()
    await store.loadWindow(T)
    store.offline = true
    await store.loadWindow(T)
    expect(store.offline).toBe(true)
  })

  it('tokenState espelha auth.state desde a criação', () => {
    const { store } = setup({}, 'needsReconnect')
    expect(store.tokenState).toBe('needsReconnect')
  })

  it('cache de outra conta é ignorado e disconnect limpa', async () => {
    const { store } = setup()
    await store.loadWindow(T)
    fbAuth.currentUser = { uid: 'u2' }
    setActivePinia(createPinia())
    localStorage.setItem(CONNECTED_MARKER_KEY, 'true')
    const s2 = setup({}, 'disconnected').store
    await s2.loadWindow(T)
    expect(s2.events).toEqual([])
    fbAuth.currentUser = { uid: 'u1' }
    const s3 = setup().store
    await s3.loadWindow(T)
    s3.disconnect()
    expect(localStorage.getItem('trilha-musical-cal-cache:v1')).toBeNull()
  })

  it('createSlot devolve o evento do servidor e troca o tmp', async () => {
    const real = ev('real', 'trail')
    const { store } = setup({ createSlot: vi.fn(async () => real), listEvents: vi.fn(async () => []) })
    const out = await store.createSlot({ trailId: null, title: 'x', start: T, end: T })
    expect(out.id).toBe('real')
    expect(store.events.some((e) => e.id.startsWith('tmp-'))).toBe(false)
  })

  it('listTrailEventsBetween sem agenda da trilha devolve null', async () => {
    const { store, api } = setup()
    store.trailCalendarId = null
    expect(await store.listTrailEventsBetween(T, T)).toBeNull()
    expect(api.listEvents).not.toHaveBeenCalled()
  })

  it('loadRange: cache por intervalo e mês de 6 semanas', async () => {
    const { store, api } = setup()
    const from = new Date(2026, 10, 30)
    const to = new Date(2027, 0, 10, 23, 59)
    await store.loadRange(from, to)
    expect(api.listEvents).toHaveBeenCalledTimes(2)
    expect(api.listEvents.mock.calls[0]![1]).toEqual(from)
    expect(api.listEvents.mock.calls[0]![2]).toEqual(to)
    await store.loadRange(from, to)
    expect(api.listEvents).toHaveBeenCalledTimes(2)
    await store.loadRange(new Date(2026, 11, 1), new Date(2026, 11, 8))
    expect(api.listEvents).toHaveBeenCalledTimes(4)
    expect(store.window.timeMin).toEqual(new Date(2026, 11, 1))
  })

  it('editSlot faz um único updateSlot', async () => {
    const updateSlot = vi.fn(async () => {})
    const { store } = setup({ updateSlot })
    await store.loadWindow(T)
    const a = store.events.find((e) => e.id === 'a')!
    const start = new Date(2026, 11, 9, 11, 0)
    await store.editSlot(a, { trailId: 't2', title: 'Violão', start, end: new Date(start.getTime() + 3600_000) }, 'following')
    expect(updateSlot).toHaveBeenCalledTimes(1)
  })

  it('mutação invalida a agenda em todas as janelas em cache', async () => {
    const deleteSlot = vi.fn(async () => {})
    const { store, api } = setup({ deleteSlot })
    const week = [new Date(2026, 11, 7), new Date(2026, 11, 21)] as const
    const month = [new Date(2026, 10, 30), new Date(2027, 0, 10)] as const
    await store.loadRange(...week)
    await store.loadRange(...month)
    const a = store.events.find((e) => e.id === 'a')!
    await store.deleteSlot(a, 'one')
    await new Promise((r) => setTimeout(r, 0))
    api.listEvents.mockClear()
    await store.loadRange(...week)
    expect(api.listEvents).toHaveBeenCalled()
  })

  it('loadRange concorrente: a segunda chamada vence mesmo se a primeira terminar por último', async () => {
    let release!: () => void
    const gate = new Promise<void>((r) => { release = r })
    const { store, api } = setup()
    api.listEvents.mockImplementation(async (id: string, from?: Date) => {
      if (from?.getMonth() === 0) await gate
      return [ev(`${id}-${from?.getMonth()}`, id)]
    })
    const first = store.loadRange(new Date(2027, 0, 1), new Date(2027, 0, 31))
    await Promise.resolve()
    await store.loadRange(new Date(2026, 11, 1), new Date(2026, 11, 31))
    release()
    await first
    expect(store.window.timeMin).toEqual(new Date(2026, 11, 1))
    expect(store.events.every((e) => e.id.endsWith('-11'))).toBe(true)
    expect(store.events.length).toBeGreaterThan(0)
  })

  it('needsReconnect: não busca no Google (nem pede token) e mostra o cache', async () => {
    const { store } = setup()
    await store.loadWindow(T)
    setActivePinia(createPinia())
    const { store: s2, api, auth } = setup({}, 'needsReconnect')
    await s2.loadWindow(T, { force: true })
    expect(api.listEvents).not.toHaveBeenCalled()
    expect(auth.getToken).not.toHaveBeenCalled()
    expect(s2.events.map((e) => e.id).sort()).toEqual(['a', 'p'])
  })

  it('falta de token (getToken) não é repetida: vira needsReconnect sem invalidate', async () => {
    const updateSlot = vi.fn(async () => { throw new CalendarTokenError() })
    const { store, auth } = setup({ updateSlot })
    await store.loadWindow(T)
    const a = store.events.find((e) => e.id === 'a')!
    const before = store.events
    await expect(store.moveSlot(a, new Date(2026, 11, 10, 8), new Date(2026, 11, 10, 9), 'one')).rejects.toBeInstanceOf(CalendarTokenError)
    expect(updateSlot).toHaveBeenCalledTimes(1)
    expect(auth.invalidate).not.toHaveBeenCalled()
    expect(store.tokenState).toBe('needsReconnect')
    expect(store.events).toBe(before)
  })

  it('reconnect usa a reconexão sem consentimento e atualiza a lista de agendas', async () => {
    const { store, api, auth } = setup({}, 'needsReconnect')
    store.calendars = []
    await store.reconnect()
    expect(auth.reconnect).toHaveBeenCalled()
    expect(auth.connect).not.toHaveBeenCalled()
    expect(api.listCalendars).toHaveBeenCalled()
    expect(store.calendars.map((c) => c.id)).toEqual(['primary', 'trail', 'other'])
    expect(store.tokenState).toBe('connected')
  })

  it('lista de agendas volta do cache depois de recarregar, sem gravar cor padrão de agenda desconhecida', async () => {
    const listEvents = vi.fn(async (id: string) => [{ ...ev(`e-${id}`, id), color: '#8b5cf6' }])
    const { store } = setup({ listEvents })
    store.calendars = [cals[1]!] // 'primary' ainda desconhecida
    await store.loadWindow(T)
    const raw = JSON.parse(localStorage.getItem('trilha-musical-cal-cache:v1')!)
    const stored = Object.values(raw.windows as Record<string, { cals: Record<string, { events: { color: string }[] }> }>)[0]!
    expect(stored.cals.primary!.events[0]!.color).toBe('')
    expect(raw.calendars.map((c: { id: string }) => c.id)).toEqual(['trail'])
    // recarrega: lista completa conhecida depois do connect
    store.calendars = cals
    await store.loadWindow(T, { force: true })
    setActivePinia(createPinia())
    setCalendarDeps({ auth: { state: ref<TokenState>('needsReconnect') }, api: {} } as never)
    const s2 = useCalendarStore()
    await vi.waitFor(() => expect(s2.calendars.map((c) => c.id)).toEqual(['primary', 'trail', 'other']))
    s2.visibleIds = ['primary', 'trail']
    await s2.loadWindow(T)
    expect(s2.events.find((e) => e.calendarId === 'primary')!.color).toBe('#111')
  })

  it('resetForLogout esquece token (sem revogar), agendas, eventos, preferências e marcador', async () => {
    const { store, auth } = setup()
    localStorage.setItem(CONNECTED_MARKER_KEY, 'true')
    await store.loadWindow(T)
    store.offline = true
    store.resetForLogout()
    expect(auth.forget).toHaveBeenCalled()
    expect(auth.disconnect).not.toHaveBeenCalled()
    expect(store.tokenState).toBe('disconnected')
    expect(store.events).toEqual([])
    expect(store.calendars).toEqual([])
    expect(store.visibleIds).toEqual([])
    expect(store.trailCalendarId).toBeNull()
    expect(store.offline).toBe(false)
  })

  it('carga em andamento durante disconnect/logout não regrava o cache nem os eventos', async () => {
    for (const end of ['disconnect', 'resetForLogout'] as const) {
      localStorage.clear()
      setActivePinia(createPinia())
      let release!: () => void
      const gate = new Promise<void>((r) => { release = r })
      const { store } = setup({ listEvents: vi.fn(async (id: string) => { await gate; return [ev(`x-${id}`, id)] }) })
      const p = store.loadWindow(T)
      await vi.waitFor(() => expect(store.loading).toBe(true))
      store[end]()
      release()
      await p
      expect(localStorage.getItem('trilha-musical-cal-cache:v1')).toBeNull()
      expect(store.events).toEqual([])
    }
  })

  it('syncPrefsFromCloud sem preferências na nuvem volta ao padrão', async () => {
    const { store } = setup()
    await store.syncPrefsFromCloud()
    expect(store.trailCalendarId).toBeNull()
    expect(store.visibleIds).toEqual([])
  })
})

describe('calendar store: eventos de treino', () => {
  it('lê, altera e remove mesmo com o app marcado como offline', async () => {
    const { store, api } = setup({ getEvent: vi.fn(async () => ev('a', 'trail')) })
    store.offline = true
    const got = await store.getTrailEvent('a')
    expect(got!.id).toBe('a')
    await store.patchTrailEvent(got!, { description: 'x' })
    expect(api.updateSlot).toHaveBeenCalledWith('trail', got, { description: 'x' }, 'one')
    await store.removeTrailEvent(got!)
    expect(api.deleteSlot).toHaveBeenCalledWith('trail', got, 'one')
  })
})
