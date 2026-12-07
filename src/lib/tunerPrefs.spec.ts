import { describe, it, expect } from 'vitest'
import { DEFAULT_TUNER_PREFS, loadTunerPrefs, saveTunerPrefs } from './tunerPrefs'

function memStorage(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init))
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as unknown as Storage
}
const KEY = 'trilha-canto:tuner-prefs'

describe('tunerPrefs', () => {
  it('salva e carrega', () => {
    const s = memStorage()
    saveTunerPrefs({ voice: 'soprano', instrument: 'piano', picker: 'teclado', mode: 'vocalizes', tuning: 'voz' }, s)
    expect(loadTunerPrefs(s)).toEqual({ voice: 'soprano', instrument: 'piano', picker: 'teclado', mode: 'vocalizes', tuning: 'voz' })
  })
  it('JSON inválido cai nos padrões', () => {
    expect(loadTunerPrefs(memStorage({ [KEY]: '{oops' }))).toEqual(DEFAULT_TUNER_PREFS)
  })
  it('campo inválido volta só ele ao padrão', () => {
    const s = memStorage({ [KEY]: JSON.stringify({ voice: 'xyz', instrument: 'piano', picker: 'teclado', mode: 'abc' }) })
    expect(loadTunerPrefs(s)).toEqual({ voice: 'baritono', instrument: 'piano', picker: 'teclado', mode: 'livre', tuning: 'voz' })
  })
  it('JSON antigo sem tuning vira voz (ou o padrão do instrumento)', () => {
    const s = memStorage({ [KEY]: JSON.stringify({ voice: 'tenor' }) })
    expect(loadTunerPrefs(s).tuning).toBe('voz')
    expect(loadTunerPrefs(s, 'cromatico').tuning).toBe('cromatico')
  })
  it('storage que lança não quebra', () => {
    const bad = { getItem() { throw new Error('x') }, setItem() { throw new Error('x') } } as unknown as Storage
    expect(loadTunerPrefs(bad)).toEqual(DEFAULT_TUNER_PREFS)
    expect(() => saveTunerPrefs(DEFAULT_TUNER_PREFS, bad)).not.toThrow()
  })
})
