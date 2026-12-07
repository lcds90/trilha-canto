// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi, afterEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAIUsageStore, NEAR_LIMIT_PERCENT } from '@/stores/aiUsage'

describe('aiUsage — limite perto do fim', () => {
  beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })
  afterEach(() => vi.useRealTimers())

  it('NEAR_LIMIT_PERCENT = 90', () => expect(NEAR_LIMIT_PERCENT).toBe(90))

  it('livre no início', () => {
    const s = useAIUsageStore()
    expect(s.isNearLimit).toBe(false)
    expect(s.blockReason).toBeNull()
  })

  it('1350/1500 → bloqueio diário', () => {
    const s = useAIUsageStore()
    s.requestCount = 1350
    expect(s.isNearLimit).toBe(true)
    expect(s.blockReason).toBe('daily')
    expect(s.resetsInMs).toBeGreaterThan(0)
    expect(s.resetsInMs).toBeLessThanOrEqual(24 * 3600_000)
  })

  it('1349/1500 → ainda livre', () => {
    const s = useAIUsageStore()
    s.requestCount = 1349
    expect(s.isNearLimit).toBe(false)
  })

  it('10 chamadas no minuto → bloqueio por minuto, volta quando a mais antiga sai', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 7, 12, 0, 0))
    const s = useAIUsageStore()
    for (let i = 0; i < 10; i++) { s.recordCall(); vi.advanceTimersByTime(1000) }
    expect(s.blockReason).toBe('minute')
    expect(s.isNearLimit).toBe(true)
    expect(s.resetsInMs).toBe(50_000)
  })
})
