// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, type App } from 'vue'
import VideoCard from './VideoCard.vue'

vi.mock('@/components/YouTubePlayer.vue', () => ({ default: { render: () => h('div', { class: 'yt-stub' }) } }))

let app: App | null = null
afterEach(() => { app?.unmount(); app = null; document.body.innerHTML = '' })

function mount(props: Record<string, unknown> = {}) {
  const el = document.body.appendChild(document.createElement('ul'))
  const on = { onPlay: vi.fn(), onAdd: vi.fn(), onToggleFavorite: vi.fn() }
  app = createApp(VideoCard, {
    video: { videoId: 'v1', title: 'Aula', channel: 'Canal', duration: 65 },
    favorite: false, playing: false, ...props, ...on,
  })
  app.mount(el)
  const btn = (label: string) => [...el.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') ?? b.textContent!.trim()) === label)
  return { el, on, btn }
}

describe('VideoCard', () => {
  it('a miniatura toca', () => {
    const { on, btn } = mount()
    btn('Assistir Aula')!.click()
    expect(on.onPlay).toHaveBeenCalled()
  })
  it('não tem botões Assistir nem Fechar', () => {
    for (const playing of [false, true]) {
      const { el } = mount({ playing })
      const texts = [...el.querySelectorAll('button')].map(b => b.textContent!.trim())
      expect(texts).not.toContain('Assistir')
      expect(texts).not.toContain('Fechar')
      app!.unmount(); app = null
    }
  })
  it('tocando mostra o player no lugar da miniatura', () => {
    const { el, btn } = mount({ playing: true })
    expect(el.querySelector('.yt-stub')).not.toBeNull()
    expect(btn('Assistir Aula')).toBeUndefined()
  })
  it('na rotina: só o texto, sem marcador nem adicionar', () => {
    const { el, btn } = mount({ routine: { stage: 'Vocalizes', archived: false }, favorite: true })
    expect(el.textContent!.replace(/\s+/g, ' ')).toContain('Na rotina · Vocalizes')
    expect(btn('Remover dos salvos')).toBeUndefined()
    expect(btn('Adicionar à rotina')).toBeUndefined()
  })
  it('fora da rotina: adiciona e salva', () => {
    const { on, btn } = mount({ favorite: true })
    btn('Adicionar à rotina')!.click()
    const mark = btn('Remover dos salvos')!
    expect(mark.getAttribute('aria-pressed')).toBe('true')
    expect(mark.dataset.tip).toBe('Remover dos salvos')
    expect(mark.hasAttribute('title')).toBe(false)
    mark.click()
    expect(on.onAdd).toHaveBeenCalled()
    expect(on.onToggleFavorite).toHaveBeenCalled()
  })
})
