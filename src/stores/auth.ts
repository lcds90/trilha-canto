import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged, type User } from 'firebase/auth'
import { auth } from '@/lib/firebase'
import { useTrailsStore } from './trails'
import { useStreakStore } from './streak'
import { useCalendarStore } from './calendar'
import { useSessionsStore } from './sessions'

const HYDRATE_TIMEOUT_MS = 4000

export const useAuthStore = defineStore('auth', () => {
  const provider = new GoogleAuthProvider()
  const user = ref<User | null>(null)
  // loading: o Firebase ainda não disse se há sessão.
  // hydrating: há sessão, mas a rotina/ofensiva da nuvem ainda não chegou.
  // ready: o app pode aparecer sem trocar conteúdo na cara da pessoa.
  const loading = ref(true)
  const hydrating = ref(false)
  const ready = computed(() => !loading.value && !hydrating.value)
  const signingIn = ref(false)
  const error = ref<string | null>(null)
  // Última conta vista: trocar de conta (ou sair) zera o que era da anterior
  let lastUid: string | null = null

  /** Token, agenda e sessão em curso são da conta: não passam para a próxima pessoa. */
  function resetAccountState() {
    useCalendarStore().resetForLogout()
    useSessionsStore().resetForLogout()
  }

  // E2E: o Playwright injeta um usuário falso via addInitScript (e2e/fixtures.ts).
  // Só vale no dev ou num build com VITE_E2E=true; sem sync com o Firestore.
  const e2eUser = (import.meta.env.DEV || import.meta.env.VITE_E2E === 'true')
    ? (window as { __E2E_USER__?: Partial<User> }).__E2E_USER__
    : undefined
  if (e2eUser) {
    user.value = e2eUser as User
    loading.value = false
  } else onAuthStateChanged(auth, async (u) => {
    if (!u) {
      if (lastUid) resetAccountState()
      lastUid = null
      user.value = null
      loading.value = false
      return
    }
    if (lastUid && lastUid !== u.uid) resetAccountState()
    lastUid = u.uid
    // Segura o splash até os dados da nuvem chegarem (com teto: offline, o
    // Firestore pode demorar e o cache local já serve para praticar).
    hydrating.value = true
    user.value = u
    loading.value = false
    // Trilhas (que alimentam a rotina) sincronizam antes da visão da rotina ser usada
    const trailsStore = useTrailsStore()
    const streakStore = useStreakStore()
    const calendarStore = useCalendarStore()
    const sync = Promise.all([trailsStore.syncFromCloud(), streakStore.syncFromCloud(), calendarStore.syncPrefsFromCloud()])
    await Promise.race([sync, new Promise(r => setTimeout(r, HYDRATE_TIMEOUT_MS))])
    hydrating.value = false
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
      // (exceto o que é da conta: token/agenda e sessão em curso)
      resetAccountState()
      lastUid = null
    } catch (err) {
      console.error('Logout error', err)
    }
  }

  return {
    user,
    loading,
    hydrating,
    ready,
    signingIn,
    error,
    login,
    logout
  }
})
