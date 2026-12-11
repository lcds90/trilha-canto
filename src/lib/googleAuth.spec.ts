// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CALENDAR_SCOPES, CalendarAuthError, createGoogleAuth, type GisLike } from './googleAuth'

type Resp = { access_token?: string; expires_in?: number; error?: string }

function fakeGis(responses: Resp[]) {
  const requestAccessToken = vi.fn()
  const revoke = vi.fn((_t: string, cb?: () => void) => cb?.())
  let i = 0
  const gis: GisLike = {
    initTokenClient: (cfg) => ({
      requestAccessToken: (o) => {
        requestAccessToken(o)
        const r = responses[Math.min(i++, responses.length - 1)]!
        if (r.error) cfg.error_callback?.({ type: r.error })
        else cfg.callback(r as { access_token: string; expires_in: number })
      },
    }),
    revoke,
  }
  return { gis, requestAccessToken, revoke }
}

describe('googleAuth', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => vi.useRealTimers())

  it('CALENDAR_SCOPES são exatamente os três esperados', () => {
    expect(CALENDAR_SCOPES).toEqual([
      'https://www.googleapis.com/auth/calendar.app.created',
      'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
      'https://www.googleapis.com/auth/calendar.events.readonly',
    ])
  })

  it('connect pede consentimento com os escopos e fica connected', async () => {
    const f = fakeGis([{ access_token: 'tok-123', expires_in: 3600 }])
    const auth = createGoogleAuth({ clientId: 'cid', loadScript: async () => f.gis })
    await auth.connect()
    expect(f.requestAccessToken).toHaveBeenCalledWith({
      prompt: 'consent',
      scope: CALENDAR_SCOPES.join(' '),
    })
    expect(auth.state.value).toBe('connected')
    expect(localStorage.getItem('trilha-musical-cal-connected:v1')).toBe('true')
    expect(JSON.stringify(localStorage)).not.toContain('tok-123')
  })

  it('getToken usa o cache e renova em silêncio quando faltam < 60 s', async () => {
    const f = fakeGis([
      { access_token: 'tok-123', expires_in: 3600 },
      { access_token: 'tok-456', expires_in: 30 },
      { access_token: 'tok-789', expires_in: 3600 },
    ])
    const auth = createGoogleAuth({ clientId: 'cid', loadScript: async () => f.gis })
    await auth.connect()
    expect(await auth.getToken()).toBe('tok-123')
    expect(f.requestAccessToken).toHaveBeenCalledTimes(1)
    vi.useFakeTimers()
    vi.setSystemTime(Date.now() + 3600_000 - 10_000)
    expect(await auth.getToken()).toBe('tok-456')
    expect(f.requestAccessToken).toHaveBeenLastCalledWith({ prompt: '' })
    expect(await auth.getToken()).toBe('tok-789')
  })

  it('chamadas concorrentes compartilham uma única renovação', async () => {
    const f = fakeGis([{ access_token: 'tok-1', expires_in: 10 }, { access_token: 'tok-2', expires_in: 3600 }])
    const auth = createGoogleAuth({ clientId: 'cid', loadScript: async () => f.gis })
    await auth.connect()
    const [a, b] = await Promise.all([auth.getToken(), auth.getToken()])
    expect(a).toBe('tok-2')
    expect(b).toBe('tok-2')
    expect(f.requestAccessToken).toHaveBeenCalledTimes(2)
  })

  it('falha na renovação vira needsReconnect e lança CalendarAuthError', async () => {
    const f = fakeGis([{ access_token: 'tok-1', expires_in: 10 }, { error: 'popup_closed' }])
    const auth = createGoogleAuth({ clientId: 'cid', loadScript: async () => f.gis })
    await auth.connect()
    await expect(auth.getToken()).rejects.toBeInstanceOf(CalendarAuthError)
    expect(auth.state.value).toBe('needsReconnect')
  })

  it('sem clientId fica unavailable', async () => {
    const auth = createGoogleAuth({ clientId: '', loadScript: async () => fakeGis([]).gis })
    expect(auth.state.value).toBe('unavailable')
    await expect(auth.getToken()).rejects.toBeInstanceOf(CalendarAuthError)
  })

  it('disconnect revoga o token e limpa o marcador', async () => {
    const f = fakeGis([{ access_token: 'tok-123', expires_in: 3600 }])
    const auth = createGoogleAuth({ clientId: 'cid', loadScript: async () => f.gis })
    await auth.connect()
    auth.disconnect()
    await vi.waitFor(() => expect(f.revoke).toHaveBeenCalledWith('tok-123', expect.any(Function)))
    expect(auth.state.value).toBe('disconnected')
    expect(localStorage.getItem('trilha-musical-cal-connected:v1')).toBeNull()
  })

  it('nova tentativa funciona após falha ao carregar o script', async () => {
    const f = fakeGis([{ access_token: 'tok-1', expires_in: 3600 }])
    const loadScript = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(f.gis)
    const auth = createGoogleAuth({ clientId: 'cid', loadScript })
    await expect(auth.connect()).rejects.toThrow('offline')
    await auth.connect()
    expect(auth.state.value).toBe('connected')
    expect(loadScript).toHaveBeenCalledTimes(2)
  })

  it('disconnect durante renovação ignora a resposta tardia', async () => {
    let cb: ((r: { access_token: string; expires_in: number }) => void) | undefined
    let n = 0
    const gis: GisLike = {
      initTokenClient: (cfg) => ({
        requestAccessToken: () => {
          if (n++ === 0) cfg.callback({ access_token: 'tok-1', expires_in: 10 })
          else cb = cfg.callback
        },
      }),
      revoke: (_t, done) => done?.(),
    }
    const auth = createGoogleAuth({ clientId: 'cid', loadScript: async () => gis })
    await auth.connect()
    const p = auth.getToken()
    p.catch(() => {})
    await vi.waitFor(() => expect(cb).toBeDefined())
    auth.disconnect()
    cb!({ access_token: 'tok-late', expires_in: 3600 })
    await expect(p).rejects.toBeInstanceOf(CalendarAuthError)
    expect(auth.state.value).toBe('disconnected')
  })

  it('getToken desconectado não faz pedido e mantém o estado', async () => {
    const f = fakeGis([{ access_token: 'x', expires_in: 3600 }])
    const auth = createGoogleAuth({ clientId: 'cid', loadScript: async () => f.gis })
    await expect(auth.getToken()).rejects.toBeInstanceOf(CalendarAuthError)
    expect(f.requestAccessToken).not.toHaveBeenCalled()
    expect(auth.state.value).toBe('disconnected')
  })

  it('invalidate força renovação silenciosa no próximo getToken', async () => {
    const f = fakeGis([
      { access_token: 'tok-1', expires_in: 3600 },
      { access_token: 'tok-2', expires_in: 3600 },
    ])
    const auth = createGoogleAuth({ clientId: 'cid', loadScript: async () => f.gis })
    await auth.connect()
    auth.invalidate()
    expect(await auth.getToken()).toBe('tok-2')
    expect(f.requestAccessToken).toHaveBeenLastCalledWith({ prompt: '' })
  })

  it('connect que falha ou é cancelado volta para disconnected', async () => {
    const f = fakeGis([{ error: 'popup_closed' }])
    const auth = createGoogleAuth({ clientId: 'cid', loadScript: async () => f.gis })
    await expect(auth.connect()).rejects.toBeInstanceOf(CalendarAuthError)
    expect(auth.state.value).toBe('disconnected')
    const g = fakeGis([{ access_token: '', expires_in: 0, error: undefined }])
    const auth2 = createGoogleAuth({ clientId: 'cid', loadScript: async () => g.gis })
    await expect(auth2.connect()).rejects.toBeInstanceOf(CalendarAuthError)
    expect(auth2.state.value).toBe('disconnected')
  })

  it('reconexão cancelada mantém needsReconnect', async () => {
    const f = fakeGis([
      { access_token: 'tok-1', expires_in: 10 },
      { error: 'popup_closed' },
      { error: 'popup_closed' },
    ])
    const auth = createGoogleAuth({ clientId: 'cid', loadScript: async () => f.gis })
    await auth.connect()
    await expect(auth.getToken()).rejects.toBeInstanceOf(CalendarAuthError)
    expect(auth.state.value).toBe('needsReconnect')
    await expect(auth.connect()).rejects.toBeInstanceOf(CalendarAuthError)
    expect(auth.state.value).toBe('needsReconnect')
  })
})
