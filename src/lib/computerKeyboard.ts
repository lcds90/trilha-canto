import { midiToNote, noteToMidi, type NoteName } from './notes'

/**
 * Teclado do computador como piano (padrão de DAWs): fileira do meio = teclas brancas,
 * fileira de cima = pretas. "a" é o Dó da oitava base; Z/X descem e sobem a oitava.
 */
export const KEY_ROW = ['a', 'w', 's', 'e', 'd', 'f', 't', 'g', 'y', 'h', 'u', 'j', 'k', 'o', 'l', 'p', ';'] as const

export const OCTAVE_DOWN_KEY = 'z'
export const OCTAVE_UP_KEY = 'x'

export function keyToNote(key: string, baseOctave: number): NoteName | null {
  const i = KEY_ROW.indexOf(key.toLowerCase() as (typeof KEY_ROW)[number])
  if (i < 0) return null
  return midiToNote(noteToMidi(`C${baseOctave}`) + i)
}

/** Tecla do computador que toca a nota na oitava base, se houver. */
export function noteToKey(note: NoteName, baseOctave: number): string | null {
  const i = noteToMidi(note) - noteToMidi(`C${baseOctave}`)
  return KEY_ROW[i] ?? null
}

export function clampBaseOctave(o: number): number {
  return Math.min(6, Math.max(1, o))
}
