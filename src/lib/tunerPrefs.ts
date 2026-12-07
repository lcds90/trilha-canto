import { VOICE_PARTS, type VoicePart } from './notes'
import type { InstrumentKind } from '@/composables/useSoundInstrument'

export type NotePickerMode = 'grade' | 'teclado'
/** Tela cheia: afinador livre ou o mesmo exercício guiado do card (vocalizes). */
export type TunerMode = 'livre' | 'vocalizes'

export interface TunerPrefs {
  voice: VoicePart
  instrument: InstrumentKind
  picker: NotePickerMode
  mode: TunerMode
}

export const DEFAULT_TUNER_PREFS: TunerPrefs = { voice: 'baritono', instrument: 'synth', picker: 'grade', mode: 'livre' }

const KEY = 'trilha-canto:tuner-prefs'

/** Lê as preferências do afinador em tela cheia; cada campo inválido volta ao padrão. */
export function loadTunerPrefs(storage: Storage = localStorage): TunerPrefs {
  try {
    const raw = JSON.parse(storage.getItem(KEY) ?? '{}') as Partial<TunerPrefs>
    return {
      voice: VOICE_PARTS.some(v => v.id === raw.voice) ? raw.voice! : DEFAULT_TUNER_PREFS.voice,
      instrument: raw.instrument === 'piano' || raw.instrument === 'synth' ? raw.instrument : DEFAULT_TUNER_PREFS.instrument,
      picker: raw.picker === 'teclado' || raw.picker === 'grade' ? raw.picker : DEFAULT_TUNER_PREFS.picker,
      mode: raw.mode === 'vocalizes' || raw.mode === 'livre' ? raw.mode : DEFAULT_TUNER_PREFS.mode,
    }
  } catch {
    return { ...DEFAULT_TUNER_PREFS }
  }
}

export function saveTunerPrefs(prefs: TunerPrefs, storage: Storage = localStorage): void {
  try { storage.setItem(KEY, JSON.stringify(prefs)) } catch { /* armazenamento indisponível */ }
}
