import { useStartScreen } from '@/composables/useStartScreen'
import { computed, ref } from 'vue'
import { endOfDay, parseISO, startOfDay } from 'date-fns'
import { defineStore } from 'pinia'
import type { Firestore, Query, QuerySnapshot, Transaction } from 'firebase/firestore'
import type { JournalEntry, LoggedCard, SessionRecord } from '@/types'
import { missedToBackfill, moodDelta, statsDelta, statsKeys, statsChange, missedRecord } from '@/lib/sessions'
import { getLocalDayISO } from '@/lib/date'
import { useCalendarStore } from './calendar'
import { useUndo } from '@/composables/useUndo'
import { useTrailsStore } from './trails'
import { useStreakStore } from './streak'
import { dropOutbox, pushOutbox, readOutbox } from '@/lib/outbox'
import { appUrl, trailLink } from '@/lib/trailLink'
import { flushOutbox, type TrainingCalendar } from '@/lib/trainingSync'
import { addCard, eventIdOf, hasAppBlock, MIN_TRAINING_MS, removeCard, undoCard, validateTimes } from '@/lib/training'

export const ACTIVE_KEY = 'trilha-musical-active-session:v2'
const LEGACY_ACTIVE_KEY = 'trilha-musical-active-session:v1'
/** Marcados fora de um treino e trilhas em que a pessoa disse "Agora não", só do dia. */
export const MARKS_KEY = 'trilha-musical-marks:v1'
const LINKS_KEY = 'trilha-musical-links:v1'
const LINK_DAYS = 90
export const LAST_OPEN_KEY = 'trilha-musical-last-open:v1'
const JOURNAL_PAGE = 50
const BACKFILL_DAYS = 90
const DAY_MS = 86400000

export interface ActiveTraining {
  /** Id do registro; também serve de id do evento criado no Google. */
  id: string
  trailId: string
  realStart: number
  cards: LoggedCard[]
  /** Último card marcado: sugestão de término para um treino esquecido. */
  lastActivity: number
}

export interface TrainingPrompt {
  kind: 'start' | 'switch'
  trailId: string
}

interface Marks {
  date: string
  byTrail: Record<string, LoggedCard[]>
  declined: string[]
}

export function newTrainingId(): string {
  return crypto.randomUUID().replaceAll('-', '')
}

/**
 * Converte o mapa de `statsDelta` (caminhos com ponto) em objeto aninhado para `set(..., { merge: true })`,
 * que não interpreta pontos: números viram `inc(n)` e `true` (dias) continua `true`.
 */
export function nestStatsDelta(
  delta: Record<string, number | true>,
  inc: (n: number) => unknown,
): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [path, v] of Object.entries(delta)) {
    const parts = path.split('.')
    let o = out
    for (const p of parts.slice(0, -1)) o = (o[p] ??= {}) as Record<string, unknown>
    o[parts[parts.length - 1]!] = v === true ? true : inc(v)
  }
  return out
}

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

function write(key: string, value: unknown): void {
  try {
    if (value) localStorage.setItem(key, JSON.stringify(value))
    else localStorage.removeItem(key)
  } catch { /* cota cheia ou storage indisponível */ }
}

function loadActive(): ActiveTraining | null {
  const current = read<ActiveTraining>(ACTIVE_KEY)
  if (current) return current
  // Treino aberto pela versão anterior: continua com o mesmo início
  const old = read<{ trailId?: string; realStart?: number }>(LEGACY_ACTIVE_KEY)
  write(LEGACY_ACTIVE_KEY, null)
  if (!old?.trailId || !old.realStart) return null
  const migrated = { id: newTrainingId(), trailId: old.trailId, realStart: old.realStart, cards: [], lastActivity: old.realStart }
  write(ACTIVE_KEY, migrated)
  return migrated
}

interface Fs {
  db: Firestore
  uid: string
  fs: typeof import('firebase/firestore')
}

