// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'

const h0 = await vi.hoisted(async () => {
  const { defineComponent, h, ref } = await import('vue')
  const next = {
    id: 'n1', calendarId: 'trail', title: 'Canto', start: new Date(Date.now() + 3600_000), end: new Date(Date.now() + 7200_000),
    color: '#000', trailId: 't1', extra: false, recurringEventId: null, editable: true,
  }
  return {
    next, h, ref, defineComponent, enter: vi.fn(), endNow: vi.fn(),
    stub: (name: string) => ({ default: defineComponent({ name, render: () => null }) }),
  }
})
const { next } = h0
vi.mock('@/components/stage/StageMap.vue', () => h0.stub('StageMap'))
vi.mock('@/components/stage/StageView.vue', () => h0.stub('StageView'))
vi.mock('@/components/TrailLauncher.vue', () => h0.stub('TrailLauncher'))
vi.mock('@/components/focus/SlotSuggestion.vue', () => h0.stub('SlotSuggestion'))
vi.mock('@/components/focus/TodayTimeline.vue', () => h0.stub('TodayTimeline'))
vi.mock('@/components/focus/NextSlotCountdown.vue', () => ({
  default: h0.defineComponent({ emits: ['early'], setup: (_p, { emit }) => () => h0.h('button', { class: 'early', onClick: () => emit('early', h0.next) }) }),
}))
vi.mock('@/stores/calendar', () => ({ useCalendarStore: () => ({ loadWindow: async () => {} }) }))
vi.mock('@/stores/sessions', () => ({ useSessionsStore: () => ({ active: null }) }))
vi.mock('@/stores/trails', () => ({ useTrailsStore: () => ({ activeTrail: null }) }))
vi.mock('@/composables/useSessionTracker', () => ({
  useSessionTracker: () => ({
    now: h0.ref(new Date()), slot: h0.ref(null), next: h0.ref(h0.next), conflict: h0.ref(false), suggestion: h0.ref(null),
    enter: h0.enter, enterWithTrail: vi.fn(), swapSlotTrail: vi.fn(), endNow: h0.endNow,
  }),
}))

import FocusView from './FocusView.vue'

describe('FocusView', () => {
  it('"Começar antes" que falha mostra o erro', async () => {
    h0.enter.mockRejectedValueOnce(new Error('Entre na sua conta para salvar o treino'))
    const el = document.createElement('div')
    const app = createApp(FocusView)
    app.mount(el)
    el.querySelector<HTMLButtonElement>('.early')!.click()
    for (let i = 0; i < 3; i++) { await nextTick(); await Promise.resolve() }
    expect(h0.enter).toHaveBeenCalledWith(next, 'replace')
    expect(el.querySelector('[role=alert]')?.textContent).toContain('Entre na sua conta para salvar o treino')
    app.unmount()
  })
})
