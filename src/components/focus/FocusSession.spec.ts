// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'

const h0 = await vi.hoisted(async () => {
  const { defineComponent, h, ref } = await import('vue')
  const at = new Date(2026, 0, 1, 19, 0)
  const next = {
    id: 'n1', calendarId: 'trail', title: 'Violão', start: at, end: new Date(at.getTime() + 3600_000),
    color: '#000', trailId: 't1', extra: false, recurringEventId: null, editable: true,
  }
  const state: { slot: unknown; active: unknown; events: unknown[] } = { slot: null, active: null, events: [] }
  return {
    next, state, h, ref, defineComponent, enter: vi.fn(), endNow: vi.fn(),
    stub: (name: string) => ({ default: defineComponent({ name, render: () => null }) }),
  }
})
const { next, state } = h0
vi.mock('@/components/focus/SlotSuggestion.vue', () => h0.stub('SlotSuggestion'))
vi.mock('@/components/focus/TodayTimeline.vue', () => h0.stub('TodayTimeline'))
vi.mock('@/components/focus/NextSlotCountdown.vue', () => ({
  default: h0.defineComponent({ emits: ['early'], setup: (_p, { emit }) => () => h0.h('button', { class: 'early', onClick: () => emit('early', h0.next) }) }),
}))
vi.mock('@/composables/useStartScreen', () => ({ useStartScreen: () => ({ openLauncher: vi.fn() }) }))
vi.mock('@/stores/calendar', () => ({ useCalendarStore: () => ({ loadWindow: async () => {}, events: h0.state.events }) }))
vi.mock('@/stores/sessions', () => ({ useSessionsStore: () => ({ active: h0.state.active }) }))
vi.mock('@/stores/trails', () => ({ useTrailsStore: () => ({ activeTrail: null }) }))
vi.mock('@/composables/useSessionTracker', () => ({
  useSessionTracker: () => ({
    now: h0.ref(new Date()), slot: h0.ref(h0.state.slot), next: h0.ref(h0.next), conflict: h0.ref(false), suggestion: h0.ref(null),
    enter: h0.enter, enterWithTrail: vi.fn(), swapSlotTrail: vi.fn(), endNow: h0.endNow,
  }),
}))

import FocusSession from './FocusSession.vue'

function mount() {
  const el = document.createElement('div')
  const app = createApp(FocusSession)
  app.mount(el)
  return { el, app }
}
const text = (el: Element) => el.textContent!.replace(/\s+/g, ' ')

beforeEach(() => { state.slot = null; state.active = null; state.events.length = 0 })

describe('FocusSession', () => {
  it('"Começar antes" que falha mostra o erro', async () => {
    h0.enter.mockRejectedValueOnce(new Error('Entre na sua conta para salvar o treino'))
    const { el, app } = mount()
    el.querySelector<HTMLButtonElement>('.early')!.click()
    for (let i = 0; i < 3; i++) { await nextTick(); await Promise.resolve() }
    expect(h0.enter).toHaveBeenCalledWith(next, 'replace')
    expect(el.querySelector('[role=alert]')?.textContent).toContain('Entre na sua conta para salvar o treino')
    app.unmount()
  })
  it('horário em andamento: "Agora 19:00 · Violão", "Outra trilha" e sem contagem', () => {
    state.slot = next
    const { el, app } = mount()
    expect(text(el)).toContain('Agora 19:00 · Violão')
    expect(text(el)).toContain('Outra trilha')
    expect(el.querySelector('.early')).toBeNull()
    app.unmount()
  })
  it('sessão ativa sem horário: "Treino em andamento" e "Encerrar treino"', () => {
    state.active = { eventId: 'x' }
    const { el, app } = mount()
    expect(text(el)).toContain('Treino em andamento')
    expect(text(el)).toContain('Encerrar treino')
    expect(text(el)).not.toContain('Outra trilha')
    expect(el.querySelector('.early')).toBeNull()
    app.unmount()
  })
  it('sessão começada antes usa o título e a hora do evento', () => {
    state.active = { eventId: 'x' }
    state.events.push({ ...next, id: 'x', title: 'Canto' })
    const { el, app } = mount()
    expect(text(el)).toContain('Agora 19:00 · Canto')
    app.unmount()
  })
})
