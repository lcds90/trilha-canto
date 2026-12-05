// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('@/lib/firebase', () => ({ db: {}, auth: { currentUser: null } }))
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn() }))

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
