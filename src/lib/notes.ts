/**
 * Tabela cromática e faixas por naipe para os modos em tela cheia.
 * Notação científica com sustenido (C4 = MIDI 60, A4 = 440 Hz).
 */
export type NoteName = string

export type VoicePart = 'baixo' | 'baritono' | 'tenor' | 'contralto' | 'mezzo' | 'soprano'

export const VOICE_PARTS: readonly { id: VoicePart; label: string; low: NoteName; high: NoteName }[] = [
  { id: 'baixo', label: 'Baixo', low: 'E2', high: 'E4' },
  { id: 'baritono', label: 'Barítono', low: 'G2', high: 'E4' },
  { id: 'tenor', label: 'Tenor', low: 'C3', high: 'C5' },
  { id: 'contralto', label: 'Contralto', low: 'F3', high: 'F5' },
  { id: 'mezzo', label: 'Mezzo', low: 'A3', high: 'A5' },
  { id: 'soprano', label: 'Soprano', low: 'C4', high: 'C6' },
]

const PITCH_CLASSES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const

export function noteToMidi(note: NoteName): number {
  const m = /^([A-G]#?)(-?\d)$/.exec(note)
  if (!m) throw new Error(`Nota inválida: ${note}`)
  const pc = PITCH_CLASSES.indexOf(m[1] as (typeof PITCH_CLASSES)[number])
  return (Number(m[2]) + 1) * 12 + pc
}

export function midiToNote(midi: number): NoteName {
  return `${PITCH_CLASSES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`
}

export function noteFrequency(note: NoteName): number {
  return Number((440 * 2 ** ((noteToMidi(note) - 69) / 12)).toFixed(2))
}

export function isBlackKey(note: NoteName): boolean {
  return note.includes('#')
}

/** Faixa cromática do naipe, com `margin` semitons extras em cada ponta. */
export function voiceRange(part: VoicePart, margin = 0): NoteName[] {
  const v = VOICE_PARTS.find(p => p.id === part) ?? VOICE_PARTS[1]!
  const out: NoteName[] = []
  for (let m = noteToMidi(v.low) - margin; m <= noteToMidi(v.high) + margin; m++) out.push(midiToNote(m))
  return out
}
