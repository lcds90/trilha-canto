import { ref } from 'vue'

interface UndoEntry {
  message: string
  undo: () => void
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
  current.value = { message, undo }
  timer = setTimeout(clear, ms)
}

function runUndo() {
  const entry = current.value
  clear()
  entry?.undo()
}

export function useUndo() {
  return { current, offerUndo, runUndo, dismiss: clear }
}
