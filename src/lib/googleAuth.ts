import { ref, type Ref } from 'vue'

/** Escopos mínimos: escrita só na agenda criada pelo app; agendas pessoais só leitura. */
export const CALENDAR_SCOPES: readonly string[] = [
  'https://www.googleapis.com/auth/calendar.app.created',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/calendar.events.readonly',
]

export type TokenState = 'disconnected' | 'connected' | 'needsReconnect' | 'unavailable'

/** Marcador de "já conectou antes" (nunca guarda o token). */
export const CONNECTED_MARKER_KEY = 'trilha-musical-cal-connected:v1'
const GSI_URL = 'https://accounts.google.com/gsi/client'
const RENEW_MARGIN_MS = 60_000

export class CalendarAuthError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CalendarAuthError'
  }
}

interface TokenResponse {
  access_token: string
  expires_in: number
  error?: string
}

/** Subconjunto de `google.accounts.oauth2` usado aqui. */
export interface GisLike {
  initTokenClient(config: {
    client_id: string
    scope: string
    callback: (resp: TokenResponse) => void
    error_callback?: (err: { type: string }) => void
  }): { requestAccessToken(overrides?: { prompt?: string; scope?: string }): void }
  revoke(token: string, done?: () => void): void
}

function loadGis(): Promise<GisLike> {
  const existing = (window as unknown as { google?: { accounts?: { oauth2?: GisLike } } }).google
    ?.accounts?.oauth2
  if (existing) return Promise.resolve(existing)
  return new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = GSI_URL
    s.async = true
    s.onload = () => {
      const g = (window as unknown as { google?: { accounts?: { oauth2?: GisLike } } }).google
        ?.accounts?.oauth2
      if (g) resolve(g)
      else reject(new CalendarAuthError('Google Identity Services indisponível'))
    }
    s.onerror = () => reject(new CalendarAuthError('Falha ao carregar Google Identity Services'))
    document.head.appendChild(s)
  })
}

function readMarker(): boolean {
  try {
    return localStorage.getItem(CONNECTED_MARKER_KEY) === 'true'
  } catch {
    return false
  }
}

export function createGoogleAuth(opts: { clientId?: string; loadScript?: () => Promise<GisLike> } = {}): {
  state: Ref<TokenState>
  connect(): Promise<void>
  getToken(): Promise<string>
  disconnect(): void
  invalidate(): void
} {
  const clientId = opts.clientId ?? import.meta.env.VITE_GOOGLE_CLIENT_ID ?? ''
  const loadScript = opts.loadScript ?? loadGis
  const state = ref<TokenState>(
    !clientId ? 'unavailable' : readMarker() ? 'connected' : 'disconnected',
  )

  // Token e validade só vivem em memória.
  let token: string | null = null
  let expiresAt = 0
  let pending: Promise<string> | null = null
  let gisPromise: Promise<GisLike> | null = null
  // Incrementa a cada disconnect: respostas de pedidos anteriores são ignoradas.
  let generation = 0

  const gis = () =>
    (gisPromise ??= loadScript().catch((e) => {
      gisPromise = null // permite nova tentativa após falha de carregamento
      throw e
    }))

  async function request(prompt: 'consent' | ''): Promise<string> {
    const gen = generation
    const g = await gis()
    if (gen !== generation) throw new CalendarAuthError('Desconectado')
    const scope = CALENDAR_SCOPES.join(' ')
    return new Promise<string>((resolve, reject) => {
      const client = g.initTokenClient({
        client_id: clientId,
        scope,
        callback: (resp) => {
          if (resp.error || !resp.access_token) {
            reject(new CalendarAuthError(resp.error ?? 'Token não recebido'))
            return
          }
          if (gen !== generation) {
            reject(new CalendarAuthError('Desconectado'))
            return
          }
          token = resp.access_token
          expiresAt = Date.now() + resp.expires_in * 1000
          resolve(token)
        },
        error_callback: (err) => reject(new CalendarAuthError(err.type)),
      })
      client.requestAccessToken(prompt === 'consent' ? { prompt, scope } : { prompt })
    })
  }

  async function connect(): Promise<void> {
    if (!clientId) throw new CalendarAuthError('Client ID do Google não configurado')
    try {
      await request('consent')
    } catch (e) {
      if (state.value !== 'connected' && state.value !== 'needsReconnect') state.value = 'disconnected'
      throw e
    }
    try {
      localStorage.setItem(CONNECTED_MARKER_KEY, 'true')
    } catch {
      /* armazenamento indisponível: segue só em memória */
    }
    state.value = 'connected'
  }

  function getToken(): Promise<string> {
    if (!clientId) return Promise.reject(new CalendarAuthError('Client ID do Google não configurado'))
    if (state.value === 'disconnected')
      return Promise.reject(new CalendarAuthError('Google Agenda não conectado'))
    if (token && expiresAt - Date.now() > RENEW_MARGIN_MS) return Promise.resolve(token)
    if (!pending) {
      const gen = generation
      pending = request('')
        .then((t) => {
          if (gen === generation) state.value = 'connected'
          return t
        })
        .catch((e) => {
          if (gen === generation) {
            token = null
            state.value = 'needsReconnect'
          }
          throw e instanceof CalendarAuthError ? e : new CalendarAuthError(String(e))
        })
        .finally(() => {
          pending = null
        })
    }
    return pending
  }

  function disconnect(): void {
    generation++
    pending = null
    const t = token
    token = null
    expiresAt = 0
    try {
      localStorage.removeItem(CONNECTED_MARKER_KEY)
    } catch {
      /* ignora */
    }
    if (t) void gis().then((g) => g.revoke(t, () => {})).catch(() => {})
    state.value = clientId ? 'disconnected' : 'unavailable'
  }

  /** Descarta o token em cache (ex.: após HTTP 401); o próximo getToken renova em silêncio. */
  function invalidate(): void {
    token = null
    expiresAt = 0
  }

  return { state, connect, getToken, disconnect, invalidate }
}
