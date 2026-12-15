// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, type EffectScope } from 'vue'

const h = await vi.hoisted(async () => {
  const { reactive } = await import('vue')
  return {
    auth: reactive({ user: null as null | { uid: string }, ready: false }),
    cal: reactive({ tokenState: 'needsReconnect' as string, trailCalendarId: 'trail' as string | null }),
    ses: { backfillMissed: vi.fn(async (): Promise<number | null> => 0), flush: vi.fn(async () => {}), refreshDay: vi.fn(async (..._a: unknown[]) => {}), queueMissingLinks: vi.fn(async (): Promise<number | null> => 0) },
  }
})
vi.mock('@/stores/auth', () => ({ useAuthStore: () => h.auth }))
vi.mock('@/stores/calendar', () => ({ useCalendarStore: () => h.cal }))
vi.mock('@/stores/sessions', () => ({ useSessionsStore: () => h.ses }))

import { useSessionsOnOpen } from './useSessionsOnOpen'
import { getLocalDayISO } from '@/lib/date'

let scope: EffectScope
const start = () => { scope = effectScope(); scope.run(() => useSessionsOnOpen()) }
afterEach(() => scope?.stop())
const flush = async () => { for (let i = 0; i < 5; i++) { await nextTick(); await Promise.resolve() } }

beforeEach(() => {
  h.auth.user = null
  h.auth.ready = false
  h.cal.tokenState = 'needsReconnect'
  h.cal.trailCalendarId = 'trail'
  h.ses.backfillMissed.mockReset().mockResolvedValue(0)
  h.ses.flush.mockReset().mockResolvedValue(undefined)
  h.ses.refreshDay.mockClear()
  h.ses.queueMissingLinks.mockClear()
})

describe('useSessionsOnOpen', () => {
  it('envia a fila quando o login fica pronto e de novo ao conectar a agenda', async () => {
    start()
    h.auth.user = { uid: 'u1' }
    await flush()
    expect(h.ses.flush).not.toHaveBeenCalled()
    h.auth.ready = true
    await flush()
    expect(h.ses.flush).toHaveBeenCalledTimes(1)
    expect(h.ses.refreshDay).toHaveBeenCalledWith(getLocalDayISO()) // o tempo treinado de hoje
    h.cal.tokenState = 'connected'
    await flush()
    expect(h.ses.flush.mock.calls.length).toBeGreaterThanOrEqual(2)
  })

  it('com a agenda conectada coloca os links que faltam', async () => {
    h.auth.user = { uid: 'u1' }
    h.auth.ready = true
    h.cal.tokenState = 'connected'
    start()
    await flush()
    expect(h.ses.queueMissingLinks).toHaveBeenCalled()
  })

  it('backfill sem leitura (null) tenta de novo ao reconectar; com sucesso, não repete', async () => {
    h.ses.backfillMissed.mockResolvedValueOnce(null)
    h.auth.user = { uid: 'u1' }
    h.auth.ready = true
    start()
    await flush()
    expect(h.ses.backfillMissed).not.toHaveBeenCalled() // ainda needsReconnect
    h.cal.tokenState = 'connected' // toque em Reconectar
    await flush()
    expect(h.ses.backfillMissed).toHaveBeenCalledTimes(1)
    h.cal.trailCalendarId = 'trail-2'
    await flush()
    expect(h.ses.backfillMissed).toHaveBeenCalledTimes(2)
    h.cal.tokenState = 'needsReconnect'
    await flush()
    h.cal.tokenState = 'connected'
    await flush()
    expect(h.ses.backfillMissed).toHaveBeenCalledTimes(2)
  })
})
