/** Navegação por teclado do seletor de instrumento (lógica pura, testável). */
export type PickerAction =
  | { type: 'move'; index: number }
  | { type: 'choose'; index: number }
  | { type: 'close' }
  /** → / ←: entra/sai da ação lateral ("Trocar trilha") da opção atual */
  | { type: 'side'; on: boolean }
  | null

export function pickerKeyAction(key: string, index: number, length: number): PickerAction {
  if (length <= 0) return key === 'Escape' ? { type: 'close' } : null
  switch (key) {
    case 'ArrowDown': return { type: 'move', index: (index + 1) % length }
    case 'ArrowUp': return { type: 'move', index: (index - 1 + length) % length }
    case 'Home': return { type: 'move', index: 0 }
    case 'End': return { type: 'move', index: length - 1 }
    case 'ArrowRight': return { type: 'side', on: true }
    case 'ArrowLeft': return { type: 'side', on: false }
    case 'Enter': return { type: 'choose', index }
    case 'Escape': return { type: 'close' }
    default: return null
  }
}
