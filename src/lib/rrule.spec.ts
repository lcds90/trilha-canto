import { describe, expect, it } from 'vitest'
import { buildRrule, parseRrule } from './rrule'

describe('rrule', () => {
  it('monta semanal, diária e nenhuma', () => {
    expect(buildRrule({ kind: 'weekly', days: ['MO', 'WE'] })).toBe('FREQ=WEEKLY;BYDAY=MO,WE')
    expect(buildRrule({ kind: 'daily' })).toBe('FREQ=DAILY')
    expect(buildRrule({ kind: 'none' })).toBeUndefined()
  })
  it('ordena os dias Seg..Dom', () => {
    expect(buildRrule({ kind: 'weekly', days: ['FR', 'MO'] })).toBe('FREQ=WEEKLY;BYDAY=MO,FR')
  })
  it('ida e volta', () => {
    expect(parseRrule('FREQ=WEEKLY;BYDAY=MO,WE')).toEqual({ kind: 'weekly', days: ['MO', 'WE'] })
    expect(parseRrule('RRULE:FREQ=DAILY')).toEqual({ kind: 'daily' })
    expect(parseRrule('FREQ=MONTHLY')).toEqual({ kind: 'none' })
  })
})
