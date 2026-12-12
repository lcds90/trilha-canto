// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { createApp, h, type App } from 'vue'
import AppLogo from './AppLogo.vue'
import type { LogoState } from '@/lib/logoState'

let app: App | null = null
let root: HTMLElement
function mount(props: Record<string, unknown> = {}) {
  root = document.createElement('div')
  app = createApp({ render: () => h(AppLogo, props) })
  app.mount(root)
}
afterEach(() => { app?.unmount(); app = null })
const icons = () => [...root.querySelectorAll('[data-icon]')].map((e) => e.getAttribute('data-icon'))
const st = (progress: number): LogoState => ({ current: 'violao', incoming: 'piano', progress, label: 'x' })

describe('AppLogo', () => {
  it('em repouso é só o 🎶, sem segundo ícone', () => {
    mount({ size: 32 })
    expect(icons()).toEqual(['base'])
    expect(root.querySelector('.fig-incoming')).toBeNull()
  })

  it('abre no meio da janela já com o incoming na frente, sem animar do zero (RF1)', () => {
    mount({ state: st(0.6) })
    expect(icons().at(-1)).toBe('piano')
    // progress 0.6 → 40% do caminho até a frente (escala 1 − 0.22·0.4); se animasse do zero seria 0.78
    expect(root.querySelector('.fig-incoming')!.getAttribute('transform')).toContain('scale(0.912)')
  })

  it('antes de 0.5 o atual fica na frente', () => {
    mount({ state: st(0.2) })
    expect(icons().at(-1)).toBe('violao')
  })

  it('done pinta só a frente de verde', () => {
    mount({ done: true, state: st(1) })
    expect(root.querySelector('.fig-incoming')!.getAttribute('style')).toContain('--ok')
    expect(root.querySelector('.fig-current')!.getAttribute('style')).not.toContain('--ok')
  })
})
