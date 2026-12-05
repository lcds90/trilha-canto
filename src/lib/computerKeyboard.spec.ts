import { describe, it, expect } from 'vitest'
import { keyToNote, KEY_ROW, clampBaseOctave } from './computerKeyboard'

describe('computerKeyboard', () => {
  it('mapeia a fileira do meio como teclas brancas e a de cima como pretas', () => {
    expect(keyToNote('a', 3)).toBe('C3')
    expect(keyToNote('w', 3)).toBe('C#3')
    expect(keyToNote('j', 3)).toBe('B3')
    expect(keyToNote('k', 3)).toBe('C4')
    expect(keyToNote(';', 3)).toBe('E4')
  })
  it('ignora maiúsculas e teclas fora do mapa', () => {
    expect(keyToNote('A', 4)).toBe('C4')
    expect(keyToNote('q', 3)).toBeNull()
    expect(keyToNote('Enter', 3)).toBeNull()
  })
  it('expõe as teclas em ordem cromática', () => {
    expect(KEY_ROW.slice(0, 5)).toEqual(['a', 'w', 's', 'e', 'd'])
  })
  it('limita a oitava base entre 1 e 6', () => {
    expect(clampBaseOctave(0)).toBe(1)
    expect(clampBaseOctave(9)).toBe(6)
    expect(clampBaseOctave(4)).toBe(4)
  })
})
