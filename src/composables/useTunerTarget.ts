import { computed, ref, type ComputedRef, type Ref } from 'vue'
import { noteFrequency, type NoteName } from '@/lib/notes'

/** Nota-alvo do afinador em tela cheia: a última tecla tocada (tela, grade ou MIDI) vence. */
export function useTunerTarget(initial: NoteName): { target: Ref<NoteName>; targetFrequency: ComputedRef<number>; press: (n: NoteName) => void } {
  const target = ref<NoteName>(initial)
  const targetFrequency = computed(() => noteFrequency(target.value))
  function press(n: NoteName) { target.value = n }
  return { target, targetFrequency, press }
}