async function getFs(): Promise<Fs | null> {
  try {
    // E2E: Firestore em memória quando o Playwright injeta o usuário falso (só em dev/VITE_E2E)
    if ((import.meta.env.DEV || import.meta.env.VITE_E2E === 'true') && (window as { __E2E_USER__?: unknown }).__E2E_USER__) {
      const w = window as { __E2E_FS__?: Fs }
      w.__E2E_FS__ ??= (await import('@/lib/fakeFirestore')).createFakeFs() as unknown as Fs
      return w.__E2E_FS__
    }
    const { auth, db } = await import('@/lib/firebase')
    if (!auth.currentUser) return null
    const fs = await import('firebase/firestore')
    return { db, uid: auth.currentUser.uid, fs }
  } catch {
    return null
  }
}

export const useSessionsStore = defineStore('sessions', () => {
  const active = ref<ActiveTraining | null>(loadActive())
  const pendingJournal = ref<SessionRecord | null>(null)
  const prompt = ref<TrainingPrompt | null>(null)
  const marks = ref<Marks | null>(read<Marks>(MARKS_KEY))
  /** Sobe a cada registro gravado ou alterado: as telas recarregam as sessões. */
  const revision = ref(0)

  // ===== Tempo treinado =====
  const dayTotal = ref<{ date: string; seconds: number } | null>(null)
  /** Segundos treinados hoje; `null` enquanto não foi lido. */
  const todaySeconds = computed(() => (dayTotal.value?.date === getLocalDayISO(new Date()) ? dayTotal.value.seconds : null))

  /** Soma os treinos do dia (inclusive os ainda na fila) e leva o total para a ofensiva. */
  async function refreshDay(date: string): Promise<void> {
    if (!(await getFs())) return
    try {
      const records = await sessionsForRange(date, date)
      const seconds = records.reduce((sum, r) => sum + (r.status === 'missed' ? 0 : r.minutes * 60), 0)
      if (date === getLocalDayISO(new Date())) dayTotal.value = { date, seconds }
      useStreakStore().setDayDuration(date, seconds)
    } catch (err) {
      console.warn('Não foi possível somar o tempo do dia', err)
    }
  }

  function setActive(a: ActiveTraining | null): void {
    active.value = a
    write(ACTIVE_KEY, a)
    if (a) useStartScreen().markStarted()
  }

  // ===== Marcados =====
  function todayMarks(): Marks {
    const date = getLocalDayISO(new Date())
    return marks.value?.date === date ? marks.value : { date, byTrail: {}, declined: [] }
  }

  function setMarks(m: Marks | null): void {
    marks.value = m
    write(MARKS_KEY, m)
  }

  function pendingCards(trailId: string): LoggedCard[] {
    return todayMarks().byTrail[trailId] ?? []
  }

  function setPending(trailId: string, cards: LoggedCard[]): void {
    const m = todayMarks()
    const byTrail = { ...m.byTrail }
    if (cards.length) byTrail[trailId] = cards
    else delete byTrail[trailId]
    setMarks({ ...m, byTrail })
    if (!cards.length && prompt.value?.trailId === trailId) prompt.value = null
  }

  /** Card marcado ou repetido: entra no treino aberto da trilha, ou espera por um. */
  function logCard(trailId: string, card: Omit<LoggedCard, 'times'>): void {
    const a = active.value
    if (a?.trailId === trailId) {
      setActive({ ...a, cards: addCard(a.cards, card), lastActivity: Date.now() })
      return
    }
    setPending(trailId, addCard(pendingCards(trailId), card))
    if (!todayMarks().declined.includes(trailId)) prompt.value = { kind: a ? 'switch' : 'start', trailId }
  }

  function changeCards(trailId: string, change: (list: LoggedCard[]) => LoggedCard[]): void {
    const a = active.value
    if (a?.trailId === trailId) setActive({ ...a, cards: change(a.cards) })
    if (pendingCards(trailId).length) setPending(trailId, change(pendingCards(trailId)))
  }

  const undoLog = (trailId: string, cardId: string) => changeCards(trailId, (l) => undoCard(l, cardId))
  const unlog = (trailId: string, cardId: string) => changeCards(trailId, (l) => removeCard(l, cardId))

  function declinePrompt(): void {
    const p = prompt.value
    if (!p) return
    const m = todayMarks()
    setMarks({ ...m, declined: [...new Set([...m.declined, p.trailId])] })
    prompt.value = null
  }

  // ===== Treino =====
  function start(trailId: string): void {
    if (active.value) throw new Error('Já há um treino em andamento')
    const now = Date.now()
    setActive({ id: newTrainingId(), trailId, realStart: now, cards: pendingCards(trailId), lastActivity: now })
    setPending(trailId, [])
    prompt.value = null
  }

  /** Encerra o treino aberto (de outra trilha) e começa o desta. */
  async function switchTo(trailId: string): Promise<void> {
    if (active.value?.trailId === trailId) return
    if (active.value) await finish()
    if (!active.value) start(trailId)
  }

  /**
   * Grava sessão + totais (mês e ano) numa transação. Se a sessão já existe, não escreve nada,
   * exceto promover uma "perdida" (backfill) para a sessão real: troca o registro, preserva
   * `journalId`/`mood` e ajusta os totais (missed -1, novo status +1, minutos etc.).
   */
  async function writeSession(f: Fs, rec: SessionRecord): Promise<{ rec: SessionRecord; written: boolean }> {
    const { doc, runTransaction, increment } = f.fs
    const sRef = doc(f.db, 'users', f.uid, 'sessions', rec.id)
    const [month, year] = statsKeys(rec)
    return runTransaction(f.db, async (tx: Transaction) => {
      const snap = await tx.get(sRef)
      let next = rec
      let delta = statsDelta(rec)
      if (snap.exists()) {
        const stored = snap.data() as SessionRecord
        if (stored.status !== 'missed' || rec.status === 'missed') return { rec: stored, written: false }
        next = { ...rec, journalId: stored.journalId, mood: stored.mood }
        delta = { ...delta, missed: -1 }
      }
      tx.set(sRef, next)
      const nested = nestStatsDelta(delta, increment)
      for (const k of [month, year]) tx.set(doc(f.db, 'users', f.uid, 'stats', k), nested, { merge: true })
      return { rec: next, written: true }
    })
  }

  function buildRecord(a: ActiveTraining, end: number): SessionRecord {
    return {
      id: a.id,
      eventId: null,
      date: getLocalDayISO(new Date(a.realStart)),
      trailId: a.trailId,
      instrument: useTrailsStore().trails.find((t) => t.id === a.trailId)?.instrument ?? null,
      plannedStart: a.realStart,
      plannedEnd: end,
      realStart: a.realStart,
      realEnd: end,
      status: 'done',
      minutes: Math.round((end - a.realStart) / 60000),
      cardCount: a.cards.length,
      cardIds: a.cards.map((c) => c.cardId),
      cards: a.cards,
      mood: null,
      journalId: null,
    }
  }

  /** `endMs` só para quem informa a hora de término (treino esquecido); nunca no futuro. */
  async function finish(endMs?: number): Promise<SessionRecord | null> {
    const a = active.value
    if (!a) return null
    const now = Date.now()
    const end = Math.max(a.realStart, Math.min(endMs ?? now, now))
    const f = await getFs()
    // Outro toque encerrou enquanto carregava
    if (active.value?.id !== a.id) return null
    if (end - a.realStart < MIN_TRAINING_MS) {
      setActive(null)
      // Curto demais para contar: o que foi marcado volta a esperar o próximo treino
      setPending(a.trailId, a.cards)
      useUndo().notify('Menos de 1 min: o treino não foi salvo', {
        label: 'Continuar treinando',
        run: () => {
          if (active.value) return
          setActive(a)
          setPending(a.trailId, [])
        },
      })
      return null
    }
    if (!f) {
      // Sem conta não há onde gravar: encerra o treino local para não ficar preso e avisa
      setActive(null)
      throw new Error('Entre na sua conta para salvar o treino')
    }
    const rec = buildRecord(a, end)
    pushOutbox(f.uid, { op: 'write', record: rec })
    setActive(null)
    await flush()
    await refreshDay(rec.date)
    reportPending(f.uid, rec.id)
    return rec
  }

  // ===== Registrar, corrigir e excluir =====
  async function fsForTraining(start?: Date, end?: Date): Promise<Fs> {
    const invalid = start && end ? validateTimes(start, end, new Date()) : null
    if (invalid) throw new Error(invalid)
    const f = await getFs()
    if (!f) throw new Error('Entre na sua conta para salvar o treino')
    return f
  }

  /** Treino que já aconteceu. `eventId` nulo: a fila escolhe o horário do dia, se houver. */
  async function registerTraining(input: {
    trailId: string
    eventId: string | null
    start: Date
    end: Date
    cards: LoggedCard[]
    planned?: { start: Date; end: Date }
  }): Promise<SessionRecord> {
    const f = await fsForTraining(input.start, input.end)
    const end = input.end.getTime()
    const rec: SessionRecord = {
      ...buildRecord({ id: newTrainingId(), trailId: input.trailId, realStart: input.start.getTime(), cards: input.cards, lastActivity: end }, end),
      eventId: input.eventId,
      ...(input.planned && { plannedStart: input.planned.start.getTime(), plannedEnd: input.planned.end.getTime() }),
    }
    pushOutbox(f.uid, { op: 'write', record: rec })
    if (rec.date === getLocalDayISO(new Date())) setPending(input.trailId, [])
    await flush()
    await refreshDay(rec.date)
    reportPending(f.uid, rec.id)
    return rec
  }

  async function editTraining(id: string, patch: { start: Date; end: Date; cards: LoggedCard[] }): Promise<SessionRecord> {
    const f = await fsForTraining(patch.start, patch.end)
    const realStart = patch.start.getTime()
    const realEnd = patch.end.getTime()
    const change = (r: SessionRecord): SessionRecord => ({
      ...r,
      realStart,
      realEnd,
      minutes: Math.round((realEnd - realStart) / 60000),
      cards: patch.cards,
      cardIds: patch.cards.map((c) => c.cardId),
      cardCount: patch.cards.length,
    })
    // Sai da fila o que der; o que sobrar (sem rede) é corrigido ali mesmo
    await flush()
    for (const item of readOutbox(f.uid)) {
      if (item.op !== 'write' || item.record.id !== id) continue
      const next = change(item.record)
      dropOutbox(item)
      pushOutbox(f.uid, { op: 'write', record: next })
      revision.value++
      await flush()
      await refreshDay(next.date)
      return next
    }
    const { doc, runTransaction, increment } = f.fs
    const ref = doc(f.db, 'users', f.uid, 'sessions', id)
    const next = await runTransaction(f.db, async (tx: Transaction) => {
      const snap = await tx.get(ref)
      if (!snap.exists()) throw new Error('Treino não encontrado')
      const prev = snap.data() as SessionRecord
      const rec = change(prev)
      tx.set(ref, rec)
      const delta = nestStatsDelta(statsChange(prev, rec), increment)
      for (const k of statsKeys(prev)) tx.set(doc(f.db, 'users', f.uid, 'stats', k), delta, { merge: true })
      return rec
    })
    pushOutbox(f.uid, { op: 'event', recordId: id, date: next.date })
    revision.value++
    await flush()
    await refreshDay(next.date)
    return next
  }

  /** Avisa o que ficou só no aparelho: sem isto, a falha de envio passaria em silêncio. */
  function reportPending(uid: string, recordId: string): void {
    const mine = readOutbox(uid).filter((i) => (i.op === 'write' && i.record.id === recordId) || (i.op === 'event' && i.recordId === recordId))
    if (!mine.length) return
    const retry = { label: 'Tentar agora', run: () => { void flush().then(() => reportPending(uid, recordId)) } }
    if (mine.some((i) => i.op === 'write')) useUndo().notify('Sem conexão: o treino ficou guardado no aparelho', retry)
    else useUndo().notify('Treino salvo. O Google Agenda ainda não foi atualizado', retry)
  }

  /** Apaga o treino e devolve como desfazer (`null` se não havia o que apagar). */
  async function deleteTraining(id: string): Promise<(() => Promise<void>) | null> {
    const f = await fsForTraining()
    await flush()
    let queued: SessionRecord | null = null
    for (const item of readOutbox(f.uid)) {
      if (item.op === 'write' && item.record.id === id) queued = item.record
      else if (!(item.op === 'event' && item.recordId === id)) continue
      dropOutbox(item)
    }
    if (pendingJournal.value?.id === id) pendingJournal.value = null
    // Nunca chegou a ser gravado: sair da fila basta
    if (queued) {
      const back = queued
      revision.value++
      await refreshDay(back.date)
      return () => restoreTraining(back)
    }
    const { doc, runTransaction, increment } = f.fs
    const ref = doc(f.db, 'users', f.uid, 'sessions', id)
    const rec = await runTransaction(f.db, async (tx: Transaction) => {
      const snap = await tx.get(ref)
      if (!snap.exists()) return null
      const prev = snap.data() as SessionRecord
      const noteRef = prev.journalId ? doc(f.db, 'users', f.uid, 'journal', prev.journalId) : null
      const note = noteRef ? await tx.get(noteRef) : null
      tx.delete(ref)
      const delta = nestStatsDelta(statsChange(prev, null), increment)
      for (const k of statsKeys(prev)) tx.set(doc(f.db, 'users', f.uid, 'stats', k), delta, { merge: true })
      applyMood(f, tx, prev, null)
      // A anotação fica no diário, sem vínculo
      if (noteRef && note?.exists()) tx.set(noteRef, { sessionId: null }, { merge: true })
      return prev
    })
    if (!rec) return null
    const eventId = eventIdOf(rec)
    if (eventId && rec.trailId) {
      if (rec.eventId === rec.id) pushOutbox(f.uid, { op: 'remove', eventId })
      else {
        pushOutbox(f.uid, { op: 'restore', eventId, trailId: rec.trailId, start: rec.plannedStart, end: rec.plannedEnd })
        if (rec.plannedEnd < Date.now()) await writeSession(f, missedRecord(eventId, rec.trailId, rec.plannedStart, rec.plannedEnd))
      }
    }
    revision.value++
    await flush()
    await refreshDay(rec.date)
    return () => restoreTraining(rec)
  }

  async function restoreTraining(prev: SessionRecord): Promise<void> {
    const f = await fsForTraining()
    // O Google não reaproveita o id de um evento excluído: o treino "extra" volta com id novo
    const extra = prev.eventId === prev.id
    const rec: SessionRecord = extra ? { ...prev, id: newTrainingId(), eventId: null } : prev
    pushOutbox(f.uid, { op: 'write', record: rec })
    await flush()
    if (rec.journalId) {
      const { doc, runTransaction } = f.fs
      const noteRef = doc(f.db, 'users', f.uid, 'journal', rec.journalId)
      await runTransaction(f.db, async (tx: Transaction) => {
        if (!(await tx.get(noteRef)).exists()) return
        applyMood(f, tx, { ...rec, mood: null }, rec.mood)
        tx.set(noteRef, { sessionId: rec.id }, { merge: true })
      })
    }
    revision.value++
    await refreshDay(rec.date)
    reportPending(f.uid, rec.id)
  }

  // ===== Fila de envio =====
  async function getRecord(f: Fs, id: string): Promise<SessionRecord | null> {
    const snap = await f.fs.getDoc(f.fs.doc(f.db, 'users', f.uid, 'sessions', id))
    return snap.exists() ? (snap.data() as SessionRecord) : null
  }

  async function patchRecord(f: Fs, id: string, patch: Partial<SessionRecord>): Promise<void> {
    await f.fs.runTransaction(f.db, async (tx: Transaction) => {
      tx.set(f.fs.doc(f.db, 'users', f.uid, 'sessions', id), patch, { merge: true })
    })
    revision.value++
  }

  /** O "Perdido" de um horário que um treino passou a cumprir sai dos totais. */
  async function dropMissed(f: Fs, eventId: string): Promise<void> {
    const { doc, runTransaction, increment } = f.fs
    const ref = doc(f.db, 'users', f.uid, 'sessions', eventId)
    await runTransaction(f.db, async (tx: Transaction) => {
      const snap = await tx.get(ref)
      if (!snap.exists() || (snap.data() as SessionRecord).status !== 'missed') return
      tx.delete(ref)
      for (const k of statsKeys(snap.data() as SessionRecord)) {
        tx.set(doc(f.db, 'users', f.uid, 'stats', k), nestStatsDelta({ missed: -1 }, increment), { merge: true })
      }
    })
    revision.value++
  }

  function trainingCalendar(uid: string): TrainingCalendar | null {
    const cal = useCalendarStore()
    if (cal.tokenState !== 'connected' || !cal.trailCalendarId) return null
    // A conta pode trocar no meio do envio: nada da anterior vai para a agenda da nova
    const mine = async () => {
      if ((await getFs())?.uid !== uid) throw new Error('A conta mudou durante o envio')
    }
    return {
      eventsOn: async (date) => { await mine(); return cal.listTrailEventsBetween(startOfDay(parseISO(date)), endOfDay(parseISO(date))) },
      get: async (id) => { await mine(); return cal.getTrailEvent(id) },
      create: async (input) => { await mine(); await cal.createTrailEvent(input) },
      patch: async (ev, patch) => { await mine(); await cal.patchTrailEvent(ev, patch) },
      remove: async (ev) => { await mine(); await cal.removeTrailEvent(ev) },
    }
  }

  /** Envia o que estiver na fila. Nunca rejeita: o que falhar fica para a próxima. */
  async function flush(): Promise<void> {
    const f = await getFs()
    if (!f) return
    const trailOf = (id: string) => useTrailsStore().trails.find((t) => t.id === id)
    try {
      await flushOutbox({
        uid: f.uid,
        calendar: trainingCalendar(f.uid),
        write: (rec) => writeSession(f, rec),
        record: (id) => getRecord(f, id),
        recordsOn: (date) => sessionsForRange(date, date),
        patchRecord: (id, patch) => patchRecord(f, id, patch),
        dropMissed: (eventId) => dropMissed(f, eventId),
        trailName: (id) => trailOf(id)?.name ?? 'Treino',
        linkFor: (id) => trailLink(appUrl(), id),
        written: (rec) => {
          pendingJournal.value = rec.journalId ? null : rec
          revision.value++
        },
      })
    } catch (err) {
      console.warn('Envio do treino adiado', err)
    }
  }

  /** Logout: nada da conta anterior (treino aberto, marcados, anotação pendente, última abertura) passa para a próxima. */
  function resetForLogout(): void {
    setActive(null)
    setMarks(null)
    prompt.value = null
    pendingJournal.value = null
    dayTotal.value = null
    try { localStorage.removeItem(LAST_OPEN_KEY) } catch { /* ignora */ }
  }

  function lastOpen(): number | null {
    try {
      const n = Number(localStorage.getItem(LAST_OPEN_KEY))
      return Number.isFinite(n) && n > 0 ? n : null
    } catch {
      return null
    }
  }

  /** Registra as perdidas desde a última abertura. `null` = não deu para ler (sem conta, sem agenda da trilha ou sem acesso ao Google). */
  async function backfillMissed(): Promise<number | null> {
    const now = new Date()
    const f = await getFs()
    if (!f) return null
    const cal = useCalendarStore()
    if (!cal.trailCalendarId) return null
    const last = lastOpen()
    const markOpen = () => { try { localStorage.setItem(LAST_OPEN_KEY, String(now.getTime())) } catch { /* ignora */ } }
    if (last === null) { markOpen(); return 0 }
    const from = new Date(Math.max(last, now.getTime() - BACKFILL_DAYS * DAY_MS))
    const events = await cal.listTrailEventsBetween(from, now)
    if (events === null) return null
    const { collection, query, where, getDocs } = f.fs
    const snap = await getDocs(
      query(collection(f.db, 'users', f.uid, 'sessions'), where('date', '>=', getLocalDayISO(from))),
    )
    const records = [
      ...snap.docs.map((d) => d.data() as SessionRecord),
      ...readOutbox(f.uid).flatMap((i) => (i.op === 'write' ? [i.record] : [])),
    ]
    const existing = new Set([...snap.docs.map((d) => d.id), ...records.flatMap((r) => eventIdOf(r) ?? [])])
    const missed = missedToBackfill(events, existing, now)
    let written = 0
    for (const rec of missed) {
      if ((await writeSession(f, rec)).written) written++
    }
    markOpen()
    return written
  }

  /** Uma vez por conta: os horários futuros ganham o link da trilha. `null` = não deu para ler. */
  async function queueMissingLinks(): Promise<number | null> {
    const f = await getFs()
    if (!f) return null
    const key = `${LINKS_KEY}:${f.uid}`
    if (localStorage.getItem(key)) return 0
    const now = new Date()
    const events = await useCalendarStore().listTrailEventsBetween(now, new Date(now.getTime() + LINK_DAYS * DAY_MS))
    if (events === null) return null
    // Série: um pedido só, no evento-mestre
    const missing = new Map<string, string>()
    for (const e of events) {
      if (e.editable && !e.extra && e.trailId && !hasAppBlock(e.description)) missing.set(e.recurringEventId ?? e.id, e.trailId)
    }
    for (const [eventId, trailId] of missing) pushOutbox(f.uid, { op: 'link', eventId, trailId })
    localStorage.setItem(key, '1')
    return missing.size
  }

  function entryFrom(id: string, input: { sessionId: string | null; text: string; mood: number | null }, s: SessionRecord | null, prev: JournalEntry | null, nowMs: number): JournalEntry {
    return {
      id,
      sessionId: input.sessionId,
      trailId: s?.trailId ?? prev?.trailId ?? null,
      instrument: s?.instrument ?? prev?.instrument ?? null,
      date: s?.date ?? prev?.date ?? getLocalDayISO(new Date(nowMs)),
      text: input.text,
      mood: input.mood,
      createdAt: prev?.createdAt ?? nowMs,
      updatedAt: nowMs,
    }
  }

  /** Aplica a variação de humor nos totais do mês e do ano da sessão. */
  function applyMood(f: Fs, tx: Transaction, s: SessionRecord, next: number | null): void {
    const d = moodDelta(s.mood, next)
    if (d.moodSum === 0 && d.moodCount === 0) return
    const { doc, increment } = f.fs
    for (const k of statsKeys(s)) {
      tx.set(doc(f.db, 'users', f.uid, 'stats', k), { moodSum: increment(d.moodSum), moodCount: increment(d.moodCount) }, { merge: true })
    }
  }

  async function saveJournal(input: { sessionId: string | null; text: string; mood: number | null; id?: string }): Promise<JournalEntry> {
    const f = await getFs()
    if (!f) throw new Error('Entre na sua conta para salvar o diário')
    const { doc, runTransaction } = f.fs
    const sessRef = (sid: string) => doc(f.db, 'users', f.uid, 'sessions', sid)
    const entry = await runTransaction(f.db, async (tx: Transaction) => {
      const sSnap = input.sessionId ? await tx.get(sessRef(input.sessionId)) : null
      const sess = sSnap?.exists() ? (sSnap.data() as SessionRecord) : null
      // uma anotação por sessão: se a sessão já tem dona, atualiza a existente
      const id = sess?.journalId ?? input.id ?? crypto.randomUUID()
      const jRef = doc(f.db, 'users', f.uid, 'journal', id)
      const jSnap = await tx.get(jRef)
      const prev = jSnap.exists() ? (jSnap.data() as JournalEntry) : null
      const oldId = prev?.sessionId && prev.sessionId !== input.sessionId ? prev.sessionId : null
      const oldSnap = oldId ? await tx.get(sessRef(oldId)) : null
      const e = entryFrom(id, input, sess, prev, Date.now())
      tx.set(jRef, e)
      if (sess && input.sessionId) {
        applyMood(f, tx, sess, input.mood)
        tx.set(sessRef(input.sessionId), { journalId: id, mood: input.mood }, { merge: true })
      }
      if (oldId && oldSnap?.exists()) {
        const old = oldSnap.data() as SessionRecord
        if (old.journalId === id) {
          applyMood(f, tx, old, null)
          tx.set(sessRef(oldId), { journalId: null, mood: null }, { merge: true })
        }
      }
      return e
    })
    if (pendingJournal.value && pendingJournal.value.id === input.sessionId) pendingJournal.value = null
    return entry
  }

  async function deleteJournal(id: string): Promise<JournalEntry> {
    const f = await getFs()
    if (!f) throw new Error('Entre na sua conta para editar o diário')
    const { doc, runTransaction } = f.fs
    const jRef = doc(f.db, 'users', f.uid, 'journal', id)
    return runTransaction(f.db, async (tx: Transaction) => {
      const jSnap = await tx.get(jRef)
      if (!jSnap.exists()) throw new Error('Anotação não encontrada')
      const entry = jSnap.data() as JournalEntry
      const sRef = entry.sessionId ? doc(f.db, 'users', f.uid, 'sessions', entry.sessionId) : null
      const sSnap = sRef ? await tx.get(sRef) : null
      tx.delete(jRef)
      if (sRef && sSnap?.exists()) {
        const s = sSnap.data() as SessionRecord
        if (s.journalId === entry.id) {
          applyMood(f, tx, s, null)
          tx.set(sRef, { journalId: null, mood: null }, { merge: true })
        }
      }
      return entry
    })
  }

  /** Uma página (50) do diário por data desc; `next` é o id do último item (null = acabou). */
  async function loadJournal(cursor: string | null = null): Promise<{ items: JournalEntry[]; next: string | null }> {
    const f = await getFs()
    if (!f) return { items: [], next: null }
    const { doc, getDoc, collection, query, orderBy, limit, startAfter, getDocs } = f.fs
    const coll = collection(f.db, 'users', f.uid, 'journal')
    const after = cursor ? await getDoc(doc(f.db, 'users', f.uid, 'journal', cursor)) : null
    const q: Query = after?.exists()
      ? query(coll, orderBy('date', 'desc'), startAfter(after), limit(JOURNAL_PAGE + 1))
      : query(coll, orderBy('date', 'desc'), limit(JOURNAL_PAGE + 1))
    const snap: QuerySnapshot = await getDocs(q)
    const items = snap.docs.slice(0, JOURNAL_PAGE).map((d) => d.data() as JournalEntry)
    const more = snap.docs.length > JOURNAL_PAGE
    return { items, next: more ? items[items.length - 1]!.id : null }
  }

  async function sessionsForRange(from: string, to: string): Promise<SessionRecord[]> {
    const f = await getFs()
    if (!f) return []
    const { collection, query, where, orderBy, getDocs } = f.fs
    const snap = await getDocs(
      query(collection(f.db, 'users', f.uid, 'sessions'), where('date', '>=', from), where('date', '<=', to), orderBy('date', 'asc')),
    )
    const stored = snap.docs.map((d) => d.data() as SessionRecord)
    const ids = new Set(stored.map((r) => r.id))
    const queued = readOutbox(f.uid).flatMap((i) =>
      i.op === 'write' && !ids.has(i.record.id) && i.record.date >= from && i.record.date <= to ? [i.record] : [])
    return [...stored, ...queued]
  }

  return { active, pendingJournal, prompt, revision, pendingCards, logCard, undoLog, unlog, declinePrompt, start, switchTo, finish, queueMissingLinks, todaySeconds, refreshDay, registerTraining, editTraining, deleteTraining, flush, resetForLogout, backfillMissed, saveJournal, deleteJournal, loadJournal, sessionsForRange }
})
