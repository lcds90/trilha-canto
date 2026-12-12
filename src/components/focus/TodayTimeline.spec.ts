// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'

const h0 = await vi.hoisted(async () => {
  const { defineComponent, h } = await import('vue')
  const state = { tokenState: 'connected', trailEvents: [] as unknown[], connect: vi.fn(async () => {}), reconnect: vi.fn(async () => {}) }
  return { state, defineComponent, h }
})
const { state } = h0
vi.mock('vue-router', () => ({ RouterLink: h0.defineComponent({ setup: (_p, { slots }) => () => h0.h('a', slots.default?.()) }) }))
vi.mock('@/components/LogoFigure.vue', () => ({ default: h0.defineComponent({ render: () => null }) }))
vi.mock('@/stores/calendar', () => ({ useCalendarStore: () => h0.state }))
vi.mock('@/stores/sessions', () => ({ useSessionsStore: () => ({ active: null, sessionsForRange: async () => [] }) }))

import TodayTimeline from './TodayTimeline.vue'

const now = new Date(2026, 0, 1, 12, 0)
function mount() {
  const el = document.createElement('div')
  document.body.appendChild(el)
  const app = createApp(TodayTimeline, { now })
  app.mount(el)
  return { el, head: () => el.querySelector<HTMLButtonElement>('.head')!, stop: () => { app.unmount(); el.remove() } }
}

beforeEach(() => {
  state.tokenState = 'connected'
  state.trailEvents = [{ id: 'e1', title: 'Canto', editable: true, start: new Date(2026, 0, 1, 19), end: new Date(2026, 0, 1, 20) }]
})

describe('TodayTimeline', () => {
  it('começa fechada', () => {
    const t = mount()
    expect(t.head().getAttribute('aria-expanded')).toBe('false')
    expect(t.head().textContent!.replace(/\s+/g, ' ')).toContain('Hoje (1)')
    expect(t.el.querySelector('.list')).toBeNull()
    t.stop()
  })
  it('clique fora fecha', async () => {
    const t = mount()
    t.head().click(); await nextTick()
    expect(t.el.querySelector('.list')).not.toBeNull()
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })); await nextTick()
    expect(t.el.querySelector('.list')).toBeNull()
    t.stop()
  })
  it('Esc fecha só a lista', async () => {
    const spy = vi.fn()
    document.addEventListener('keydown', spy)
    const t = mount()
    t.head().click(); await nextTick()
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await nextTick()
    expect(t.el.querySelector('.list')).toBeNull()
    expect(spy).not.toHaveBeenCalled()
    document.removeEventListener('keydown', spy)
    t.stop()
  })
  it('desconectada e sem eventos mostra "Conectar Google Agenda"', () => {
    state.tokenState = 'disconnected'
    state.trailEvents = []
    const t = mount()
    expect(t.el.textContent).toContain('Conectar Google Agenda')
    t.stop()
  })
  it('conecta direto na tela, sem ir ao Perfil', () => {
    state.tokenState = 'disconnected'
    state.trailEvents = []
    const t = mount()
    t.el.querySelector<HTMLButtonElement>('button.connect')!.click()
    expect(state.connect).toHaveBeenCalledOnce()
    t.stop()
  })
  it('conexão expirada reconecta direto e mostra o erro se falhar', async () => {
    state.tokenState = 'needsReconnect'
    state.trailEvents = []
    state.reconnect.mockRejectedValueOnce(new Error('popup_closed'))
    const t = mount()
    const b = t.el.querySelector<HTMLButtonElement>('button.connect')!
    expect(b.textContent).toContain('Reconectar agenda')
    b.click()
    await new Promise((r) => setTimeout(r))
    expect(state.reconnect).toHaveBeenCalledOnce()
    expect(t.el.querySelector('[role="alert"]')).not.toBeNull()
    t.stop()
  })
})
