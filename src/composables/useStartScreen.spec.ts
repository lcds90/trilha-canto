// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'

describe('useStartScreen', () => {
  beforeEach(() => { localStorage.clear(); vi.resetModules() })

  it('a página inicial começa fechada', async () => {
    const { useStartScreen } = await import('./useStartScreen')
    expect(useStartScreen().launcherOpen.value).toBe(false)
  })

  it('ignora a chave antiga start-last', async () => {
    localStorage.setItem('trilha-musical-start-last:v1', 'false')
    const { useStartScreen } = await import('./useStartScreen')
    expect(useStartScreen().launcherOpen.value).toBe(false)
  })

  it('open/close alternam launcherOpen', async () => {
    const { useStartScreen } = await import('./useStartScreen')
    const s = useStartScreen()
    s.openLauncher()
    expect(s.launcherOpen.value).toBe(true)
    s.closeLauncher()
    expect(s.launcherOpen.value).toBe(false)
  })
})
