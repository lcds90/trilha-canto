import { describe, it, expect } from 'vitest'
import { useTunerTarget } from './useTunerTarget'

describe('useTunerTarget', () => {
  it('a última nota pressionada vira o alvo', () => {
    const t = useTunerTarget('C3')
    t.press('C4')
    t.press('E4')
    expect(t.target.value).toBe('E4')
    expect(t.targetFrequency.value).toBe(329.63)
  })
  it('aceita notas fora de qualquer naipe', () => {
    const t = useTunerTarget('C3')
    t.press('C7')
    expect(t.target.value).toBe('C7')
  })
})
