// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'

describe('useAppPrefs', () => {
  beforeEach(() => { localStorage.clear(); vi.resetModules() })

  it('padrões: auto-enter false, foco ao abrir true', async () => {
    const { useAppPrefs } = await import('./useAppPrefs')
    const p = useAppPrefs()
    expect(p.autoEnterSlot.value).toBe(false)
    expect(p.focusOnOpen.value).toBe(true)
  })

  it('setX persiste nas chaves exatas e lê de volta', async () => {
    const { useAppPrefs } = await import('./useAppPrefs')
    const p = useAppPrefs()
    p.setAutoEnterSlot(true)
    p.setFocusOnOpen(false)
    expect(localStorage.getItem('trilha-musical-auto-enter-slot:v1')).toBe('true')
    expect(localStorage.getItem('trilha-musical-focus-on-open:v1')).toBe('false')
    vi.resetModules()
    const again = (await import('./useAppPrefs')).useAppPrefs()
    expect(again.autoEnterSlot.value).toBe(true)
    expect(again.focusOnOpen.value).toBe(false)
  })

  it('remove a chave antiga start-last', async () => {
    localStorage.setItem('trilha-musical-start-last:v1', 'true')
    await import('./useAppPrefs')
    expect(localStorage.getItem('trilha-musical-start-last:v1')).toBeNull()
  })
})
