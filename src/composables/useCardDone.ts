import { useRoutineStore } from '@/stores/routine'
import { useSessionsStore } from '@/stores/sessions'
import { useTrailsStore } from '@/stores/trails'
import { useUndo } from '@/composables/useUndo'
import type { Exercise } from '@/types'

/** Toque no botão redondo do card: marca como feito; se já estava, registra uma repetição. */
export function useCardDone() {
  const routine = useRoutineStore()
  const sessions = useSessionsStore()
  const trails = useTrailsStore()
  const { offerUndo } = useUndo()

  /** Devolve true quando o card passou a feito agora (para o avanço automático). */
  return function doneTap(nodeId: string, card: Exercise): boolean {
    if (card.completed) {
      const trailId = trails.activeTrail?.id
      routine.repeatExercise(nodeId, card.id)
      if (trailId) offerUndo('Repetição registrada', () => sessions.undoLog(trailId, card.id))
      return false
    }
    routine.toggleExercise(nodeId, card.id, true)
    offerUndo('Marcado como feito', () => routine.toggleExercise(nodeId, card.id, false))
    return true
  }
}
