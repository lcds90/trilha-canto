import { effectScope } from 'vue'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { useMidiInput } from './useMidiInput'

describe('useMidiInput', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  it('não vincula listeners se desconectar durante o prompt de permissão', async () => {
    const input = { name: 'kb', onmidimessage: null as unknown }
    const access = { inputs: new Map([['a', input]]), onstatechange: null as unknown }
    let resolve!: (a: unknown) => void
    vi.stubGlobal('navigator', {
      requestMIDIAccess: () => new Promise(r => { resolve = r }),
    })
    const midi = effectScope().run(() => useMidiInput({ onNoteOn() {}, onNoteOff() {} }))!
    expect(midi.supported).toBe(true)
    const p = midi.connect()
    midi.disconnect()
    resolve(access)
    await p
    expect(input.onmidimessage).toBeNull()
    expect(access.onstatechange).toBeNull()
    expect(midi.status.value).toBe('idle')
  })
})
