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
export const TOP = 112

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
        x: i % 2 === 0 ? 74 : 158,
        y: TOP + i * STEP,
      }
    }),
  )
}
