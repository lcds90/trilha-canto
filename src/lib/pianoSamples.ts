import type { NoteName } from './notes'

/** Samples do Salamander Grand Piano versionados em public/audio/piano (ver LICENSE.txt). */
export const PIANO_BASE_URL = '/audio/piano/'

/** Uma nota a cada terça menor (C, D#, F#, A) de A1 a C7; o Tone.Sampler preenche o resto. */
export const PIANO_SAMPLE_NOTES: NoteName[] = [
  'A1',
  ...[2, 3, 4, 5, 6].flatMap(o => [`C${o}`, `D#${o}`, `F#${o}`, `A${o}`]),
  'C7',
]

/** Mapa nota → arquivo, com sustenido escrito como "s" (convenção Salamander). */
export function pianoSampleUrls(): Record<NoteName, string> {
  return Object.fromEntries(PIANO_SAMPLE_NOTES.map(n => [n, `${n.replace('#', 's')}.mp3`]))
}
