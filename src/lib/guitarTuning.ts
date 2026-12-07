import { midiToNote, noteToMidi } from './notes'

/** Cordas soltas do violão, da mais grave à mais aguda. */
export const GUITAR_STRINGS = ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'] as const

const freqOf = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)
const centsBetween = (hz: number, ref: number) => Math.round(1200 * Math.log2(hz / ref))

/** Corda solta mais próxima (em cents) e o desvio da frequência em relação a ela. */
export function nearestString(freq: number): { note: string; cents: number } {
  let best = { note: GUITAR_STRINGS[0] as string, cents: Infinity }
  for (const n of GUITAR_STRINGS) {
    const c = centsBetween(freq, freqOf(noteToMidi(n)))
    if (Math.abs(c) < Math.abs(best.cents)) best = { note: n, cents: c }
  }
  return best
}

/** Nota cromática mais próxima e o desvio em cents. */
export function nearestChromatic(freq: number): { note: string; cents: number } {
  const midi = Math.round(69 + 12 * Math.log2(freq / 440))
  return { note: midiToNote(midi), cents: centsBetween(freq, freqOf(midi)) }
}
