import { ref, type Ref } from 'vue'

/** Escopos mínimos: escrita só na agenda criada pelo app; agendas pessoais só leitura. */
export const CALENDAR_SCOPES: readonly string[] = [
  'https://www.googleapis.com/auth/calendar.app.created',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/calendar.events.readonly',
]

export type TokenState = 'disconnected' | 'connected' | 'needsReconnect' | 'unavailable'

/** Marcador de "já conectou antes". */
export const CONNECTED_MARKER_KEY = 'trilha-musical-cal-connected:v1'
/** Token de acesso e validade (~1 h): reabrir o app nesse período não pede login de novo. */
export const TOKEN_KEY = 'trilha-musical-cal-token:v1'
const GSI_URL = 'https://accounts.google.com/gsi/client'
const RENEW_MARGIN_MS = 60_000

export class CalendarAuthError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CalendarAuthError'
  }
}

/**
 * Sem token válido em memória: só um toque da pessoa (Conectar/Reconectar) obtém outro,
 * porque o Google bloqueia a janela de autorização aberta sem gesto.
 */
export class CalendarTokenError extends CalendarAuthError {
  constructor(message = 'Reconecte a Google Agenda') {
    super(message)
    this.name = 'CalendarTokenError'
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
  }): { requestAccessToken(overrides?: { prompt?: string; scope?: string; login_hint?: string }): void }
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

function readToken(): { token: string; expiresAt: number } | null {
  try {
    const v = JSON.parse(localStorage.getItem(TOKEN_KEY) ?? 'null') as { token?: unknown; expiresAt?: unknown } | null
    if (typeof v?.token === 'string' && typeof v.expiresAt === 'number' && v.expiresAt - Date.now() > RENEW_MARGIN_MS)
      return { token: v.token, expiresAt: v.expiresAt }
    localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* armazenamento indisponível ou valor inválido */
  }
  return null
}

function removeToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* ignora */
  }
}

export function createGoogleAuth(opts: { clientId?: string; loadScript?: () => Promise<GisLike> } = {}): {
  state: Ref<TokenState>
  connect(hint?: string): Promise<void>
  reconnect(hint?: string): Promise<void>
  getToken(): Promise<string>
  disconnect(): void
  forget(): void
  invalidate(): void
  preload(): void
} {
  const clientId = opts.clientId ?? import.meta.env.GOOGLE_CLIENT_ID ?? ''
  const loadScript = opts.loadScript ?? loadGis
  // Só restaura o token de quem segue conectado; sem ele pede "Reconectar" (sem abrir janela sozinho)
  const saved = clientId && readMarker() ? readToken() : null
  const state = ref<TokenState>(
    !clientId ? 'unavailable' : saved ? 'connected' : readMarker() ? 'needsReconnect' : 'disconnected',
  )

  let token: string | null = saved?.token ?? null
  let expiresAt = saved?.expiresAt ?? 0
  let gisPromise: Promise<GisLike> | null = null
  // Incrementa a cada disconnect: respostas de pedidos anteriores são ignoradas.
  let generation = 0

  const gis = () =>
    (gisPromise ??= loadScript().catch((e) => {
      gisPromise = null // permite nova tentativa após falha de carregamento
      throw e
    }))

  async function request(prompt: 'consent' | '', hint?: string): Promise<string> {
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
          try {
            localStorage.setItem(TOKEN_KEY, JSON.stringify({ token, expiresAt }))
          } catch {
            /* segue só em memória */
          }
          resolve(token)
        },
        error_callback: (err) => reject(new CalendarAuthError(err.type)),
      })
      client.requestAccessToken(
        prompt === 'consent' ? { prompt, scope } : { prompt, ...(hint ? { login_hint: hint } : {}) },
      )
    })
  }

  /** Só chamado a partir de um toque (Conectar/Reconectar). */
  async function authorize(prompt: 'consent' | '', hint?: string): Promise<void> {
    if (!clientId) throw new CalendarAuthError('Client ID do Google não configurado')
    try {
      await request(prompt, hint)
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

  /** Consentimento completo só na primeira conexão; quem já conectou volta sem a tela de permissões. */
  function connect(hint?: string): Promise<void> {
    return authorize(readMarker() ? '' : 'consent', hint)
  }

  function reconnect(hint?: string): Promise<void> {
    return authorize('', hint)
  }

  /** Nunca abre a janela do Google: sem token válido, pede reconexão. */
  function getToken(): Promise<string> {
    if (!clientId) return Promise.reject(new CalendarAuthError('Client ID do Google não configurado'))
    if (state.value === 'disconnected')
      return Promise.reject(new CalendarTokenError('Google Agenda não conectado'))
    if (token && expiresAt - Date.now() > RENEW_MARGIN_MS) return Promise.resolve(token)
    token = null
    removeToken()
    state.value = 'needsReconnect'
    return Promise.reject(new CalendarTokenError())
  }

  function disconnect(): void {
    generation++
    const t = token
    token = null
    expiresAt = 0
    removeToken()
    try {
      localStorage.removeItem(CONNECTED_MARKER_KEY)
    } catch {
      /* ignora */
    }
    if (t) void gis().then((g) => g.revoke(t, () => {})).catch(() => {})
    state.value = clientId ? 'disconnected' : 'unavailable'
  }

  /** Logout: esquece token e marcador sem revogar (a autorização é da pessoa, não desta sessão do app). */
  function forget(): void {
    generation++
    token = null
    expiresAt = 0
    removeToken()
    try {
      localStorage.removeItem(CONNECTED_MARKER_KEY)
    } catch {
      /* ignora */
    }
    state.value = clientId ? 'disconnected' : 'unavailable'
  }

  /**
   * Carrega o script do Google antes do toque: se ele só baixasse no clique em Conectar/Reconectar,
   * a janela abriria fora do gesto e o navegador a bloquearia.
   */
  function preload(): void {
    if (!clientId) return
    void gis().catch(() => {})
  }

  /** Descarta o token em cache (ex.: após HTTP 401); o próximo getToken pede reconexão. */
  function invalidate(): void {
    token = null
    expiresAt = 0
    removeToken()
  }

  return { state, connect, reconnect, getToken, disconnect, forget, invalidate, preload }
}
