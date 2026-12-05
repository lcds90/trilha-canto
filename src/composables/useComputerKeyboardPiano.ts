import { onUnmounted, ref, watch, type Ref } from 'vue'
import { OCTAVE_DOWN_KEY, OCTAVE_UP_KEY, clampBaseOctave, keyToNote } from '@/lib/computerKeyboard'
import type { NoteName } from '@/lib/notes'
import { useKeyboardCapture } from './useKeyboardCapture'

/**
 * Toca notas pelo teclado do computador enquanto `enabled` for verdadeiro.
 * Repetição automática é ignorada; cada tecla solta a nota que ela própria iniciou
 * (mesmo se a oitava mudar no meio), e perder o foco da janela solta tudo.
 */
export function useComputerKeyboardPiano(
  enabled: Ref<boolean>,
  handlers: { onNoteOn(n: NoteName): void; onNoteOff(n: NoteName): void },
  initialOctave: number,
) {
  const baseOctave = ref(clampBaseOctave(initialOctave))
  const down = new Map<string, NoteName>()
  const { captured } = useKeyboardCapture()

  function releaseAll() {
    for (const n of down.values()) handlers.onNoteOff(n)
    down.clear()
  }

  function isTyping(t: EventTarget | null) {
    const el = t as HTMLElement | null
    return !!el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable)
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return
    const k = e.key.toLowerCase()
    if (k === OCTAVE_DOWN_KEY || k === OCTAVE_UP_KEY) {
      e.preventDefault()
      if (!e.repeat) baseOctave.value = clampBaseOctave(baseOctave.value + (k === OCTAVE_UP_KEY ? 1 : -1))
      return
    }
    const note = keyToNote(k, baseOctave.value)
    if (!note) return
    e.preventDefault()
    if (e.repeat || down.has(k)) return
    down.set(k, note)
    handlers.onNoteOn(note)
  }

  function onKeyUp(e: KeyboardEvent) {
    const k = e.key.toLowerCase()
    const note = down.get(k)
    if (!note) return
    down.delete(k)
    handlers.onNoteOff(note)
  }

  function attach() {
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', releaseAll)
    captured.value = true
  }
  function detach() {
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('blur', releaseAll)
    releaseAll()
    captured.value = false
  }

  watch(enabled, on => (on ? attach() : detach()), { immediate: true })
  onUnmounted(detach)

  return { baseOctave }
}
