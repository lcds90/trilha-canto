import { ref } from 'vue'

/**
 * Quando o modo Teclado do afinador usa o teclado do computador para tocar notas,
 * os atalhos globais ficam desativados e o botão de atalhos do cabeçalho mostra isso.
 */
const captured = ref(false)

export function useKeyboardCapture() {
  return { captured }
}
