import { describe, it, expect } from 'vitest'
import { startMidi, pressMidi, expectedNotes } from './midiExercise'
import { noteToMidi } from './notes'
import type { MidiExerciseConfig } from '../types'

const m = noteToMidi
const set = (...n: string[]) => new Set(n.map(m))

describe('midiExercise', () => {
  it('converte C4 para 60', () => expect(m('C4')).toBe(60))

  describe('sequence', () => {
    const cfg: MidiExerciseConfig = { mode: 'sequence', steps: [['C4'], ['D4']] }
    it('acerto avança, erro mantém, última leva a done', () => {
      let p = startMidi(cfg)
      expect(expectedNotes(cfg, p)).toEqual([60])
      p = pressMidi(cfg, p, set('E4'), m('E4'))
      expect(p).toEqual({ step: 0, done: false, last: 'miss' })
      p = pressMidi(cfg, p, set('C4'), m('C4'))
      expect(p).toEqual({ step: 1, done: false, last: 'hit' })
      p = pressMidi(cfg, p, set('D4'), m('D4'))
      expect(p.done).toBe(true)
      expect(expectedNotes(cfg, p)).toEqual([])
      expect(pressMidi(cfg, p, set('C4'), m('C4'))).toEqual(p)
    })
  })

  describe('chord', () => {
    const cfg: MidiExerciseConfig = { mode: 'chord', steps: [['C4', 'E4', 'G4']] }
    it('não avança sem o acorde completo', () => {
      let p = startMidi(cfg)
      p = pressMidi(cfg, p, set('C4'), m('C4'))
      expect(p.last).toBeNull()
      p = pressMidi(cfg, p, set('C4', 'E4'), m('E4'))
      expect(p.step).toBe(0)
      expect(p.done).toBe(false)
      expect(p.last).toBeNull()
      p = pressMidi(cfg, p, set('C4', 'E4', 'A4'), m('A4'))
      expect(p).toEqual({ step: 0, done: false, last: 'miss' })
    })
    it('avança com C4 E4 G4', () => {
      const p = pressMidi(cfg, startMidi(cfg), set('C4', 'E4', 'G4'), m('G4'))
      expect(p).toEqual({ step: 1, done: true, last: 'hit' })
    })
    it('avança com nota extra', () => {
      const p = pressMidi(cfg, startMidi(cfg), set('C4', 'E4', 'G4', 'C5'), m('C5'))
      expect(p.done).toBe(true)
    })
  })

  describe('free', () => {
    const cfg: MidiExerciseConfig = { mode: 'free', steps: [] }
    it('nunca conclui', () => {
      const p = pressMidi(cfg, startMidi(cfg), set('C4'), m('C4'))
      expect(p).toEqual({ step: 0, done: false, last: null })
      expect(expectedNotes(cfg, p)).toEqual([])
    })
  })
})
