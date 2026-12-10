import { VOICE_PARTS, type VoicePart } from './notes'
import type { Instrument } from '@/types'
import type { InstrumentKind } from '@/composables/useSoundInstrument'

export type NotePickerMode = 'grade' | 'teclado'
/** Tela cheia: afinador livre ou o mesmo exercício guiado do card (vocalizes). */
export type TunerMode = 'livre' | 'vocalizes'

export type TunerTuning = 'voz' | 'violao' | 'cromatico'

export interface TunerPrefs {
  voice: VoicePart
  instrument: InstrumentKind
  picker: NotePickerMode
  mode: TunerMode
  /** Escolha manual por instrumento da trilha (nunca vaza entre instrumentos). */
  tuningByInstrument: Partial<Record<Instrument, TunerTuning>>
}

export const DEFAULT_TUNER_PREFS: TunerPrefs = { voice: 'baritono', instrument: 'synth', picker: 'grade', mode: 'livre', tuningByInstrument: {} }

const KEY = 'trilha-canto:tuner-prefs'

const TUNINGS: TunerTuning[] = ['voz', 'violao', 'cromatico']

/** Padrão por instrumento: voz só no Canto; nos demais, cromático. */
export function defaultTuning(inst: Instrument | undefined): TunerTuning {
  return inst === 'canto' ? 'voz' : 'cromatico'
}

function sanitizeTunings(raw: unknown): Partial<Record<Instrument, TunerTuning>> {
  const out: Partial<Record<Instrument, TunerTuning>> = {}
  if (raw && typeof raw === 'object') {
    for (const inst of ['canto', 'violao', 'teoria', 'piano'] as const) {
      const t = (raw as Record<string, unknown>)[inst] as TunerTuning
      if (TUNINGS.includes(t) && (t !== 'voz' || inst === 'canto')) out[inst] = t
    }
  }
  return out
}

/** Afinação efetiva para o instrumento: escolha salva dele ou o padrão ('voz' nunca fora do Canto). */
export function tuningFor(prefs: TunerPrefs, inst: Instrument | undefined): TunerTuning {
  const t = inst ? prefs.tuningByInstrument[inst] : undefined
  return t && (t !== 'voz' || inst === 'canto') ? t : defaultTuning(inst)
}

/** Grava a escolha manual só do instrumento informado. */
export function saveTuningChoice(inst: Instrument, t: TunerTuning, storage: Storage = localStorage): void {
  const cur = loadTunerPrefs(storage)
  saveTunerPrefs({ ...cur, tuningByInstrument: { ...cur.tuningByInstrument, [inst]: t } }, storage)
}

/** Lê as preferências do afinador em tela cheia; cada campo inválido volta ao padrão. */
export function loadTunerPrefs(storage: Storage = localStorage): TunerPrefs {
  try {
    const raw = JSON.parse(storage.getItem(KEY) ?? '{}') as Partial<TunerPrefs>
    return {
      voice: VOICE_PARTS.some(v => v.id === raw.voice) ? raw.voice! : DEFAULT_TUNER_PREFS.voice,
      instrument: raw.instrument === 'piano' || raw.instrument === 'synth' ? raw.instrument : DEFAULT_TUNER_PREFS.instrument,
      picker: raw.picker === 'teclado' || raw.picker === 'grade' ? raw.picker : DEFAULT_TUNER_PREFS.picker,
      mode: raw.mode === 'vocalizes' || raw.mode === 'livre' ? raw.mode : DEFAULT_TUNER_PREFS.mode,
      tuningByInstrument: sanitizeTunings(raw.tuningByInstrument),
    }
  } catch {
    return { ...DEFAULT_TUNER_PREFS, tuningByInstrument: {} }
  }
}

export function saveTunerPrefs(prefs: TunerPrefs, storage: Storage = localStorage): void {
  try { storage.setItem(KEY, JSON.stringify(prefs)) } catch { /* armazenamento indisponível */ }
}
