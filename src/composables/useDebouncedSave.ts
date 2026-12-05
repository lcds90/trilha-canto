/**
 * Salvamento com debounce: acumula alterações e grava uma vez só quando o
 * usuário para de digitar (`delay` ms). `flush()` grava na hora o que estiver
 * pendente (blur, troca de card, unmount); `cancel()` descarta.
 */
export function useDebouncedSave<T>(save: (value: T) => void, delay = 1200) {
  let timer: ReturnType<typeof setTimeout> | null = null
  let pending: { value: T } | null = null

  function flush(): void {
    if (timer) clearTimeout(timer)
    timer = null
    if (!pending) return
    const { value } = pending
    pending = null
    save(value)
  }

  function schedule(value: T): void {
    pending = { value }
    if (timer) clearTimeout(timer)
    timer = setTimeout(flush, delay)
  }

  function cancel(): void {
    if (timer) clearTimeout(timer)
    timer = null
    pending = null
  }

  return { schedule, flush, cancel, hasPending: () => pending !== null }
}
