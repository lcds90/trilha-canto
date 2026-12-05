import { computed, ref } from 'vue'

/**
 * Tema da interface: claro, escuro ou seguindo o sistema.
 *
 * A preferência fica no localStorage (`trilha-theme`) e é aplicada como
 * `data-theme` no <html>. O index.html aplica o mesmo valor antes do primeiro
 * paint, para o F5 não piscar no tema errado.
 */
export type ThemePreference = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

const STORAGE_KEY = 'trilha-theme'
// Cor da barra do navegador/PWA = --bg de cada tema
const THEME_COLOR: Record<ResolvedTheme, string> = { dark: '#080A16', light: '#F3F4F9' }

function readPreference(): ThemePreference {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    if (v === 'light' || v === 'dark' || v === 'system') return v
  } catch { /* storage bloqueado: segue o sistema */ }
  return 'system'
}

const media = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(prefers-color-scheme: light)')
  : null

const preference = ref<ThemePreference>(readPreference())
const systemLight = ref(media?.matches ?? false)

const resolved = computed<ResolvedTheme>(() =>
  preference.value === 'system' ? (systemLight.value ? 'light' : 'dark') : preference.value,
)

function apply() {
  if (typeof document === 'undefined') return
  const theme = resolved.value
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme])
}

let initialized = false
function init() {
  if (initialized) return
  initialized = true
  media?.addEventListener('change', (e) => {
    systemLight.value = e.matches
    apply()
  })
  apply()
}

function setTheme(value: ThemePreference) {
  preference.value = value
  try { localStorage.setItem(STORAGE_KEY, value) } catch { /* sem persistência */ }
  apply()
}

export function useTheme() {
  init()
  return { preference, resolved, setTheme }
}
