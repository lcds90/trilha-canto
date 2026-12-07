import { describe, it, expect, vi, beforeEach } from 'vitest'

const h = vi.hoisted(() => {
  const mk = () => ({
    triggerAttack: vi.fn(), triggerRelease: vi.fn(), triggerAttackRelease: vi.fn(),
    releaseAll: vi.fn(), dispose: vi.fn(), toDestination() { return this }, volume: { value: 0 },
  })
  return { synth: mk(), sampler: mk(), loaded: vi.fn(() => Promise.resolve()), start: vi.fn(() => Promise.resolve()), state: { v: 'running' }, mk }
})

vi.mock('tone', () => ({
  start: h.start,
  getContext: () => ({ state: h.state.v }),
  loaded: h.loaded,
  Synth: class {},
  PolySynth: class { constructor() { return h.synth } },
  Sampler: class { constructor() { return h.sampler } },
}))

import { useSoundInstrument } from './useSoundInstrument'

describe('useSoundInstrument', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('playNote após dispose não cria sintetizador', async () => {
    const inst = useSoundInstrument()
    inst.dispose()
    await inst.playNote('C4')
    await inst.noteOn('C4')
    expect(h.synth.triggerAttackRelease).not.toHaveBeenCalled()
    expect(h.synth.triggerAttack).not.toHaveBeenCalled()
  })

  it('sustenta várias notas e solta individualmente', async () => {
    const inst = useSoundInstrument()
    await inst.noteOn('C4')
    await inst.noteOn('E4')
    expect(inst.held.value).toEqual(new Set(['C4', 'E4']))
    inst.noteOff('C4')
    expect(h.synth.triggerRelease).toHaveBeenCalledWith('C4')
    expect(inst.held.value).toEqual(new Set(['E4']))
  })

  it('releaseAll silencia tudo', async () => {
    const inst = useSoundInstrument()
    await inst.noteOn('C4')
    inst.releaseAll()
    expect(inst.held.value.size).toBe(0)
    expect(h.synth.releaseAll).toHaveBeenCalled()
  })

  it('piano indisponível mantém o sintetizador', async () => {
    h.loaded.mockRejectedValueOnce(new Error('offline'))
    const inst = useSoundInstrument()
    await expect(inst.setKind('piano')).rejects.toThrow()
    expect(inst.kind.value).toBe('synth')
  })

  it('troca para piano quando carrega', async () => {
    const inst = useSoundInstrument()
    await inst.setKind('piano')
    expect(inst.kind.value).toBe('piano')
    await inst.noteOn('A3')
    expect(h.sampler.triggerAttack).toHaveBeenCalledWith('A3')
  })
  it('soltar antes do áudio iniciar não deixa a nota presa', async () => {
    const inst = useSoundInstrument()
    let resolveStart!: () => void
    h.state.v = 'suspended'
    h.start.mockReturnValueOnce(new Promise<void>(r => { resolveStart = r }))
    // simula o primeiro toque: noteOn ainda aguardando, noteOff chega antes
    const pending = inst.noteOn('C4')
    inst.noteOff('C4')
    resolveStart()
    await pending
    h.state.v = 'running'
    expect(h.synth.triggerAttack).not.toHaveBeenCalled()
    expect(inst.held.value.size).toBe(0)
  })

  it('nota tocada no synth enquanto o piano carrega é solta no synth', async () => {
    const inst = useSoundInstrument()
    let resolveLoad!: () => void
    h.loaded.mockReturnValueOnce(new Promise<void>(r => { resolveLoad = r }))
    const switching = inst.setKind('piano')
    await inst.noteOn('G3')
    resolveLoad()
    await switching
    inst.noteOff('G3')
    expect(h.synth.triggerRelease).toHaveBeenCalledWith('G3')
  })
})
