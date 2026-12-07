import { describe, it, expect } from 'vitest'
import { pickerKeyAction } from './instrumentPicker'

describe('pickerKeyAction', () => {
  it('setas circulam', () => {
    expect(pickerKeyAction('ArrowDown', 0, 3)).toEqual({ type: 'move', index: 1 })
    expect(pickerKeyAction('ArrowDown', 2, 3)).toEqual({ type: 'move', index: 0 })
    expect(pickerKeyAction('ArrowUp', 0, 3)).toEqual({ type: 'move', index: 2 })
  })
  it('Enter escolhe, Esc fecha, outras teclas ignoram', () => {
    expect(pickerKeyAction('Enter', 1, 3)).toEqual({ type: 'choose', index: 1 })
    expect(pickerKeyAction('Escape', 1, 3)).toEqual({ type: 'close' })
    expect(pickerKeyAction('a', 1, 3)).toBeNull()
  })
  it('setas laterais entram e saem da ação Trocar trilha', () => {
    expect(pickerKeyAction('ArrowRight', 1, 3)).toEqual({ type: 'side', on: true })
    expect(pickerKeyAction('ArrowLeft', 1, 3)).toEqual({ type: 'side', on: false })
  })
})
