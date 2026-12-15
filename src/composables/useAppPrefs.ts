import { ref } from 'vue'

/** Preferências locais (por dispositivo) do Foco e do Perfil. */
export const FOCUS_ON_OPEN_KEY = 'trilha-musical-focus-on-open:v1'
/** Chave antiga ("sempre abrir na última trilha"), removida na primeira carga. */
const LEGACY_START_LAST_KEY = 'trilha-musical-start-last:v1'
/** Chave antiga ("entrar sozinho na trilha do horário"): o treino agora só começa por um toque. */
const LEGACY_AUTO_ENTER_KEY = 'trilha-musical-auto-enter-slot:v1'

function read(key: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(key)
    return v === null ? fallback : v === 'true'
  } catch { return fallback }
}
function write(key: string, v: boolean) {
  try { localStorage.setItem(key, String(v)) } catch { /* modo privado */ }
}

try { localStorage.removeItem(LEGACY_START_LAST_KEY)
  localStorage.removeItem(LEGACY_AUTO_ENTER_KEY) } catch { /* modo privado */ }

/** Visualização em que a Agenda abre; sem escolha salva, Dia · Relógio. */
export const AGENDA_VIEW_KEY = 'trilha-musical-agenda-view:v1'
export const AGENDA_VIEWS = [
  { value: 'day-clock', label: 'Dia · Relógio' },
  { value: 'day-grid', label: 'Dia · Grade' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mês' },
] as const
export type AgendaDefaultView = (typeof AGENDA_VIEWS)[number]['value']
function readAgendaView(): AgendaDefaultView {
  try {
    const v = localStorage.getItem(AGENDA_VIEW_KEY)
    return AGENDA_VIEWS.find((x) => x.value === v)?.value ?? 'day-clock'
  } catch { return 'day-clock' }
}

const agendaView = ref<AgendaDefaultView>(readAgendaView())
const focusOnOpen = ref(read(FOCUS_ON_OPEN_KEY, true))

export function useAppPrefs() {
  function setFocusOnOpen(v: boolean) { focusOnOpen.value = v; write(FOCUS_ON_OPEN_KEY, v) }
  function setAgendaView(v: AgendaDefaultView) {
    agendaView.value = v
    try { localStorage.setItem(AGENDA_VIEW_KEY, v) } catch { /* modo privado */ }
  }
  return { agendaView, setAgendaView, focusOnOpen, setFocusOnOpen }
}
