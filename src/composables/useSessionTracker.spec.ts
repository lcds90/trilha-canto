// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h } from 'vue'
import type { AgendaEvent } from '@/types'

const cal = vi.hoisted(() => ({ trailEvents: [] as AgendaEvent[], retrailSlot: vi.fn(async (..._a: unknown[]) => {}) }))
const ses = await vi.hoisted(async () => (await import('vue')).reactive({
  active: null as null | Record<string, unknown>,
  start: vi.fn(),
  finish: vi.fn(async (..._a: unknown[]) => null),
  finishIfExpired: vi.fn(async (): Promise<null> => null),
}))
const trl = await vi.hoisted(async () => (await import('vue')).reactive({ activeTrail: { id: 'a' } as { id: string } | null, activate: vi.fn() }))
vi.mock('@/stores/calendar', () => ({ useCalendarStore: () => cal }))
vi.mock('@/stores/sessions', () => ({ useSessionsStore: () => ses }))
vi.mock('@/stores/trails', () => ({ useTrailsStore: () => trl }))

import { resetSessionTracker, useSessionTracker } from './useSessionTracker'
import { useAppPrefs } from './useAppPrefs'

const NOW = new Date(2026, 11, 11, 10, 0)
const at = (min: number) => new Date(NOW.getTime() + min * 60000)
function ev(id: string, s: number, e: number, trailId: string | null = 'b', extra = false): AgendaEvent {
  return { id, calendarId: 'trail', title: id, start: at(s), end: at(e), color: '#000', trailId, extra, recurringEventId: null, editable: true }
}

let tracker!: ReturnType<typeof useSessionTracker>
let app: ReturnType<typeof createApp>
function mount() {
  app = createApp(defineComponent({ setup() { tracker = useSessionTracker(); return () => h('div') } }))
  app.mount(document.createElement('div'))
}
const setActive = (eventId: string, endMin: number, extra = false) => {
  ses.active = ({ eventId, trailId: 'b', plannedStart: at(-10).getTime(), plannedEnd: at(endMin).getTime(), realStart: NOW.getTime(), extra })
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  localStorage.clear()
  resetSessionTracker()
  useAppPrefs().setAutoEnterSlot(false)
  cal.trailEvents = []
  cal.retrailSlot.mockClear()
  ses.active = null
  ses.start.mockClear()
  ses.finish.mockClear()
  ses.finishIfExpired.mockReset().mockResolvedValue(null)
  trl.activeTrail = { id: 'a' }
  trl.activate.mockClear()
})
afterEach(() => { app?.unmount(); vi.useRealTimers() })

describe('useSessionTracker', () => {
  it('finish("timeEnded") é chamado uma vez ao passar o fim', () => {
    cal.trailEvents = [ev('e1', -10, 5)]
    setActive('e1', 5)
    mount()
    expect(ses.finish).not.toHaveBeenCalled()
    vi.advanceTimersByTime(6 * 60000)
    expect(ses.finish).toHaveBeenCalledTimes(1)
    expect(ses.finish).toHaveBeenCalledWith('timeEnded')
    vi.advanceTimersByTime(5 * 60000)
    expect(ses.finish).toHaveBeenCalledTimes(1)
  })

  it('sessão extra não encerra por tempo', () => {
    setActive('x', 5, true)
    mount()
    vi.advanceTimersByTime(10 * 60000)
    expect(ses.finish).not.toHaveBeenCalled()
  })

  it('conflict: sessão ativa com trilha ativa diferente da do horário', () => {
    cal.trailEvents = [ev('e1', -10, 20, 'b')]
    mount()
    expect(tracker.conflict.value).toBe(false)
    setActive('outro', 30)
    expect(tracker.conflict.value).toBe(true) // trilha ativa 'a' ≠ 'b'
    trl.activeTrail = { id: 'b' }
    expect(tracker.conflict.value).toBe(false) // mesma trilha, evento diferente
    expect(tracker.suggestion.value?.id).toBe('e1')
  })

  it('enter replace com sessão extra em curso encerra (manual) antes de iniciar', async () => {
    const e = ev('e1', -10, 20, 'b')
    setActive('x', 30, true)
    const order: string[] = []
    ses.finish.mockImplementationOnce(async () => { order.push('finish'); return null })
    ses.start.mockImplementationOnce(() => { order.push('start') })
    mount()
    await tracker.enter(e, 'replace')
    expect(ses.finish).toHaveBeenCalledWith('manual')
    expect(order).toEqual(['finish', 'start'])
    expect(ses.start).toHaveBeenCalledWith(e)
  })

  it('enter replace com horário anterior vencido encerra por tempo, não manual', async () => {
    const e = ev('e1', -10, 20, 'b')
    setActive('velho', -5)
    ses.finishIfExpired.mockImplementationOnce(async () => { ses.active = null; return null })
    mount()
    await tracker.enter(e, 'replace')
    expect(ses.finishIfExpired).toHaveBeenCalled()
    expect(ses.finish).not.toHaveBeenCalledWith('manual')
    expect(ses.start).toHaveBeenCalledWith(e)
  })

  it('enter replace ativa a trilha do horário e inicia a sessão', () => {
    const e = ev('e1', -10, 20, 'b')
    mount()
    tracker.enter(e, 'replace')
    expect(trl.activate).toHaveBeenCalledWith('b')
    expect(ses.start).toHaveBeenCalledWith(e)
  })

  it('enter extra só dispensa a sugestão', () => {
    const e = ev('e1', -10, 20)
    cal.trailEvents = [e]
    mount()
    expect(tracker.suggestion.value?.id).toBe('e1')
    tracker.enter(e, 'extra')
    expect(ses.start).not.toHaveBeenCalled()
    expect(tracker.suggestion.value).toBeNull()
  })

  it('entra sozinho uma vez por horário com autoEnterSlot', () => {
    useAppPrefs().setAutoEnterSlot(true)
    cal.trailEvents = [ev('e1', -10, 20)]
    mount()
    expect(ses.start).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(60000)
    expect(ses.start).toHaveBeenCalledTimes(1)
  })

  it('não entra sozinho com conflito', () => {
    useAppPrefs().setAutoEnterSlot(true)
    cal.trailEvents = [ev('e1', -10, 20)]
    setActive('outro', 30)
    mount()
    expect(ses.start).not.toHaveBeenCalled()
  })

  it('swapSlotTrail regrava a trilha do horário e assume a sessão', async () => {
    const e = ev('e1', -10, 20, 'b')
    setActive('outro', 30)
    mount()
    await tracker.swapSlotTrail(e)
    expect(cal.retrailSlot).toHaveBeenCalledWith(e, 'a', 'one')
    expect(ses.start).toHaveBeenCalledWith({ ...e, trailId: 'a' })
  })

  it('limpa o intervalo ao desmontar', () => {
    mount()
    app.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
