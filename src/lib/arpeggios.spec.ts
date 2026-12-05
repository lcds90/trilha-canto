import { describe, expect, it } from 'vitest'
import { ARPEGGIO_PATTERNS, buildArpeggio } from './arpeggios'

const intervals = (id: string) => ARPEGGIO_PATTERNS.find(p => p.id === id)!.intervals

describe('buildArpeggio', () => {
  it('monta o arpejo maior a partir da tônica', () => {
    expect(buildArpeggio('C3', intervals('major'))).toEqual(['C3', 'E3', 'G3', 'E3', 'C3'])
  })

  it('monta o menor com terça menor', () => {
    expect(buildArpeggio('A2', intervals('minor'))).toEqual(['A2', 'C3', 'E3', 'C3', 'A2'])
  })

  it('desce a tônica para a nota mais aguda caber em E4', () => {
    const seq = buildArpeggio('E4', intervals('major'))
    expect(seq[0]).toBe('A3')
    expect(seq).toContain('E4')
  })

  it('escala de oitava a partir de G2 sobe até G3 e volta', () => {
    const seq = buildArpeggio('G2', intervals('scale-octave'))
    expect(seq[0]).toBe('G2')
    expect(seq[7]).toBe('G3')
    expect(seq.at(-1)).toBe('G2')
  })

  it('todo padrão cabe na tessitura a partir de qualquer tônica', () => {
    for (const p of ARPEGGIO_PATTERNS) {
      for (const t of ['G2', 'C3', 'E4'] as const) expect(buildArpeggio(t, p.intervals).length).toBe(p.intervals.length)
    }
  })
})
