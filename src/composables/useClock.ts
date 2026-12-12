import { onScopeDispose, readonly, ref, type Ref } from 'vue'

export const CLOCK_MS = 30_000

// Um único relógio para o app todo: o primeiro consumidor liga o intervalo, o último desliga
const now = ref(new Date())
let users = 0
let timer = 0

/** Data atual, atualizada a cada 30 s e compartilhada entre quem a usa. */
export function useClock(): Readonly<Ref<Date>> {
  if (users++ === 0) timer = window.setInterval(() => { now.value = new Date() }, CLOCK_MS)
  now.value = new Date()
  let released = false
  onScopeDispose(() => {
    if (released) return
    released = true
    if (--users === 0) window.clearInterval(timer)
  })
  return readonly(now)
}
