// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('@/lib/firebase', () => ({ db: {}, auth: { currentUser: null } }))
vi.mock('firebase/firestore', () => ({
  doc: vi.fn(), collection: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(async () => {}), deleteDoc: vi.fn(async () => {}),
  getDocs: vi.fn(async () => ({ empty: true, docs: [] })),
}))

describe('routine — migração para Cadência', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('converte breath salvo em cadence + instruction', async () => {
    localStorage.setItem('trilha-canto-routine', JSON.stringify([{
      id: 'respiracao', title: 'R', time: '', color: '#ffe500', completed: false,
      exercises: [{ id: 'resp-2', name: 'S', completed: false, notes: 'x', breath: { phase: 'staccato', seconds: 8, cycles: 3, consonant: 's', bpm: 90 } }],
    }]))
    const { useRoutineStore } = await import('./routine')
    const ex = useRoutineStore().nodes[0]!.exercises.find(e => e.id === 'resp-2')!
    expect(ex.breath).toBeUndefined()
    expect(ex.cadence).toEqual({ bpm: 90, beatsPerMeasure: 4, seconds: 8, repetitions: 3, visualOnly: true })
    expect(ex.instruction).toBe("⚡ Staccato ('S')")
  })

  it('rotina padrão já nasce com Cadência e sem breath', async () => {
    const { useRoutineStore } = await import('./routine')
    const nodes = useRoutineStore().nodes
    expect(nodes[0]!.exercises).toHaveLength(5)
    expect(nodes.flatMap(n => n.exercises).some(e => e.breath)).toBe(false)
    expect(nodes[0]!.exercises.find(e => e.id === 'resp-1')?.cadence?.seconds).toBe(5)
  })
})

describe('routine — etapa concluída com ≥1 card', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('isNodeDone exige ao menos 1 card concluído', async () => {
    const { isNodeDone } = await import('./routine')
    const ex = (completed: boolean) => ({ id: 'x', name: 'x', completed })
    expect(isNodeDone({ exercises: [] })).toBe(false)
    expect(isNodeDone({ exercises: [ex(false)] })).toBe(false)
    expect(isNodeDone({ exercises: [ex(true), ex(false)] })).toBe(true)
  })

  it('marcar 1 card conclui a etapa e desmarcar reabre', async () => {
    const { useRoutineStore } = await import('./routine')
    const store = useRoutineStore()
    store.toggleExercise('respiracao', 'resp-1')
    expect(store.nodes[0]!.completed).toBe(true)
    store.toggleExercise('respiracao', 'resp-1')
    expect(store.nodes[0]!.completed).toBe(false)
  })

  it('excluir o único card concluído reabre a etapa', async () => {
    const { useRoutineStore } = await import('./routine')
    const store = useRoutineStore()
    store.toggleExercise('respiracao', 'resp-1')
    store.removeExercise('respiracao', 'resp-1')
    expect(store.nodes[0]!.completed).toBe(false)
  })

  it('adicionar card não reabre etapa já concluída', async () => {
    const { useRoutineStore } = await import('./routine')
    const store = useRoutineStore()
    store.toggleExercise('respiracao', 'resp-1')
    store.createCard('respiracao', { name: 'Novo' })
    expect(store.nodes[0]!.completed).toBe(true)
  })

  it('isAllCompleted ignora etapas vazias e dispara a celebração', async () => {
    const { nextTick } = await import('vue')
    const { useRoutineStore } = await import('./routine')
    const store = useRoutineStore()
    store.nodes[4]!.exercises = []
    for (const n of store.nodes.slice(0, 4)) store.toggleExercise(n.id, n.exercises[0]!.id)
    expect(store.isAllCompleted).toBe(true)
    await nextTick()
    expect(store.showCompletionCelebration).toBe(true)
    const { useTrailsStore } = await import('./trails')
    expect(store.celebratedTrailId).toBe(useTrailsStore().activeTrail?.id)
    expect(store.celebratedTrailId).toBeTruthy()
    store.dismissCelebration()
    expect(store.celebratedTrailId).toBeNull()
    for (const n of store.nodes) n.exercises = []
    expect(store.isAllCompleted).toBe(false)
  })

  it('completeNode marca todos os cards', async () => {
    const { useRoutineStore } = await import('./routine')
    const store = useRoutineStore()
    store.completeNode('respiracao')
    expect(store.nodes[0]!.exercises.every(e => e.completed)).toBe(true)
    expect(store.nodes[0]!.completed).toBe(true)
  })

  const legacy = () => [{
    id: 'respiracao', title: 'R', time: '', color: '#ffe500', completed: false,
    exercises: [{ id: 'a', name: 'A', completed: true }, { id: 'b', name: 'B', completed: false }],
  }]

  it('recalcula completed salvo com a regra antiga no localStorage', async () => {
    localStorage.setItem('trilha-canto-routine', JSON.stringify(legacy()))
    const { useRoutineStore } = await import('./routine')
    expect(useRoutineStore().nodes[0]!.completed).toBe(true)
  })

  it('recalcula completed vindo do Firestore', async () => {
    const firebase = await import('@/lib/firebase')
    const firestore = await import('firebase/firestore')
    const { getLocalDayISO } = await import('@/lib/date')
    ;(firebase.auth as { currentUser: unknown }).currentUser = { uid: 'u' }
    vi.mocked(firestore.getDoc).mockResolvedValueOnce({
      exists: () => true,
      data: () => ({ routine: legacy(), lastActiveDate: getLocalDayISO() }),
    } as never)
    const { useRoutineStore } = await import('./routine')
    const store = useRoutineStore()
    await store.syncFromCloud()
    expect(store.nodes[0]!.completed).toBe(true)
    ;(firebase.auth as { currentUser: unknown }).currentUser = null
  })
})

describe('routine — registro no treino', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  async function stores() {
    const { useRoutineStore } = await import('./routine')
    const { useSessionsStore } = await import('./sessions')
    const { useTrailsStore } = await import('./trails')
    return { routine: useRoutineStore(), sessions: useSessionsStore(), trailId: useTrailsStore().activeTrail!.id }
  }

  it('toggleExercise registra só na passagem para feito e remove ao desmarcar', async () => {
    const { routine, sessions, trailId } = await stores()
    routine.toggleExercise('respiracao', 'resp-1', true)
    routine.toggleExercise('respiracao', 'resp-1', true) // vídeo terminou de novo
    expect(sessions.pendingCards(trailId)).toEqual([expect.objectContaining({ cardId: 'resp-1', nodeId: 'respiracao', times: 1 })])
    routine.toggleExercise('respiracao', 'resp-1', false)
    expect(sessions.pendingCards(trailId)).toEqual([])
  })

  it('repeatExercise soma uma vez sem mexer no ✓', async () => {
    const { routine, sessions, trailId } = await stores()
    routine.toggleExercise('respiracao', 'resp-1', true)
    routine.repeatExercise('respiracao', 'resp-1')
    expect(sessions.pendingCards(trailId)[0]!.times).toBe(2)
    expect(routine.nodes[0]!.exercises.find(e => e.id === 'resp-1')!.completed).toBe(true)
  })
})
