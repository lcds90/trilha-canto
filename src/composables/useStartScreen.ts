import { ref } from 'vue'

/** Preferência: pular a página inicial e abrir direto na última trilha usada. */
export const START_LAST_KEY = 'trilha-musical-start-last:v1'

function readPref(): boolean {
  try { return localStorage.getItem(START_LAST_KEY) === 'true' } catch { return false }
}

const alwaysLast = ref(readPref())
// Página inicial aberta: começa aberta a cada abertura do app, salvo se a preferência pular
const launcherOpen = ref(!alwaysLast.value)

export function useStartScreen() {
  function setAlwaysLast(v: boolean) {
    alwaysLast.value = v
    try { localStorage.setItem(START_LAST_KEY, String(v)) } catch { /* modo privado */ }
  }
  function toggleAlwaysLast() { setAlwaysLast(!alwaysLast.value) }
  function openLauncher() { launcherOpen.value = true }
  function closeLauncher() { launcherOpen.value = false }
  return { alwaysLast, launcherOpen, setAlwaysLast, toggleAlwaysLast, openLauncher, closeLauncher }
}
