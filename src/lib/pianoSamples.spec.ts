import { describe, it, expect } from 'vitest'
import { PIANO_SAMPLE_NOTES, pianoSampleUrls } from './pianoSamples'

describe('pianoSamples', () => {
  it('cobre de A1 a C7 a cada terça menor', () => {
    expect(PIANO_SAMPLE_NOTES[0]).toBe('A1')
    expect(PIANO_SAMPLE_NOTES.at(-1)).toBe('C7')
    expect(PIANO_SAMPLE_NOTES).toHaveLength(22)
  })
  it('usa a convenção de nomes do Salamander', () => {
    expect(pianoSampleUrls()['D#3']).toBe('Ds3.mp3')
    expect(pianoSampleUrls()['F#4']).toBe('Fs4.mp3')
    expect(pianoSampleUrls()['C4']).toBe('C4.mp3')
  })
})
