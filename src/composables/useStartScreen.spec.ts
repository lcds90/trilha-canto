// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'

describe('useStartScreen', () => {
  beforeEach(() => { localStorage.clear(); vi.resetModules() })

  it('sem preferência, a página inicial começa aberta', async () => {
    const { useStartScreen } = await import('./useStartScreen')
    const s = useStartScreen()
    expect(s.alwaysLast.value).toBe(false)
    expect(s.launcherOpen.value).toBe(true)
  })

  it('com "sempre a última", pula a página inicial', async () => {
    localStorage.setItem('trilha-musical-start-last:v1', 'true')
    const { useStartScreen } = await import('./useStartScreen')
    expect(useStartScreen().launcherOpen.value).toBe(false)
  })

  it('toggle persiste a preferência', async () => {
    const { useStartScreen, START_LAST_KEY } = await import('./useStartScreen')
    const s = useStartScreen()
    s.toggleAlwaysLast()
    expect(localStorage.getItem(START_LAST_KEY)).toBe('true')
    s.closeLauncher()
    expect(s.launcherOpen.value).toBe(false)
  })
})
