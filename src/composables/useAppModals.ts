import { ref, watch } from 'vue'
import { notesBetween, RELEASE_NOTES } from '@/data/releaseNotes'
import { useCuratorRequest } from '@/composables/useCuratorRequest'

/**
 * Modais globais (Importar playlist, Curadoria de canais, Novidades): o estado
 * vive aqui para o Perfil abri-los e o App.vue montá-los uma só vez, valendo de qualquer rota.
 */
const SEEN_KEY = 'trilha-canto-seen-version'

const showImport = ref(false)
const showCurator = ref(false)
const showNotes = ref(false)
const notesLatestOnly = ref(false)
const notesUnseen = ref(false)
const importToast = ref('')
/** Versão vista antes da atualização: o modal automático lista tudo o que veio depois dela. */
const notesSince = ref<string | null>(null)

function openImport() { showImport.value = true }
function closeImport() { showImport.value = false }
function openCurator() { showCurator.value = true }
function closeCurator() { showCurator.value = false }
function openNotes() { notesLatestOnly.value = false; showNotes.value = true }
function closeNotes() {
  showNotes.value = false
  notesUnseen.value = false
  localStorage.setItem(SEEN_KEY, __APP_VERSION__)
}
let toastTimer: ReturnType<typeof setTimeout> | undefined
function onImported(count: number) {
  showImport.value = false
  importToast.value = `${count} exercício${count === 1 ? '' : 's'} adicionado${count === 1 ? '' : 's'} à rotina`
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { importToast.value = '' }, 3500)
}

/**
 * Chamar uma vez no App.vue. Novidades: após uma atualização com notas, abre sozinho
 * uma única vez com todas as versões desde a última vista (não na primeira instalação).
 * Também atende os pedidos de abrir a Curadoria vindos de outras telas.
 */
export function initAppModals() {
  const seen = localStorage.getItem(SEEN_KEY)
  if (!seen) localStorage.setItem(SEEN_KEY, __APP_VERSION__)
  else if (notesBetween(RELEASE_NOTES, seen, __APP_VERSION__).length) { notesSince.value = seen; notesUnseen.value = true; notesLatestOnly.value = true; showNotes.value = true }
  const { requested } = useCuratorRequest()
  watch(requested, () => openCurator())
}

export function useAppModals() {
  return {
    showImport, showCurator, showNotes, notesLatestOnly, notesUnseen, notesSince, importToast,
    openImport, closeImport, openCurator, closeCurator, openNotes, closeNotes, onImported,
  }
}
