import { describe, expect, it } from 'vitest'
import { breathToCadence, clampCadence, migrateExerciseCadence, CADENCE_TOOLTIP } from './cadence'
import type { Exercise } from '@/types'

describe('cadence', () => {
  it('staccato vira bpm do breath, só visual, instrução com consoante', () => {
    expect(breathToCadence({ phase: 'staccato', seconds: 8, cycles: 3, consonant: 's', bpm: 90 })).toEqual({
      cadence: { bpm: 90, beatsPerMeasure: 4, seconds: 8, repetitions: 3, visualOnly: true },
      instruction: "⚡ Staccato ('S')",
    })
  })
  it('inhale usa 60 bpm', () => {
    const r = breathToCadence({ phase: 'inhale', seconds: 5, cycles: 3 })
    expect(r.cadence.bpm).toBe(60)
    expect(r.instruction).toBe('🌬️ Inspiração')
  })
  it('migrate remove breath e é idempotente', () => {
    const ex = { id: 'a', name: 'x', completed: false, breath: { phase: 'hold', seconds: 4, cycles: 3 } } as Exercise
    migrateExerciseCadence(ex)
    migrateExerciseCadence(ex)
    expect(ex.breath).toBeUndefined()
    expect(ex.cadence?.seconds).toBe(4)
    expect(ex.instruction).toBe('🛡️ Isometria')
  })
  it('cadence existente vence breath legado', () => {
    const ex = {
      id: 'a', name: 'x', completed: false,
      cadence: { bpm: 120, beatsPerMeasure: 3, seconds: 30, repetitions: 2 },
      breath: { phase: 'inhale', seconds: 5, cycles: 3 },
    } as Exercise
    migrateExerciseCadence(ex)
    expect(ex.cadence!.bpm).toBe(120)
    expect(ex.breath).toBeUndefined()
    expect(ex.instruction).toBeUndefined()
  })
  it('clamp', () => {
    expect(clampCadence({ bpm: 10, beatsPerMeasure: 20, seconds: 1, repetitions: 99 })).toEqual({
      bpm: 30, beatsPerMeasure: 12, seconds: 2, repetitions: 50,
    })
  })
  it('tooltip menciona metrônomo de prática', () => {
    expect(CADENCE_TOOLTIP).toContain('Metrônomo de prática')
  })
})
