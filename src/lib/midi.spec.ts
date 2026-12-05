import { describe, it, expect } from 'vitest'
import { isMidiSupported, parseMidiMessage } from './midi'

describe('parseMidiMessage', () => {
  it('note-on em qualquer canal', () => {
    expect(parseMidiMessage(new Uint8Array([0x90, 60, 100]))).toEqual({ type: 'on', note: 'C4', velocity: 100 })
    expect(parseMidiMessage(new Uint8Array([0x93, 43, 80]))?.note).toBe('G2')
  })
  it('note-on com velocity 0 e note-off soltam a nota', () => {
    expect(parseMidiMessage(new Uint8Array([0x90, 60, 0]))).toEqual({ type: 'off', note: 'C4', velocity: 0 })
    expect(parseMidiMessage(new Uint8Array([0x80, 60, 64]))?.type).toBe('off')
  })
  it('ignora CC e mensagens de sistema', () => {
    expect(parseMidiMessage(new Uint8Array([0xb0, 64, 127]))).toBeNull()
    expect(parseMidiMessage(new Uint8Array([0xf8]))).toBeNull()
  })
  it('detecta ausência de Web MIDI', () => {
    expect(isMidiSupported({} as Navigator)).toBe(false)
  })
})
