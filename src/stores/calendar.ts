import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import type { AgendaEvent, CalendarInfo } from '@/types'
import { CalendarAuthError, CalendarTokenError, CONNECTED_MARKER_KEY, createGoogleAuth, type TokenState } from '@/lib/googleAuth'
import {
  CalendarOfflineError,
  createCalendarApi,
  type SlotInput,
  type SlotScope,
} from '@/lib/calendarApi'
import { weekWindow } from '@/lib/schedule'

export const CACHE_TTL_MS = 300_000
const CACHE_KEY = 'trilha-musical-cal-cache:v1'
const MAX_WINDOWS = 6
export const OFFLINE_MSG = 'Sem conexão: não dá para alterar a agenda agora.'
/** Cor de agenda desconhecida: calculada na hora de mostrar, nunca gravada no cache. */
const FALLBACK_COLOR = '#8b5cf6'

type Auth = ReturnType<typeof createGoogleAuth>
type Api = ReturnType<typeof createCalendarApi>
export interface CalendarDeps { auth: Auth; api: Api }

let deps: CalendarDeps | null = null

/** Substitui auth/api (testes e E2E). */
export function setCalendarDeps(d: CalendarDeps | null): void {
  deps = d
}

function getDeps(): CalendarDeps {
  if (!deps) {
    const auth = createGoogleAuth({ clientId: import.meta.env.GOOGLE_CLIENT_ID })
    deps = { auth, api: createCalendarApi(auth.getToken) }
  }
  return deps
}

interface CacheEntry { at: number; events: AgendaEvent[] }
interface CacheWindow { used: number; cals: Record<string, CacheEntry> }
type CacheMap = Record<string, CacheWindow>
/** Lista de agendas guardada junto do cache (para o Perfil e as cores depois de recarregar). */
type CachedCalendar = Pick<CalendarInfo, 'id' | 'summary' | 'color'> & { isTrail?: boolean; primary?: boolean }

function loadCache(uid: string | null): { windows: CacheMap; calendars: CalendarInfo[] } {
  const empty = { windows: {}, calendars: [] }
  try {
    const payload = JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}') as { uid?: string | null; calendars?: CachedCalendar[]; windows?: Record<
      string,
      { used: number; cals: Record<string, { at: number; events: (Omit<AgendaEvent, 'start' | 'end'> & { start: string; end: string })[] }> }
    > }
    if (!payload.windows || (payload.uid ?? null) !== uid) return empty
    const calendars: CalendarInfo[] = (payload.calendars ?? []).map((c) => ({
      id: c.id, summary: c.summary, color: c.color, primary: !!c.primary, isTrail: !!c.isTrail,
    }))
    const out: CacheMap = {}
    for (const [wk, w] of Object.entries(payload.windows)) {
      const cals: Record<string, CacheEntry> = {}
      for (const [cid, e] of Object.entries(w.cals)) {
        cals[cid] = { at: e.at, events: e.events.map((x) => ({ ...x, start: new Date(x.start), end: new Date(x.end) })) }
      }
      out[wk] = { used: w.used, cals }
    }
    return { windows: out, calendars }
  } catch {
    return empty
  }
}

function persistCache(c: CacheMap, uid: string | null, calendars: CalendarInfo[]): void {
  const keys = Object.keys(c).sort((a, b) => c[b]!.used - c[a]!.used)
  for (const k of keys.slice(MAX_WINDOWS)) delete c[k]
  const cals: CachedCalendar[] = calendars.map((x) => ({ id: x.id, summary: x.summary, color: x.color, isTrail: x.isTrail, primary: x.primary }))
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ uid, calendars: cals, windows: c }))
  } catch {
    /* cota cheia: segue só em memória */
  }
}

async function currentUid(): Promise<string | null> {
  try {
    const { auth } = await import('@/lib/firebase')
    return auth.currentUser?.uid ?? null
  } catch {
    return null
  }
}

