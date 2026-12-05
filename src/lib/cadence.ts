/**
 * Cadência — metrônomo de prática por card.
 * Funções puras: limites, conversão do antigo timer de respiração e migração idempotente.
 */
import type { BreathTimerConfig, CadenceConfig, Exercise } from '@/types'

export const CADENCE_TOOLTIP =
  'Cadência — Metrônomo de prática. Na música, cadência é o ritmo regular que conduz a execução. ' +
  'Aqui ela define o andamento (BPM), o compasso, a duração e as repetições deste exercício.'

const clamp = (v: number, min: number, max: number, def: number) =>
  Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : def

export function clampCadence(c: Partial<CadenceConfig>): CadenceConfig {
  const out: CadenceConfig = {
    bpm: clamp(Number(c.bpm), 30, 260, 60),
    beatsPerMeasure: clamp(Number(c.beatsPerMeasure), 1, 12, 4),
    seconds: clamp(Number(c.seconds), 2, 600, 60),
    repetitions: clamp(Number(c.repetitions), 1, 50, 1),
  }
  if (c.visualOnly) out.visualOnly = true
  return out
}

const INSTRUCTION: Record<BreathTimerConfig['phase'], string> = {
  inhale: '🌬️ Inspiração',
  hold: '🛡️ Isometria',
  staccato: '⚡ Staccato',
  exhale: '🌊 Expiração contínua',
}

export function breathToCadence(b: BreathTimerConfig): { cadence: CadenceConfig; instruction: string } {
  const staccato = b.phase === 'staccato'
  return {
    cadence: clampCadence({
      bpm: staccato ? (b.bpm ?? 90) : 60,
      beatsPerMeasure: 4,
      seconds: b.seconds,
      repetitions: b.cycles,
      visualOnly: staccato,
    }),
    instruction: staccato
      ? `${INSTRUCTION.staccato} ('${(b.consonant ?? 's').toUpperCase()}')`
      : INSTRUCTION[b.phase],
  }
}

/** Converte `breath` legado em `cadence` + `instruction` (Cadência existente vence). Muta e retorna. */
export function migrateExerciseCadence(ex: Exercise): Exercise {
  if (ex.breath && !ex.cadence) {
    const { cadence, instruction } = breathToCadence(ex.breath)
    ex.cadence = cadence
    if (!ex.instruction) ex.instruction = instruction
  }
  delete ex.breath
  return ex
}
