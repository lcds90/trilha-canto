import { describe, expect, it } from 'vitest'
import { STREAK_PHRASES, fillName, phrasesForDay } from './streakPhrases'

describe('frases de incentivo da ofensiva', () => {
  it('tem 90 frases distintas, todas com {nome}', () => {
    expect(STREAK_PHRASES).toHaveLength(90)
    expect(new Set(STREAK_PHRASES).size).toBe(90)
    for (const p of STREAK_PHRASES) expect(p).toContain('{nome}')
  })

  it('usa linguagem neutra de prática musical, sem tratar canto como atividade exclusiva', () => {
    for (const p of STREAK_PHRASES) expect(p).not.toMatch(/cant|voz|vocal|garganta|diafragma|barítono|lábios|grave/i)
  })

  it('dá 3 frases por dia, fixas, sem repetir em 30 dias', () => {
    expect(phrasesForDay('2026-12-05')).toEqual(phrasesForDay('2026-12-05'))
    const seen = new Set<string>()
    for (let i = 0; i < 30; i++) {
      const d = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10)
      const day = phrasesForDay(d)
      expect(day).toHaveLength(3)
      day.forEach(p => seen.add(p))
    }
    expect(seen.size).toBe(90)
  })

  it('preenche o nome ou remove o vocativo', () => {
    expect(fillName('Bora, {nome}!', 'Ana')).toBe('Bora, Ana!')
    expect(fillName('Bora, {nome}!', '')).toBe('Bora!')
    expect(fillName('{nome}, hoje é dia.', '')).toBe('Hoje é dia.')
  })
})
