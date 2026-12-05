import { defineStore } from 'pinia'
import { ref } from 'vue'
import { signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged, type User } from 'firebase/auth'
import { auth } from '@/lib/firebase'
import { useRoutineStore } from './routine'
import { useStreakStore } from './streak'

export const useAuthStore = defineStore('auth', () => {
  const provider = new GoogleAuthProvider()
  const user = ref<User | null>(null)
  const loading = ref(true)
  const signingIn = ref(false)
  const error = ref<string | null>(null)

  // E2E: o Playwright injeta um usuário falso via addInitScript (e2e/fixtures.ts).
  // Só vale no dev ou num build com VITE_E2E=true; sem sync com o Firestore.
  const e2eUser = (import.meta.env.DEV || import.meta.env.VITE_E2E === 'true')
    ? (window as { __E2E_USER__?: Partial<User> }).__E2E_USER__
    : undefined
  if (e2eUser) {
    user.value = e2eUser as User
    loading.value = false
  } else onAuthStateChanged(auth, async (u) => {
    user.value = u
    loading.value = false
    if (u) {
      const routineStore = useRoutineStore()
      const streakStore = useStreakStore()
      await routineStore.syncFromCloud()
      await streakStore.syncFromCloud()
    }
  })

  async function login() {
    error.value = null
    signingIn.value = true
    try {
      await signInWithPopup(auth, provider)
    } catch (err) {
      const code = (err as { code?: string }).code ?? ''
      // Fechar o popup não é erro: a pessoa só desistiu
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        error.value = code === 'auth/popup-blocked'
          ? 'O navegador bloqueou a janela do Google. Libere pop-ups para este site e tente de novo.'
          : code === 'auth/network-request-failed'
            ? 'Sem conexão. Verifique a internet e tente de novo.'
            : 'Não foi possível entrar. Tente de novo.'
      }
      console.error('Login error', err)
    } finally {
      signingIn.value = false
    }
  }

  async function logout() {
    try {
      await signOut(auth)
      // When logging out, we can optionally clear or reset state
      // For now we keep the local state so the user can continue using it offline
    } catch (err) {
      console.error('Logout error', err)
    }
  }

  return {
    user,
    loading,
    signingIn,
    error,
    login,
    logout
  }
})
