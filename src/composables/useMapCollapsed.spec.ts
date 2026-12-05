// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, vi } from 'vitest'

const KEY = 'trilha-canto-map-collapsed'

async function load() {
  vi.resetModules()
  return (await import('./useMapCollapsed')).useMapCollapsed()
}

describe('useMapCollapsed', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('começa expandido sem chave salva', async () => {
    expect((await load()).collapsed.value).toBe(false)
  })

  it("toggle persiste '1' e depois '0'", async () => {
    const m = await load()
    m.toggle()
    await Promise.resolve()
    expect(localStorage.getItem(KEY)).toBe('1')
    m.toggle()
    await Promise.resolve()
    expect(localStorage.getItem(KEY)).toBe('0')
  })

  it("lê '1' salvo como recolhido", async () => {
    localStorage.setItem(KEY, '1')
    expect((await load()).collapsed.value).toBe(true)
  })

  it('valor inválido cai em expandido', async () => {
    localStorage.setItem(KEY, 'abc')
    expect((await load()).collapsed.value).toBe(false)
  })

  it('getItem lançando não quebra', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect((await load()).collapsed.value).toBe(false)
  })
})
