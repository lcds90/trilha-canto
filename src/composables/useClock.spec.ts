// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { CLOCK_MS, useClock } from './useClock'

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 11, 10, 0)) })
afterEach(() => vi.useRealTimers())

describe('useClock', () => {
  it('dois consumidores dividem um único intervalo e o último a sair o limpa', () => {
    const a = effectScope(); const b = effectScope()
    let now!: ReturnType<typeof useClock>
    a.run(() => { now = useClock() })
    b.run(() => { useClock() })
    expect(vi.getTimerCount()).toBe(1)
    const first = now.value.getTime()
    vi.advanceTimersByTime(CLOCK_MS)
    expect(now.value.getTime()).toBe(first + CLOCK_MS)
    a.stop()
    expect(vi.getTimerCount()).toBe(1)
    b.stop()
    expect(vi.getTimerCount()).toBe(0)
  })
})
