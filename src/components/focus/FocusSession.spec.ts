// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'

const h0 = await vi.hoisted(async () => {
  const { defineComponent, h, ref } = await import('vue')
  const at = new Date(2026, 0, 1, 19, 0)
  const next = {
    id: 'n1', calendarId: 'trail', title: 'Violão', start: at, end: new Date(at.getTime() + 3600_000),
    color: '#000', trailId: 'violao', extra: false, recurringEventId: null, editable: true,
  }
  const askEnd = vi.fn()
  const state: { slot: unknown; active: unknown } = { slot: null, active: null }
  const trails = [{ id: 'piano', name: 'Piano Essencial' }, { id: 'violao', name: 'Violão Essencial' }]
  return {
    next, state, trails, h, ref, askEnd, defineComponent, start: vi.fn(), finish: vi.fn(async () => null), activate: vi.fn(),
    stub: (name: string) => ({ default: defineComponent({ name, render: () => null }) }),
  }
})
const { next, state } = h0
vi.mock('@/components/focus/TodayTimeline.vue', () => h0.stub('TodayTimeline'))
vi.mock('@/components/focus/NextSlotCountdown.vue', () => h0.stub('NextSlotCountdown'))
vi.mock('@/stores/calendar', () => ({ useCalendarStore: () => ({ loadWindow: async () => {}, tokenState: 'connected' }) }))
vi.mock('@/stores/sessions', () => ({ useSessionsStore: () => ({ active: h0.state.active, start: h0.start, finish: h0.finish }) }))
vi.mock('@/stores/trails', () => ({ useTrailsStore: () => ({ trails: h0.trails, activeTrail: h0.trails[0], activate: h0.activate }) }))
vi.mock('@/composables/useSessionTracker', () => ({
  useSessionTracker: () => ({ now: h0.ref(new Date(2026, 0, 1, 19, 52)), slot: h0.ref(h0.state.slot), next: h0.ref(h0.next), askEnd: h0.askEnd }),
}))

import FocusSession from './FocusSession.vue'

function mount() {
  const el = document.createElement('div')
  createApp(FocusSession).mount(el)
  return el
}
const text = (el: Element) => el.textContent!.replace(/\s+/g, ' ')
const button = (el: Element, label: string) => [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === label)
const settle = async () => { for (let i = 0; i < 3; i++) { await nextTick(); await Promise.resolve() } }

beforeEach(() => {
  state.slot = null
  state.active = null
  h0.start.mockReset()
  h0.finish.mockReset().mockResolvedValue(null)
  h0.activate.mockClear()
})

describe('FocusSession', () => {
  it('sem treino, oferece iniciar o da trilha aberta', async () => {
    const el = mount()
    button(el, 'Iniciar treino de Piano Essencial')!.click()
    await settle()
    expect(h0.start).toHaveBeenCalledWith('piano')
    expect(el.querySelectorAll('button')).toHaveLength(1)
  })

  it('horário de outra trilha em andamento oferece iniciar o dele também', async () => {
    state.slot = next
    const el = mount()
    expect(text(el)).toContain('Agora 19:00 · Violão')
    button(el, 'Iniciar Violão')!.click()
    await settle()
    expect(h0.activate).toHaveBeenCalledWith('violao')
    expect(h0.start).toHaveBeenCalledWith('violao')
  })

  it('com treino aberto, mostra o tempo e "Encerrar treino"; falha aparece', async () => {
    state.active = { trailId: 'piano', realStart: new Date(2026, 0, 1, 19, 0).getTime() }
    h0.finish.mockRejectedValueOnce(new Error('Entre na sua conta para salvar o treino'))
    const el = mount()
    expect(text(el)).toContain('Treinando Piano Essencial · 52 min')
    expect(button(el, 'Iniciar treino de Piano Essencial')).toBeUndefined()
    button(el, 'Encerrar treino')!.click()
    await settle()
    expect(el.querySelector('[role=alert]')?.textContent).toContain('Entre na sua conta para salvar o treino')
  })

  it('treino esquecido: "Encerrar treino" pergunta a hora em vez de gravar até agora', async () => {
    state.active = { trailId: 'piano', realStart: new Date(2026, 0, 1, 15, 0).getTime() }
    const el = mount()
    button(el, 'Encerrar treino')!.click()
    await settle()
    expect(h0.askEnd).toHaveBeenCalled()
    expect(h0.finish).not.toHaveBeenCalled()
  })
})
