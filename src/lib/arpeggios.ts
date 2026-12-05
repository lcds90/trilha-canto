import { BARITONE_NOTES } from '@/composables/useAudioSynthesizer'
import type { BaritoneNoteInfo, BaritoneNoteName } from '@/types'

/** Padrão de vocalize: intervalos em semitons a partir da tônica. */
export interface ArpeggioPattern {
  id: string
  label: string
  intervals: number[]
}

export const ARPEGGIO_PATTERNS: ArpeggioPattern[] = [
  { id: 'major', label: 'Maior · 1-3-5-3-1', intervals: [0, 4, 7, 4, 0] },
  { id: 'minor', label: 'Menor · 1-♭3-5-♭3-1', intervals: [0, 3, 7, 3, 0] },
  { id: 'octave', label: 'Oitava · 1-3-5-8-5-3-1', intervals: [0, 4, 7, 12, 7, 4, 0] },
  { id: 'minor-octave', label: 'Oitava menor · 1-♭3-5-8-5-♭3-1', intervals: [0, 3, 7, 12, 7, 3, 0] },
  { id: 'dominant7', label: 'Sétima · 1-3-5-♭7-5-3-1', intervals: [0, 4, 7, 10, 7, 4, 0] },
  { id: 'scale5', label: 'Escala de 5 · 1-2-3-4-5-4-3-2-1', intervals: [0, 2, 4, 5, 7, 5, 4, 2, 0] },
  { id: 'minor-scale5', label: 'Escala menor de 5 · 1-2-♭3-4-5-4-♭3-2-1', intervals: [0, 2, 3, 5, 7, 5, 3, 2, 0] },
  { id: 'scale-octave', label: 'Escala completa · 1 a 8 e volta', intervals: [0, 2, 4, 5, 7, 9, 11, 12, 11, 9, 7, 5, 4, 2, 0] },
  { id: 'thirds', label: 'Terças · 1-3-2-4-3-5-4-2-1', intervals: [0, 4, 2, 5, 4, 7, 5, 2, 0] },
  { id: 'fifth', label: 'Quinta · 1-5-1', intervals: [0, 7, 0] },
  { id: 'octave-leap', label: 'Salto de oitava · 1-8-1', intervals: [0, 12, 0] },
  { id: 'chromatic', label: 'Cromático · 1 a 3 em meios tons', intervals: [0, 1, 2, 3, 4, 3, 2, 1, 0] },
]

export const CUSTOM_PATTERN_ID = 'custom'
export const CUSTOM_MAX_NOTES = 8

/**
 * Monta a sequência a partir da tônica. Se o intervalo mais alto passar do topo da
 * tessitura, a tônica desce o necessário (nunca abaixo da primeira nota).
 */
export function buildArpeggio(
  tonic: BaritoneNoteName,
  intervals: number[],
  notes: readonly BaritoneNoteInfo[] = BARITONE_NOTES,
): BaritoneNoteName[] {
  const top = Math.max(...intervals)
  const idx = Math.max(0, notes.findIndex(n => n.note === tonic))
  const root = Math.max(0, Math.min(idx, notes.length - 1 - top))
  return intervals.map(i => notes[Math.min(root + i, notes.length - 1)]!.note)
}
