import type { MidiExerciseConfig } from '../types'
import { noteToMidi } from './notes'

export interface MidiProgress {
  step: number
  done: boolean
  last: 'hit' | 'miss' | null
}

export function startMidi(cfg: MidiExerciseConfig): MidiProgress {
  return { step: 0, done: cfg.mode !== 'free' && cfg.steps.length === 0, last: null }
}

export function expectedNotes(cfg: MidiExerciseConfig, p: MidiProgress): number[] {
  if (cfg.mode === 'free' || p.done) return []
  return (cfg.steps[p.step] ?? []).map((n) => noteToMidi(n))
}

export function pressMidi(
  cfg: MidiExerciseConfig,
  p: MidiProgress,
  held: ReadonlySet<number>,
  note: number,
): MidiProgress {
  if (cfg.mode === 'free' || p.done) return p
  const expected = expectedNotes(cfg, p)
  const hit =
    cfg.mode === 'sequence'
      ? expected.includes(note)
      : expected.every((n) => held.has(n))
  if (!hit) return { ...p, last: cfg.mode === 'chord' && expected.includes(note) ? null : 'miss' }
  const step = p.step + 1
  return { step, done: step >= cfg.steps.length, last: 'hit' }
}
