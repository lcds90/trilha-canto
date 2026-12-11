import { ref, watch } from 'vue'
import { RELEASE_NOTES } from '@/data/releaseNotes'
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
 * uma única vez só com a versão mais recente (não na primeira instalação).
 * Também atende os pedidos de abrir a Curadoria vindos de outras telas.
 */
export function initAppModals() {
  const seen = localStorage.getItem(SEEN_KEY)
  const hasNotes = RELEASE_NOTES.some(n => n.version === __APP_VERSION__)
  if (!seen) localStorage.setItem(SEEN_KEY, __APP_VERSION__)
  else if (seen !== __APP_VERSION__ && hasNotes) { notesUnseen.value = true; notesLatestOnly.value = true; showNotes.value = true }
  const { requested } = useCuratorRequest()
  watch(requested, () => openCurator())
}

export function useAppModals() {
  return {
    showImport, showCurator, showNotes, notesLatestOnly, notesUnseen, importToast,
    openImport, closeImport, openCurator, closeCurator, openNotes, closeNotes, onImported,
  }
}
