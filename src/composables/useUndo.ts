import { ref } from 'vue'

interface UndoEntry {
  message: string
  /** Ação do botão do aviso; sem ela, o aviso é só informativo. */
  undo?: () => void
  /** Rótulo do botão (padrão do desfazer: "Desfazer"). */
  label: string
}

const current = ref<UndoEntry | null>(null)
let timer: ReturnType<typeof setTimeout> | null = null

function clear() {
  if (timer !== null) clearTimeout(timer)
  timer = null
  current.value = null
}

/** Mostra um aviso com "Desfazer" por alguns segundos (um por vez). */
function offerUndo(message: string, undo: () => void, ms = 6000) {
  clear()
  current.value = { message, undo, label: 'Desfazer' }
  timer = setTimeout(clear, ms)
}

/**
 * Aviso curto no mesmo lugar do desfazer. Com `action`, mostra um botão (ex.: "Tentar de novo");
 * sem ela, é só informativo. Falhas ficam mais tempo na tela que confirmações.
 */
function notify(message: string, action?: { label: string; run: () => void }, ms = action ? 10000 : 4000) {
  clear()
  current.value = { message, undo: action?.run, label: action?.label ?? '' }
  timer = setTimeout(clear, ms)
}

function runUndo() {
  const entry = current.value
  clear()
  entry?.undo?.()
}

export function useUndo() {
  return { current, offerUndo, notify, runUndo, dismiss: clear }
}
