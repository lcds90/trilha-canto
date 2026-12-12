import { ref } from 'vue'
import { getLocalDayISO } from '@/lib/date'

/** Dia em que algo já começou (trilha escolhida ou treino iniciado): o launcher não volta a abrir sozinho. */
export const STARTED_DAY_KEY = 'trilha-musical-started-day:v1'

// Página inicial aberta: começa fechada a cada abertura do app
const launcherOpen = ref(false)
// Enquanto a agenda carrega, o Foco ainda não sabe se começa no palco ou na escolha da trilha
const deciding = ref(false)

export function useStartScreen() {
  function openLauncher() { launcherOpen.value = true }
  function closeLauncher() { launcherOpen.value = false }
  function markStarted() {
    try { localStorage.setItem(STARTED_DAY_KEY, getLocalDayISO()) } catch { /* modo privado */ }
  }
  function startedToday(): boolean {
    try { return localStorage.getItem(STARTED_DAY_KEY) === getLocalDayISO() } catch { return false }
  }
  return { launcherOpen, deciding, openLauncher, closeLauncher, markStarted, startedToday }
}
