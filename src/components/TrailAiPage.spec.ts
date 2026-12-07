// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'

const { generateTrail, add } = vi.hoisted(() => ({ generateTrail: vi.fn(), add: vi.fn() }))
vi.mock('@/lib/trailAi', async (orig) => ({ ...(await orig<typeof import('@/lib/trailAi')>()), generateTrail }))
vi.mock('@/lib/ai', () => ({ ai: {}, GEMINI_MODEL: 'test' }))
vi.mock('@/stores/trails', () => ({ useTrailsStore: () => ({ activeInstrument: 'canto', add, activate: vi.fn() }) }))
vi.mock('@/stores/player', () => ({ usePlayerStore: () => ({ activeNodeIndex: 0, editModeNodeId: null }) }))
vi.mock('@/composables/useVideoLibrary', () => ({ useVideoLibrary: () => ({ lib: { value: {} }, favorites: { value: new Set() } }) }))
vi.mock('@/components/FullPage.vue', () => ({ default: defineComponent({ setup: (_, { slots }) => () => h('div', slots.default?.()) }) }))

import TrailAiPage from '@/components/TrailAiPage.vue'
import { useAIUsageStore } from '@/stores/aiUsage'

function mount() {
  const el = document.createElement('div')
  document.body.appendChild(el)
  const pinia = createPinia()
  setActivePinia(pinia)
  const usage = useAIUsageStore()
  const app = createApp(TrailAiPage)
  app.use(pinia)
  app.directive('tooltip', {})
  app.mount(el)
  return { el, usage }
}

describe('TrailAiPage — cota de IA', () => {
  beforeEach(() => { localStorage.clear(); generateTrail.mockReset() })

  it('mostra "N de 1500 hoje" e gera quando liberado', async () => {
    const { el } = mount()
    expect(el.textContent).toContain('0 de 1500 hoje')
    generateTrail.mockResolvedValue(null)
    ;(el.querySelector('[data-testid="ta-generate"]') as HTMLButtonElement).click()
    await nextTick()
    expect(generateTrail).toHaveBeenCalledTimes(1)
  })

  it('≥90% do diário: botão desabilitado, aviso e generateTrail não chamado', async () => {
    const { el, usage } = mount()
    usage.requestCount = 1350
    await nextTick()
    const btn = el.querySelector('[data-testid="ta-generate"]') as HTMLButtonElement
    expect(btn.disabled).toBe(true)
    expect(el.textContent).toContain('Limite diário de IA quase no fim para evitar cobrança. Volta amanhã.')
    btn.click()
    await nextTick()
    expect(generateTrail).not.toHaveBeenCalled()
  })

  it('minuto cheio: botão desabilitado com "Tente em Xs"', async () => {
    const { el, usage } = mount()
    for (let i = 0; i < 10; i++) usage.recordCall()
    await nextTick()
    expect((el.querySelector('[data-testid="ta-generate"]') as HTMLButtonElement).disabled).toBe(true)
    expect(el.textContent).toMatch(/Muitas chamadas seguidas\. Tente em \d+s\./)
    expect(generateTrail).not.toHaveBeenCalled()
  })

  it('duplo clique em salvar cria só uma trilha', async () => {
    add.mockReset()
    const { el } = mount()
    generateTrail.mockResolvedValue({ name: 'T', stages: [{ title: 'E', minutes: 5, cards: [{ name: 'C', kind: 'intervals', instruction: 'x' }] }] })
    ;(el.querySelector('[data-testid="ta-generate"]') as HTMLButtonElement).click()
    await new Promise(r => setTimeout(r, 20))
    const save = el.querySelector('[data-testid="ta-save"]') as HTMLButtonElement
    save.click()
    save.click()
    expect(add).toHaveBeenCalledTimes(1)
  })
})
