import { describe, it, expect } from 'vitest'
import { nearestString, nearestChromatic } from './guitarTuning'

describe('guitarTuning', () => {
  it('110 Hz é A2 afinado', () => {
    const r = nearestString(110)
    expect(r.note).toBe('A2')
    expect(Math.abs(r.cents)).toBeLessThanOrEqual(1)
  })
  it('84 Hz cai em E2', () => expect(nearestString(84).note).toBe('E2'))
  it('440 Hz é A4 no cromático', () => expect(nearestChromatic(440)).toEqual({ note: 'A4', cents: 0 }))
})
