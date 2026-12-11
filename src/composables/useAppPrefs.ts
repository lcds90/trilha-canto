import { ref } from 'vue'

/** Preferências locais (por dispositivo) do Foco e do Perfil. */
export const AUTO_ENTER_SLOT_KEY = 'trilha-musical-auto-enter-slot:v1'
export const FOCUS_ON_OPEN_KEY = 'trilha-musical-focus-on-open:v1'
/** Chave antiga ("sempre abrir na última trilha"), removida na primeira carga. */
const LEGACY_START_LAST_KEY = 'trilha-musical-start-last:v1'

function read(key: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(key)
    return v === null ? fallback : v === 'true'
  } catch { return fallback }
}
function write(key: string, v: boolean) {
  try { localStorage.setItem(key, String(v)) } catch { /* modo privado */ }
}

try { localStorage.removeItem(LEGACY_START_LAST_KEY) } catch { /* modo privado */ }

const autoEnterSlot = ref(read(AUTO_ENTER_SLOT_KEY, false))
const focusOnOpen = ref(read(FOCUS_ON_OPEN_KEY, true))

export function useAppPrefs() {
  function setAutoEnterSlot(v: boolean) { autoEnterSlot.value = v; write(AUTO_ENTER_SLOT_KEY, v) }
  function setFocusOnOpen(v: boolean) { focusOnOpen.value = v; write(FOCUS_ON_OPEN_KEY, v) }
  return { autoEnterSlot, focusOnOpen, setAutoEnterSlot, setFocusOnOpen }
}
