// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, reactive, ref, type App } from 'vue'
import { buildSearchText, type LibraryVideo } from '@/lib/libraryPure'
import LibraryTab from './LibraryTab.vue'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- dublês mutáveis dos stores
const s = vi.hoisted(() => ({} as { player: any; routine: any; lib: any; favorites: any; daily: any; trails: any; channels: any[] }))
vi.mock('@/stores/trails', () => ({ useTrailsStore: () => s.trails }))
vi.mock('@/stores/player', () => ({ usePlayerStore: () => s.player }))
vi.mock('@/stores/routine', () => ({ useRoutineStore: () => s.routine }))
vi.mock('@/composables/useVideoLibrary', () => ({ useVideoLibrary: () => ({ lib: s.lib, favorites: s.favorites, ready: { value: true } }) }))
vi.mock('@/composables/useDailySuggestions', () => ({ useDailySuggestions: () => ({ daily: s.daily }) }))
vi.mock('@/composables/useCuratorRequest', () => ({ useCuratorRequest: () => ({ openCurator: vi.fn() }) }))
vi.mock('@/lib/ytCuration', () => ({ isAdmin: () => false, watchChannels: (cb: (l: unknown[]) => void) => { cb(s.channels); return () => {} } }))
vi.mock('@/lib/ytLibrary', () => ({ toggleFavorite: vi.fn((id: string) => { s.favorites.value = new Set([...s.favorites.value].filter(x => x !== id)) }) }))
vi.mock('@/components/YouTubePlayer.vue', () => ({ default: { render: () => h('div', { class: 'yt-stub' }) } }))

const video = (videoId: string, title: string): LibraryVideo => ({
  videoId, title, channel: 'Canal', duration: 60, stages: ['aq'], source: 'curated', status: 'approved',
  timesSuggested: 1, createdAt: 1, updatedAt: 1, searchText: buildSearchText({ title, channel: 'Canal' }),
})
const stage = (id: string, urls: string[] = []) => ({ id, title: id, exercises: urls.map((url, i) => ({ id: `e${i}`, name: 'Card', completed: false, media: [{ id: 'm', type: 'video', url }] })) })

let app: App | null = null
beforeEach(() => {
  s.player = reactive({ activeNode: stage('aq') })
  s.routine = reactive({ nodes: [stage('aq', ['https://youtu.be/rotina0001'])], createCard: vi.fn(), addFromLibrary: vi.fn(() => 'novo') })
  s.trails = reactive({ library: [], activeInstrument: 'canto' })
  s.lib = ref({ hoje000001: video('hoje000001', 'De hoje'), velho00001: video('velho00001', 'Antigo'), rotina0001: video('rotina0001', 'Da rotina') })
  s.favorites = ref(new Set<string>())
  s.daily = ref({ day: '2026-12-12', stale: false, sections: { aq: [{ videoId: 'hoje000001', title: 'De hoje', channel: 'Canal', duration: 60, reason: 'motivo' }] } })
  s.channels = [{ channelId: 'c', title: 'Canal', active: true, sections: ['aq'] }]
})
afterEach(() => { app?.unmount(); app = null; document.body.innerHTML = '' })

async function mount() {
  document.body.innerHTML = '<div id="list-sticky-head"></div><div id="root"></div>'
  app = createApp(LibraryTab)
  app.mount('#root')
  await nextTick(); await nextTick()
}
const text = () => document.body.textContent!
const btn = (label: string) => document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!
const titles = () => [...document.querySelectorAll('.item strong')].map(e => e.textContent)
const players = () => document.querySelectorAll('.yt-stub').length
async function click(el: HTMLElement) { el.click(); await nextTick(); await nextTick() }

describe('Acervo em lista única', () => {
  it('separa hoje do histórico sem repetir', async () => {
    await mount()
    expect(text()).toContain('Sugestões de hoje')
    expect(text()).toContain('Histórico')
    expect(titles().filter(t => t === 'De hoje')).toHaveLength(1)
    expect(document.querySelector('[role="radiogroup"]')).toBeNull()
    expect(text()).not.toContain('sugestões novas')
  })
  it('Salvos vira uma lista só, com o que está na rotina', async () => {
    await mount()
    await click(btn('Mostrar só salvos'))
    expect(document.querySelector('.head h2')!.textContent).toContain('Salvos')
    expect(text()).not.toContain('Resultados')
    expect(text()).not.toContain('Sugestões de hoje')
    expect(titles()).toEqual(['Da rotina'])
  })
  it('item da biblioteca aparece em Meus itens e volta para a rotina', async () => {
    s.trails.library = [{ itemId: 'it-1', name: 'Guardado', instrument: 'canto', stage: 'aq', updatedAt: 1 }]
    await mount()
    expect(text()).toContain('Meus itens · 1')
    await click([...document.querySelectorAll<HTMLButtonElement>('.mine button')][0]!)
    expect(s.routine.addFromLibrary).toHaveBeenCalledWith('aq', 'it-1')
  })
  it('Salvos usa o tooltip do app', async () => {
    await mount()
    expect(btn('Mostrar só salvos').hasAttribute('title')).toBe(false)
    expect(btn('Mostrar só salvos').dataset.tip).toBeTruthy()
  })
  it('"Todas as etapas" é um chip de alternância', async () => {
    await mount()
    const chip = [...document.querySelectorAll('button')].find(b => b.textContent!.trim() === 'Todas as etapas')!
    expect(chip.getAttribute('aria-pressed')).toBe('false')
    await click(chip)
    expect(chip.getAttribute('aria-pressed')).toBe('true')
  })
  it('sugestões de outro dia dizem a data', async () => {
    s.daily.value = { ...s.daily.value, day: '2026-12-10', stale: true }
    await mount()
    expect(text()).toContain('Sugestões de 10/12')
  })
  it('um player por vez, desmontado ao trocar de etapa', async () => {
    await mount()
    await click(btn('Assistir De hoje'))
    await click(btn('Assistir Antigo'))
    expect(players()).toBe(1)
    s.player.activeNode = stage('outra')
    await nextTick(); await nextTick()
    expect(players()).toBe(0)
  })
  it('remover dos salvos o vídeo tocando tira o player', async () => {
    s.favorites.value = new Set(['velho00001'])
    await mount()
    await click(btn('Mostrar só salvos'))
    await click(btn('Assistir Antigo'))
    await click(btn('Remover dos salvos'))
    // o card some com uma animação curta antes de sair do DOM
    await vi.waitFor(() => expect(players()).toBe(0))
  })
  it('etapa sem canal e sem acervo: só o convite', async () => {
    s.channels = []; s.lib.value = {}; s.daily.value = null
    s.routine.nodes = [stage('aq')]
    await mount()
    expect(text()).toContain('ainda não tem canais')
    expect(text()).not.toContain('Histórico')
    expect(document.querySelector('input[type="search"]')).toBeNull()
  })
})
