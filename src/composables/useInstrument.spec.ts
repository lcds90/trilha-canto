import { describe, it, expect, vi, beforeEach } from 'vitest'

const h = vi.hoisted(() => {
  const mk = () => ({
    triggerAttack: vi.fn(), triggerRelease: vi.fn(), triggerAttackRelease: vi.fn(),
    releaseAll: vi.fn(), dispose: vi.fn(), toDestination() { return this }, volume: { value: 0 },
  })
  return { synth: mk(), sampler: mk(), loaded: vi.fn(() => Promise.resolve()), mk }
})

vi.mock('tone', () => ({
  start: vi.fn(() => Promise.resolve()),
  getContext: () => ({ state: 'running' }),
  loaded: h.loaded,
  Synth: class {},
  PolySynth: class { constructor() { return h.synth } },
  Sampler: class { constructor() { return h.sampler } },
}))

import { useInstrument } from './useInstrument'

describe('useInstrument', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('sustenta várias notas e solta individualmente', async () => {
    const inst = useInstrument()
    await inst.noteOn('C4')
    await inst.noteOn('E4')
    expect(inst.held.value).toEqual(new Set(['C4', 'E4']))
    inst.noteOff('C4')
    expect(h.synth.triggerRelease).toHaveBeenCalledWith('C4')
    expect(inst.held.value).toEqual(new Set(['E4']))
  })

  it('releaseAll silencia tudo', async () => {
    const inst = useInstrument()
    await inst.noteOn('C4')
    inst.releaseAll()
    expect(inst.held.value.size).toBe(0)
    expect(h.synth.releaseAll).toHaveBeenCalled()
  })

  it('piano indisponível mantém o sintetizador', async () => {
    h.loaded.mockRejectedValueOnce(new Error('offline'))
    const inst = useInstrument()
    await expect(inst.setKind('piano')).rejects.toThrow()
    expect(inst.kind.value).toBe('synth')
  })

  it('troca para piano quando carrega', async () => {
    const inst = useInstrument()
    await inst.setKind('piano')
    expect(inst.kind.value).toBe('piano')
    await inst.noteOn('A3')
    expect(h.sampler.triggerAttack).toHaveBeenCalledWith('A3')
  })
})
