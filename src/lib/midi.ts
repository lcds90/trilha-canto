import { midiToNote, type NoteName } from './notes'

export type MidiEvent = { type: 'on' | 'off'; note: NoteName; velocity: number }

/** Converte uma mensagem MIDI crua em evento de nota (qualquer canal); ignora o resto. */
export function parseMidiMessage(data: Uint8Array): MidiEvent | null {
  if (data.length < 3) return null
  const status = data[0]! & 0xf0
  const note = midiToNote(data[1]!)
  const velocity = data[2]!
  if (status === 0x90) return { type: velocity > 0 ? 'on' : 'off', note, velocity }
  if (status === 0x80) return { type: 'off', note, velocity }
  return null
}

export function isMidiSupported(nav: Navigator | undefined = typeof navigator === 'undefined' ? undefined : navigator): boolean {
  return !!nav && typeof (nav as Navigator & { requestMIDIAccess?: unknown }).requestMIDIAccess === 'function'
}
