// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, vi } from 'vitest'

const KEY = 'trilha-canto-practice-panels:v1'

async function load() {
  vi.resetModules()
  return (await import('./usePanelLayout')).usePanelLayout()
}

describe('usePanelLayout', () => {
  beforeEach(() => localStorage.clear())

  it('começa na ordem padrão', async () => {
    const m = await load()
    expect(m.layout.value.order).toEqual(['metronome', 'notes', 'markers', 'media', 'tuner'])
    expect(m.isDefault()).toBe(true)
  })

  it('descarta IDs desconhecidos e acrescenta os que faltam', async () => {
    localStorage.setItem(KEY, JSON.stringify({ order: ['tuner', 'x', 'tuner', 'notes'], collapsed: ['y', 'notes'] }))
    const m = await load()
    expect(m.layout.value.order).toEqual(['tuner', 'notes', 'metronome', 'markers', 'media'])
    expect(m.layout.value.collapsed).toEqual(['notes'])
  })

  it('ignora JSON inválido', async () => {
    localStorage.setItem(KEY, '{oops')
    expect((await load()).isDefault()).toBe(true)
  })

  it('step troca só com o vizinho visível e persiste', async () => {
    const m = await load()
    // card de vídeo: 'media' não aparece
    m.step('tuner', -1, ['metronome', 'notes', 'markers', 'tuner'])
    expect(m.layout.value.order).toEqual(['metronome', 'notes', 'tuner', 'media', 'markers'])
    expect(JSON.parse(localStorage.getItem(KEY)!).order).toEqual(['metronome', 'notes', 'tuner', 'media', 'markers'])
  })

  it('moveTo, recolher e restaurar', async () => {
    const m = await load()
    m.moveTo('notes', 4)
    m.toggleCollapsed('markers')
    expect(m.layout.value.order[4]).toBe('notes')
    expect(m.isCollapsed('markers')).toBe(true)
    m.reset()
    expect(m.isDefault()).toBe(true)
  })
})
