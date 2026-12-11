import { ref } from 'vue'

// Página inicial aberta: começa fechada a cada abertura do app
const launcherOpen = ref(false)

export function useStartScreen() {
  function openLauncher() { launcherOpen.value = true }
  function closeLauncher() { launcherOpen.value = false }
  return { launcherOpen, openLauncher, closeLauncher }
}
