// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h } from 'vue'
import type { AgendaEvent } from '@/types'

const cal = vi.hoisted(() => ({ trailEvents: [] as AgendaEvent[] }))
const ses = await vi.hoisted(async () => (await import('vue')).reactive({
  active: null as null | { trailId: string; realStart: number },
  finish: vi.fn(async (..._a: unknown[]) => null),
}))
vi.mock('@/stores/calendar', () => ({ useCalendarStore: () => cal }))
vi.mock('@/stores/sessions', () => ({ useSessionsStore: () => ses }))

import { resetSessionTracker, useSessionTracker } from './useSessionTracker'
import { FORGOTTEN_MS } from '@/lib/training'

const NOW = new Date(2026, 11, 11, 10, 0)
const at = (min: number) => new Date(NOW.getTime() + min * 60000)
const ev: AgendaEvent = { id: 'e1', calendarId: 'trail', title: 'e1', start: at(-10), end: at(5), color: '#000', trailId: 'b', extra: false, recurringEventId: null, editable: true }

let tracker!: ReturnType<typeof useSessionTracker>
let app: ReturnType<typeof createApp>
function mount() {
  app = createApp(defineComponent({ setup() { tracker = useSessionTracker(); return () => h('div') } }))
  app.mount(document.createElement('div'))
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  resetSessionTracker()
  cal.trailEvents = []
  ses.active = null
  ses.finish.mockClear()
})
afterEach(() => { app?.unmount(); vi.useRealTimers() })

describe('useSessionTracker', () => {
  it('o fim do horário não encerra o treino', () => {
    cal.trailEvents = [ev]
    ses.active = { trailId: 'b', realStart: NOW.getTime() }
    mount()
    expect(tracker.slot.value?.id).toBe('e1')
    vi.advanceTimersByTime(30 * 60000)
    expect(tracker.slot.value).toBeNull()
    expect(ses.finish).not.toHaveBeenCalled()
  })

  it('treino fica "esquecido" no limite de 3 h; "Ainda estou treinando" adia 1 h', () => {
    ses.active = { trailId: 'b', realStart: NOW.getTime() - FORGOTTEN_MS + 60_000 }
    mount()
    expect(tracker.forgotten.value).toBe(false)
    vi.advanceTimersByTime(60_000)
    expect(tracker.forgotten.value).toBe(true)
    tracker.snooze()
    expect(tracker.forgotten.value).toBe(false)
    vi.advanceTimersByTime(59 * 60000)
    expect(tracker.forgotten.value).toBe(false)
    vi.advanceTimersByTime(60_000)
    expect(tracker.forgotten.value).toBe(true)
  })

  it('limpa o intervalo ao desmontar', () => {
    mount()
    app.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
