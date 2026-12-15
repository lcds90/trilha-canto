// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'
import { createPinia, setActivePinia, type Pinia } from 'pinia'

vi.mock('@/lib/firebase', () => ({ db: {}, auth: { currentUser: null } }))
vi.mock('firebase/firestore', () => ({
  doc: vi.fn(), collection: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(async () => {}), deleteDoc: vi.fn(async () => {}),
  getDocs: vi.fn(async () => ({ empty: true, docs: [] })),
}))
vi.mock('@/lib/ytCache', () => ({ checkVideos: vi.fn(async () => new Map()) }))

import CardList from './CardList.vue'
import { useRoutineStore } from '@/stores/routine'
import { useSessionsStore } from '@/stores/sessions'
import { useTrailsStore } from '@/stores/trails'

let pinia: Pinia
beforeEach(() => {
  localStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
})

describe('CardList: feito e repetir', () => {
  it('card feito oferece "Repetir exercício", que registra sem desmarcar', async () => {
    const routine = useRoutineStore()
    const sessions = useSessionsStore()
    const trailId = useTrailsStore().activeTrail!.id
    const node = routine.nodes[0]!
    const [first, second] = node.exercises
    routine.toggleExercise(node.id, first!.id, true)
    const el = document.createElement('div')
    createApp(CardList).use(pinia).mount(el)
    await nextTick()

    expect(el.querySelector(`[aria-label="Marcar ${second!.name} como feito"]`)).toBeTruthy()
    expect(el.querySelector(`[aria-label="Desmarcar ${first!.name}"]`)).toBeNull()
    el.querySelector<HTMLButtonElement>(`[aria-label="Repetir exercício ${first!.name}"]`)!.click()

    expect(routine.nodes[0]!.exercises[0]!.completed).toBe(true)
    expect(sessions.pendingCards(trailId)).toEqual([expect.objectContaining({ cardId: first!.id, times: 2 })])
  })
})
