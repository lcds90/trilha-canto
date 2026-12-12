import { computed, type ComputedRef } from 'vue'
import { useRoutineStore } from '@/stores/routine'
import { usePlayerStore } from '@/stores/player'

export interface Stage {
  id: string
  title: string
  index: number
  completed: boolean
  active: boolean
  x: number
  y: number
}

export const STEP = 160
/** Menor espaçamento antes de os nós se atropelarem; abaixo disso o mapa rola. */
export const MIN_STEP = 112
export const TOP = 96
/** Folga sob o último nó: círculo, rótulo e os 15px da flutuação. */
export const BOTTOM = 90

/** Etapas da trilha com progresso, estado e posição no mapa vertical. */
export function useStages(): ComputedRef<Stage[]> {
  const routineStore = useRoutineStore()
  const playerStore = usePlayerStore()
  return computed(() =>
    routineStore.nodes.map((n, i) => {
      return {
        id: n.id,
        title: n.title,
        index: i,
        completed: n.completed,
        active: playerStore.activeNodeIndex === i,
        x: i % 2 === 0 ? 100 : 140,
        y: TOP + i * STEP,
      }
    }),
  )
}
