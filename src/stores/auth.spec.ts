// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const h = vi.hoisted(() => ({
  listener: null as null | ((u: { uid: string } | null) => Promise<void> | void),
  signOut: vi.fn(async () => {}),
  calReset: vi.fn(),
  sesReset: vi.fn(),
}))
vi.mock('@/lib/firebase', () => ({ auth: {} }))
vi.mock('firebase/auth', () => ({
  GoogleAuthProvider: class {},
  signInWithPopup: vi.fn(),
  signOut: h.signOut,
  onAuthStateChanged: (_a: unknown, cb: typeof h.listener) => { h.listener = cb },
}))
vi.mock('./calendar', () => ({ useCalendarStore: () => ({ resetForLogout: h.calReset, syncPrefsFromCloud: async () => {} }) }))
vi.mock('./sessions', () => ({ useSessionsStore: () => ({ resetForLogout: h.sesReset }) }))
vi.mock('./trails', () => ({ useTrailsStore: () => ({ syncFromCloud: async () => {} }) }))
vi.mock('./streak', () => ({ useStreakStore: () => ({ syncFromCloud: async () => {} }) }))

import { useAuthStore } from './auth'

beforeEach(() => {
  setActivePinia(createPinia())
  h.listener = null
  h.calReset.mockClear()
  h.sesReset.mockClear()
})

describe('auth store', () => {
  it('logout zera agenda e sessão da conta', async () => {
    const a = useAuthStore()
    await h.listener!({ uid: 'u1' })
    await a.logout()
    expect(h.signOut).toHaveBeenCalled()
    expect(h.calReset).toHaveBeenCalledTimes(1)
    expect(h.sesReset).toHaveBeenCalledTimes(1)
  })

  it('troca para outra conta zera; mesma conta não', async () => {
    useAuthStore()
    await h.listener!({ uid: 'u1' })
    await h.listener!({ uid: 'u1' })
    expect(h.calReset).not.toHaveBeenCalled()
    await h.listener!({ uid: 'u2' })
    expect(h.calReset).toHaveBeenCalledTimes(1)
    expect(h.sesReset).toHaveBeenCalledTimes(1)
  })
})
