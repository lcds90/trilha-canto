/**
 * Treino de intervalos de ouvido (lógica pura, sem áudio).
 * Uma rodada tem 10 perguntas; ≥70% conclui o card e ≥85% libera o próximo intervalo.
 */
import { midiToNote, noteToMidi, type NoteName } from './notes'

export type EarDirection = 'asc' | 'desc' | 'harmonic'

export interface IntervalInfo { id: string; semitones: number; label: string; short: string }

export const INTERVALS: readonly IntervalInfo[] = [
  { id: '2m', semitones: 1, label: 'Segunda menor', short: '2ª m' },
  { id: '2M', semitones: 2, label: 'Segunda maior', short: '2ª M' },
  { id: '3m', semitones: 3, label: 'Terça menor', short: '3ª m' },
  { id: '3M', semitones: 4, label: 'Terça maior', short: '3ª M' },
  { id: '4J', semitones: 5, label: 'Quarta justa', short: '4ª J' },
  { id: '4A', semitones: 6, label: 'Trítono (4ª aum. / 5ª dim.)', short: 'Trítono' },
  { id: '5J', semitones: 7, label: 'Quinta justa', short: '5ª J' },
  { id: '6m', semitones: 8, label: 'Sexta menor', short: '6ª m' },
  { id: '6M', semitones: 9, label: 'Sexta maior', short: '6ª M' },
  { id: '7m', semitones: 10, label: 'Sétima menor', short: '7ª m' },
  { id: '7M', semitones: 11, label: 'Sétima maior', short: '7ª M' },
  { id: '8J', semitones: 12, label: 'Oitava justa', short: '8ª J' },
] as const

export const STARTER_SET: readonly string[] = ['2M', '3M', '5J', '8J']

/**
 * Ordem pedagógica de desbloqueio depois do conjunto inicial: dos intervalos mais
 * fáceis de distinguir para os mais próximos entre si (começa pela 4ª justa).
 */
export const UNLOCK_ORDER: readonly string[] = ['4J', '6M', '3m', '6m', '2m', '7m', '7M', '4A']

export const ROUND_SIZE = 10
export const PASS_PERCENT = 70
export const UNLOCK_PERCENT = 85
export const MAX_OPTIONS = 6

export interface EarProgress {
  unlocked: string[]
  directions: EarDirection[]
  /** Por intervalo: h = acertos, m = erros (chaves curtas: vai para a nuvem). */
  stats: Record<string, { h: number; m: number }>
}

export const DEFAULT_EAR_PROGRESS: EarProgress = { unlocked: [...STARTER_SET], directions: ['asc'], stats: {} }

export interface IntervalQuestion {
  root: NoteName
  target: NoteName
  intervalId: string
  direction: EarDirection
  options: string[]
}

export function intervalById(id: string): IntervalInfo | undefined {
  return INTERVALS.find(i => i.id === id)
}

const pick = <T>(arr: readonly T[], rng: () => number): T => arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))]!

/**
 * Sorteia uma pergunta. `forceDirection` fixa a direção (card configurado);
 * sem ela sorteia entre as direções liberadas no progresso.
 */
export function makeQuestion(
  p: EarProgress,
  rng: () => number = Math.random,
  rootRange: [NoteName, NoteName] = ['C3', 'C4'],
  forceDirection?: EarDirection,
): IntervalQuestion {
  const unlocked = INTERVALS.filter(i => p.unlocked.includes(i.id))
  const pool = unlocked.length ? unlocked : INTERVALS.filter(i => STARTER_SET.includes(i.id))
  const interval = pick(pool, rng)
  const direction = forceDirection ?? pick(p.directions.length ? p.directions : (['asc'] as EarDirection[]), rng)
  const lo = noteToMidi(rootRange[0])
  const hi = Math.max(lo, noteToMidi(rootRange[1]))
  const rootMidi = lo + Math.floor(rng() * (hi - lo + 1)) % (hi - lo + 1)
  const targetMidi = direction === 'desc' ? rootMidi - interval.semitones : rootMidi + interval.semitones

  // Opções: o correto + distratores desbloqueados (preferindo os vizinhos), em ordem crescente
  const others = pool
    .filter(i => i.id !== interval.id)
    .sort((a, b) => Math.abs(a.semitones - interval.semitones) - Math.abs(b.semitones - interval.semitones))
    .slice(0, MAX_OPTIONS - 1)
  const options = [interval, ...others].sort((a, b) => a.semitones - b.semitones).map(i => i.id)

  return { root: midiToNote(rootMidi), target: midiToNote(targetMidi), intervalId: interval.id, direction, options }
}

export function scoreRound(answers: boolean[]): { correct: number; percent: number; passed: boolean } {
  const correct = answers.filter(Boolean).length
  const percent = Math.round((correct / ROUND_SIZE) * 100)
  return { correct, percent, passed: percent >= PASS_PERCENT }
}

/** Soma as estatísticas e, com ≥85%, libera o próximo intervalo; depois de todos, 'desc' e então 'harmonic'. */
export function nextProgress(p: EarProgress, roundResults: { intervalId: string; hit: boolean }[]): EarProgress {
  const stats = { ...p.stats }
  for (const r of roundResults) {
    const v = stats[r.intervalId] ?? { h: 0, m: 0 }
    stats[r.intervalId] = r.hit ? { ...v, h: v.h + 1 } : { ...v, m: v.m + 1 }
  }
  const next: EarProgress = { unlocked: [...p.unlocked], directions: [...p.directions], stats }
  const { percent } = scoreRound(roundResults.map(r => r.hit))
  if (percent < UNLOCK_PERCENT) return next
  const locked = [...UNLOCK_ORDER, ...INTERVALS.map(i => i.id)].find(id => !next.unlocked.includes(id))
  if (locked) next.unlocked.push(locked)
  else if (!next.directions.includes('desc')) next.directions.push('desc')
  else if (!next.directions.includes('harmonic')) next.directions.push('harmonic')
  return next
}

/** Mescla nuvem × aparelho: união dos desbloqueios/direções e maior valor por estatística. */
export function mergeEarProgress(a: EarProgress, b: EarProgress): EarProgress {
  const stats: EarProgress['stats'] = { ...a.stats }
  for (const [id, v] of Object.entries(b.stats ?? {})) {
    const c = stats[id]
    stats[id] = c ? { h: Math.max(c.h, v.h), m: Math.max(c.m, v.m) } : v
  }
  const order: EarDirection[] = ['asc', 'desc', 'harmonic']
  const dirs = new Set([...(a.directions ?? []), ...(b.directions ?? [])])
  return {
    unlocked: [...new Set([...(a.unlocked ?? []), ...(b.unlocked ?? [])])],
    directions: order.filter(d => dirs.has(d)),
    stats,
  }
}
