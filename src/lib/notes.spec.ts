import { describe, it, expect } from 'vitest'
import { VOICE_PARTS, isBlackKey, midiToNote, noteFrequency, noteToMidi, voiceRange } from './notes'

describe('notes', () => {
  it('converte nota ↔ MIDI', () => {
    expect(noteToMidi('C4')).toBe(60)
    expect(noteToMidi('G2')).toBe(43)
    expect(midiToNote(61)).toBe('C#4')
    expect(midiToNote(noteToMidi('A#2'))).toBe('A#2')
  })
  it('calcula frequência (A4 = 440)', () => {
    expect(noteFrequency('A4')).toBe(440)
    expect(noteFrequency('C3')).toBe(130.81)
  })
  it('identifica teclas pretas', () => {
    expect(isBlackKey('F#3')).toBe(true)
    expect(isBlackKey('E3')).toBe(false)
  })
  it('gera a faixa por naipe', () => {
    const bar = voiceRange('baritono')
    expect(bar[0]).toBe('G2')
    expect(bar.at(-1)).toBe('E4')
    expect(bar).toHaveLength(22)
    expect(voiceRange('soprano')[0]).toBe('C4')
    expect(voiceRange('soprano').at(-1)).toBe('C6')
    expect(voiceRange('tenor', 2)[0]).toBe('A#2')
    expect(VOICE_PARTS.map(v => v.id)).toEqual(['baixo', 'baritono', 'tenor', 'contralto', 'mezzo', 'soprano'])
  })
})
