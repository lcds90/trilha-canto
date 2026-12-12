// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue'
import { useCardStagger } from './useCardStagger'

const gsap = vi.hoisted(() => ({ fromTo: vi.fn(), killTweensOf: vi.fn() }))
vi.mock('gsap', () => ({ gsap }))

let app: App | null = null
const key = ref('a')
function mount() {
  app = createApp(defineComponent(() => {
    const root = ref<HTMLElement | null>(null)
    useCardStagger(root, () => key.value)
    return () => h('ul', { ref: root }, [h('li', { 'data-card': '' }), h('li', { 'data-card': '' })])
  }))
  app.mount(document.createElement('div'))
}
beforeEach(() => { key.value = 'a'; gsap.fromTo.mockClear() })
afterEach(() => { app?.unmount(); app = null; vi.unstubAllGlobals() })

describe('useCardStagger', () => {
  it('anima os cards ao montar e quando a chave muda', async () => {
    mount()
    await nextTick()
    expect(gsap.fromTo).toHaveBeenCalledTimes(1)
    expect(gsap.fromTo.mock.calls[0]![0]).toHaveLength(2)
    expect(gsap.fromTo.mock.calls[0]![2]).toHaveProperty('stagger')
    key.value = 'b'
    await nextTick()
    expect(gsap.fromTo).toHaveBeenCalledTimes(2)
  })
  it('não anima com movimento reduzido', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    mount()
    await nextTick()
    expect(gsap.fromTo).not.toHaveBeenCalled()
  })
})