function wkey(w: { timeMin: Date; timeMax: Date }): string {
  return `${w.timeMin.toISOString()}|${w.timeMax.toISOString()}`
}

function wasConnected(): boolean {
  try {
    return localStorage.getItem(CONNECTED_MARKER_KEY) === 'true'
  } catch {
    return false
  }
}

export const useCalendarStore = defineStore('calendar', () => {
  const tokenState = ref<TokenState>('disconnected')
  const calendars = ref<CalendarInfo[]>([])
  const visibleIds = ref<string[]>([])
  const trailCalendarId = ref<string | null>(null)
  const events = ref<AgendaEvent[]>([])
  const offline = ref(false)
  const loading = ref(false)
  const window = ref(weekWindow(new Date()))

  let loadSeq = 0
  // Incrementa a cada desconexão/logout: cargas em andamento não regravam o cache nem o estado
  let resetGen = 0
  let cache: CacheMap = {}
  let cacheUid: string | null | undefined
  let watched: Auth | null = null

  /** Mantém tokenState espelhando auth.state. */
  function bind(): CalendarDeps {
    const d = getDeps()
    if (watched !== d.auth) {
      watched = d.auth
      tokenState.value = d.auth.state.value
      watch(d.auth.state, (s) => { tokenState.value = s })
      // Deixa o script do Google pronto para o toque em Conectar/Reconectar (o token expira em ~1 h)
      d.auth.preload?.()
    }
    return d
  }

  /**
   * Tenta uma vez; em HTTP 401 da API invalida o token e tenta mais uma.
   * Falta de token (getToken) não é repetida: só um toque em "Reconectar" obtém outro.
   */
  async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
    const d = bind()
    try {
      return await fn()
    } catch (err) {
      if (err instanceof CalendarTokenError) {
        if (tokenState.value === 'connected') tokenState.value = 'needsReconnect'
        throw err
      }
      if (!(err instanceof CalendarAuthError)) throw err
      d.auth.invalidate()
      try {
        return await fn()
      } catch (err2) {
        if (err2 instanceof CalendarAuthError) tokenState.value = 'needsReconnect'
        throw err2
      }
    }
  }

  /** Carrega o cache da conta atual (cache de outra conta é descartado) e a lista de agendas guardada. */
  async function ensureCache(): Promise<void> {
    const gen = resetGen
    const uid = await currentUid()
    if (cacheUid === uid || gen !== resetGen) return
    cacheUid = uid
    const loaded = loadCache(uid)
    cache = loaded.windows
    if (!calendars.value.length && loaded.calendars.length) calendars.value = loaded.calendars
  }

  function persist(): void {
    persistCache(cache, cacheUid ?? null, calendars.value)
  }

  function cachedEvents(win: { timeMin: Date; timeMax: Date } = window.value): AgendaEvent[] {
    const w = cache[wkey(win)]
    if (!w) return []
    return visibleIds.value
      .flatMap((id) => (w.cals[id]?.events ?? []).map((e) => ({ ...e, color: color(id) ?? (e.color || FALLBACK_COLOR) })))
      .sort((a, b) => a.start.getTime() - b.start.getTime())
  }

  function color(id: string): string | undefined {
    return calendars.value.find((c) => c.id === id)?.color
  }

  async function loadWindow(a: Date, opts: { force?: boolean } = {}): Promise<void> {
    const w = weekWindow(a)
    await loadRange(w.timeMin, w.timeMax, opts)
  }

  /** Carrega um intervalo arbitrário (ex.: a grade inteira do mês) com o mesmo cache, TTL e lógica offline. */
  async function loadRange(from: Date, to: Date, opts: { force?: boolean } = {}): Promise<void> {
    bind()
    const gen = resetGen
    await ensureCache()
    if (gen !== resetGen) return
    const seq = ++loadSeq
    const win = { timeMin: from, timeMax: to }
    window.value = win
    const k = wkey(win)
    const state = tokenState.value
    // Sem token válido não busca (nem tenta obter um): mostra o cache
    if (state !== 'connected') {
      events.value = state === 'needsReconnect' || wasConnected() ? cachedEvents(win) : []
      return
    }
    loading.value = true
    try {
      const w = (cache[k] ??= { used: 0, cals: {} })
      w.used = Date.now()
      let wentOffline = false
      let fetched = false
      for (const id of visibleIds.value) {
        const hit = w.cals[id]
        if (!opts.force && hit && Date.now() - hit.at < CACHE_TTL_MS) continue
        fetched = true
        try {
          const known = color(id)
          const list = await withRetry(() =>
            getDeps().api.listEvents(id, win.timeMin, win.timeMax, trailCalendarId.value ?? '', known),
          )
          // Agenda ainda desconhecida: não grava a cor padrão (a real entra quando a lista chegar)
          w.cals[id] = { at: Date.now(), events: known ? list : list.map((e) => ({ ...e, color: '' })) }
        } catch (err) {
          if (err instanceof CalendarOfflineError) wentOffline = true
          else if (err instanceof CalendarAuthError) break
          else console.error('Falha ao ler a agenda', err)
        }
        if (gen !== resetGen) return
      }
      // Desconectou/saiu durante a carga: não regrava o cache da conta anterior
      if (gen !== resetGen) return
      persist()
      // Só a chamada mais recente (e ainda para o intervalo atual) mexe no estado visível
      if (seq === loadSeq && wkey(window.value) === k) {
        if (fetched) offline.value = wentOffline
        events.value = cachedEvents(win)
      }
    } finally {
      if (seq === loadSeq) loading.value = false
    }
  }

  async function savePrefs(): Promise<void> {
    try {
      const { auth, db } = await import('@/lib/firebase')
      const { doc, setDoc } = await import('firebase/firestore')
      if (!auth.currentUser) return
      await setDoc(
        doc(db, 'users', auth.currentUser.uid),
        { calendarPrefs: { trailCalendarId: trailCalendarId.value, visible: visibleIds.value } },
        { merge: true },
      )
    } catch (err) {
      console.error('Failed to save calendar prefs', err)
    }
  }

  async function syncPrefsFromCloud(): Promise<void> {
    try {
      const { auth, db } = await import('@/lib/firebase')
      const { doc, getDoc } = await import('firebase/firestore')
      if (!auth.currentUser) return
      const snap = await getDoc(doc(db, 'users', auth.currentUser.uid))
      const p = snap.exists() ? (snap.data().calendarPrefs as { trailCalendarId?: string | null; visible?: string[] } | undefined) : undefined
      // Sem preferências na nuvem: volta ao padrão (nada herdado de outra conta)
      trailCalendarId.value = p?.trailCalendarId ?? null
      visibleIds.value = Array.isArray(p?.visible) ? p.visible : []
      // Com token restaurado, a carga da abertura pode ter rodado antes das preferências
      if (tokenState.value === 'connected') await loadRange(window.value.timeMin, window.value.timeMax, { force: true })
    } catch (err) {
      console.error('Failed to sync calendar prefs', err)
    }
  }

  /** Depois de obter um token (sempre num toque): garante a agenda da trilha e atualiza a lista de agendas. */
  async function afterToken(d: CalendarDeps): Promise<void> {
    tokenState.value = d.auth.state.value
    await ensureCache()
    const hadVisible = visibleIds.value.length > 0
    trailCalendarId.value = await d.api.ensureTrailCalendar(trailCalendarId.value)
    calendars.value = await d.api.listCalendars()
    if (!hadVisible) {
      const primary = calendars.value.find((c) => c.primary)?.id
      visibleIds.value = [primary, trailCalendarId.value].filter((x): x is string => !!x)
    }
    persist()
    await savePrefs()
    await loadRange(window.value.timeMin, window.value.timeMax, { force: true })
  }

  /** O id da agenda principal é o e-mail da conta: o Google pula a escolha de conta. */
  function accountHint(): string | undefined {
    return calendars.value.find((c) => c.primary)?.id
  }

  async function connect(): Promise<void> {
    const d = bind()
    await d.auth.connect(accountHint())
    await afterToken(d)
  }

  /** "Reconectar agenda": sem a tela de consentimento completa. */
  async function reconnect(): Promise<void> {
    const d = bind()
    await d.auth.reconnect(accountHint())
    await afterToken(d)
  }

  async function setVisible(id: string, on: boolean): Promise<void> {
    const set = new Set(visibleIds.value)
    if (on) set.add(id)
    else set.delete(id)
    visibleIds.value = [...set]
    await savePrefs()
    await loadRange(window.value.timeMin, window.value.timeMax)
  }

  /** Aplica a mudança local, chama a API e, em erro, restaura o array exato anterior. */
  async function mutate(
    optimistic: (list: AgendaEvent[]) => AgendaEvent[],
    run: () => Promise<unknown>,
    calendarId: string,
  ): Promise<void> {
    if (offline.value) throw new Error(OFFLINE_MSG)
    const before = events.value
    events.value = optimistic(before).sort((a, b) => a.start.getTime() - b.start.getTime())
    try {
      await withRetry(run)
    } catch (err) {
      events.value = before
      if (err instanceof CalendarOfflineError) {
        offline.value = true
        throw new Error(OFFLINE_MSG)
      }
      throw err
    }
    invalidate(calendarId)
  }

  // Invalida a agenda em todas as janelas em cache (semana e mês se sobrepõem)
  function invalidate(calendarId: string): void {
    for (const cw of Object.values(cache)) if (cw.cals[calendarId]) cw.cals[calendarId].at = 0
    void loadRange(window.value.timeMin, window.value.timeMax, { force: true })
  }

  function requireTrail(): string {
    if (!trailCalendarId.value) throw new Error('Agenda da trilha não configurada')
    return trailCalendarId.value
  }

  /** Cria o slot e devolve o evento criado no Google (o id real substitui o `tmp-` otimista). */
  async function createSlot(input: SlotInput): Promise<AgendaEvent> {
    const cid = requireTrail()
    const tmp: AgendaEvent = {
      id: `tmp-${Date.now()}`, calendarId: cid, title: input.title, start: input.start, end: input.end,
      color: color(cid) ?? '#8b5cf6', trailId: input.trailId, extra: !!input.extra, recurringEventId: null, editable: true,
    }
    let created: AgendaEvent | undefined
    await mutate(
      (l) => [...l, tmp],
      async () => { created = await getDeps().api.createSlot(cid, input) },
      cid,
    )
    const real = created ? { ...created, color: created.color || tmp.color } : tmp
    events.value = events.value.map((e) => (e.id === tmp.id ? real : e))
    return real
  }

  /** Eventos da agenda da trilha num intervalo arbitrário (sem cache; para o backfill). `null` = não deu para ler. */
  async function listTrailEventsBetween(from: Date, to: Date): Promise<AgendaEvent[] | null> {
    const cid = trailCalendarId.value
    if (!cid || tokenState.value !== 'connected') return null
    try {
      return await withRetry(() => getDeps().api.listEvents(cid, from, to, cid))
    } catch (err) {
      console.error('Falha ao ler a agenda para o backfill', err)
      return null
    }
  }

  async function moveSlot(ev: AgendaEvent, start: Date, end: Date, scope: SlotScope): Promise<void> {
    await mutate(
      (l) => l.map((e) => (e.id === ev.id && e.calendarId === ev.calendarId ? { ...e, start, end } : e)),
      () => getDeps().api.updateSlot(ev.calendarId, ev, { start, end }, scope),
      ev.calendarId,
    )
  }

  async function retrailSlot(ev: AgendaEvent, trailId: string | null, scope: SlotScope): Promise<void> {
    await mutate(
      (l) => l.map((e) => (e.id === ev.id && e.calendarId === ev.calendarId ? { ...e, trailId } : e)),
      () => getDeps().api.updateSlot(ev.calendarId, ev, { trailId }, scope),
      ev.calendarId,
    )
  }

  /** Edição única (trilha e/ou horário e/ou título): um só `updateSlot`, sem duplicar a série. */
  async function editSlot(
    ev: AgendaEvent,
    patch: { start?: Date; end?: Date; trailId?: string | null; title?: string; description?: string },
    scope: SlotScope,
  ): Promise<void> {
    await mutate(
      (l) => l.map((e) => (e.id === ev.id && e.calendarId === ev.calendarId ? { ...e, ...patch } : e)),
      () => getDeps().api.updateSlot(ev.calendarId, ev, patch, scope),
      ev.calendarId,
    )
  }

  async function deleteSlot(ev: AgendaEvent, scope: SlotScope): Promise<void> {
    await mutate(
      (l) => l.filter((e) => !(e.id === ev.id && e.calendarId === ev.calendarId)),
      () => getDeps().api.deleteSlot(ev.calendarId, ev, scope),
      ev.calendarId,
    )
  }

  // Envio de treino: roda em segundo plano, então não desiste por causa do selo "offline"
  async function getTrailEvent(id: string): Promise<AgendaEvent | null> {
    const cid = requireTrail()
    return withRetry(() => getDeps().api.getEvent(cid, id))
  }

  async function patchTrailEvent(ev: AgendaEvent, patch: { start?: Date; end?: Date; description?: string }): Promise<void> {
    await withRetry(() => getDeps().api.updateSlot(ev.calendarId, ev, patch, 'one'))
    events.value = events.value.map((e) => (e.id === ev.id && e.calendarId === ev.calendarId ? { ...e, ...patch } : e))
    invalidate(ev.calendarId)
  }

  async function createTrailEvent(input: SlotInput): Promise<void> {
    const cid = requireTrail()
    await withRetry(() => getDeps().api.createSlot(cid, input))
    invalidate(cid)
  }

  async function removeTrailEvent(ev: AgendaEvent): Promise<void> {
    await withRetry(() => getDeps().api.deleteSlot(ev.calendarId, ev, 'one'))
    events.value = events.value.filter((e) => !(e.id === ev.id && e.calendarId === ev.calendarId))
    invalidate(ev.calendarId)
  }

  const trailEvents = computed(() => events.value.filter((e) => e.calendarId === trailCalendarId.value))

  function disconnect(): void {
    resetGen++
    getDeps().auth.disconnect()
    cache = {}
    try { localStorage.removeItem(CACHE_KEY) } catch { /* ignora */ }
    tokenState.value = 'disconnected'
    events.value = []
    calendars.value = []
    offline.value = false
  }

  /**
   * Logout: esquece o token em memória (sem revogar), o marcador e tudo o que é da conta.
   * O cache no localStorage fica (é carimbado com o uid e só volta para a mesma conta).
   */
  function resetForLogout(): void {
    resetGen++
    loadSeq++
    getDeps().auth.forget()
    cache = {}
    cacheUid = undefined
    tokenState.value = getDeps().auth.state.value
    events.value = []
    calendars.value = []
    visibleIds.value = []
    trailCalendarId.value = null
    offline.value = false
    loading.value = false
  }

  bind()
  // Lista de agendas e cache da conta atual disponíveis já na abertura (Perfil, cores, Foco)
  void ensureCache()

  return {
    tokenState, calendars, visibleIds, trailCalendarId, events, offline, loading, window,
    connect, reconnect, loadWindow, loadRange, setVisible, editSlot, createSlot, moveSlot, retrailSlot, deleteSlot,
    trailEvents, listTrailEventsBetween, getTrailEvent, patchTrailEvent, createTrailEvent, removeTrailEvent, syncPrefsFromCloud, disconnect, resetForLogout,
  }
})
