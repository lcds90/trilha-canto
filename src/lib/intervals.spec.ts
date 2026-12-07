import { describe, expect, it } from 'vitest'
import { DEFAULT_EAR_PROGRESS, INTERVALS, ROUND_SIZE, STARTER_SET, makeQuestion, mergeEarProgress, nextProgress, scoreRound, type EarProgress } from './intervals'
import { noteToMidi } from './notes'

const seq = (vals: number[]) => { let i = 0; return () => vals[i++ % vals.length]! }
const round = (hits: number) => Array.from({ length: ROUND_SIZE }, (_, i) => ({ intervalId: '2M', hit: i < hits }))

describe('intervals', () => {
  it('tem 12 intervalos e o conjunto inicial', () => {
    expect(INTERVALS).toHaveLength(12)
    expect(STARTER_SET).toEqual(['2M', '3M', '5J', '8J'])
    expect(DEFAULT_EAR_PROGRESS.unlocked).toEqual(STARTER_SET)
    expect(DEFAULT_EAR_PROGRESS.directions).toEqual(['asc'])
  })

  it('scoreRound: 7/10 passa, 6/10 não', () => {
    const a = (n: number) => Array.from({ length: 10 }, (_, i) => i < n)
    expect(scoreRound(a(7))).toEqual({ correct: 7, percent: 70, passed: true })
    expect(scoreRound(a(6)).passed).toBe(false)
  })

  it('makeQuestion: intervalo desbloqueado, opções sem duplicata e alvo correto', () => {
    for (const r of [0, 0.3, 0.6, 0.99]) {
      const q = makeQuestion(DEFAULT_EAR_PROGRESS, seq([r, 1 - r, r / 2]))
      expect(DEFAULT_EAR_PROGRESS.unlocked).toContain(q.intervalId)
      expect(q.options).toContain(q.intervalId)
      expect(new Set(q.options).size).toBe(q.options.length)
      const semi = INTERVALS.find(i => i.id === q.intervalId)!.semitones
      expect(noteToMidi(q.target) - noteToMidi(q.root)).toBe(semi)
    }
  })

  it('makeQuestion: no máximo 6 opções e direção descendente invertida', () => {
    const p: EarProgress = { unlocked: INTERVALS.map(i => i.id), directions: ['desc'], stats: {} }
    const q = makeQuestion(p, seq([0.5, 0.2, 0.7]))
    expect(q.options.length).toBeLessThanOrEqual(6)
    expect(q.options).toContain(q.intervalId)
    expect(q.direction).toBe('desc')
    expect(noteToMidi(q.target)).toBeLessThanOrEqual(noteToMidi(q.root))
  })

  it('nextProgress: 9/10 desbloqueia 4J; 8/10 não desbloqueia', () => {
    expect(nextProgress(DEFAULT_EAR_PROGRESS, round(9)).unlocked).toContain('4J')
    expect(nextProgress(DEFAULT_EAR_PROGRESS, round(8)).unlocked).toEqual(STARTER_SET)
  })

  it('nextProgress: soma estatísticas por intervalo', () => {
    const p = nextProgress(DEFAULT_EAR_PROGRESS, round(6))
    expect(p.stats['2M']).toEqual({ h: 6, m: 4 })
  })

  it('nextProgress: com todos ascendentes, adiciona desc e depois harmonic', () => {
    const all: EarProgress = { unlocked: INTERVALS.map(i => i.id), directions: ['asc'], stats: {} }
    const p1 = nextProgress(all, round(10))
    expect(p1.directions).toEqual(['asc', 'desc'])
    expect(nextProgress(p1, round(10)).directions).toEqual(['asc', 'desc', 'harmonic'])
  })

  it('mergeEarProgress une desbloqueios e mantém o maior por estatística', () => {
    const a: EarProgress = { unlocked: ['2M', '4J'], directions: ['asc'], stats: { '2M': { h: 3, m: 1 } } }
    const b: EarProgress = { unlocked: ['2M', '6M'], directions: ['asc', 'desc'], stats: { '2M': { h: 1, m: 5 } } }
    const m = mergeEarProgress(a, b)
    expect(new Set(m.unlocked)).toEqual(new Set(['2M', '4J', '6M']))
    expect(m.directions).toEqual(['asc', 'desc'])
    expect(m.stats['2M']).toEqual({ h: 3, m: 5 })
  })
})
