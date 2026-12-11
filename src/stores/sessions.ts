import { ref } from 'vue'
import { defineStore } from 'pinia'
import type { Firestore, Query, QueryDocumentSnapshot, QuerySnapshot, Transaction } from 'firebase/firestore'
import type { AgendaEvent, JournalEntry, SessionRecord, Trail } from '@/types'
import { classifySession, missedToBackfill, moodDelta, statsDelta, statsKeys } from '@/lib/sessions'
import { estimateMinutes } from '@/lib/schedule'
import { getLocalDayISO } from '@/lib/date'
import { useCalendarStore } from './calendar'
import { useTrailsStore } from './trails'

export const ACTIVE_KEY = 'trilha-musical-active-session:v1'
export const LAST_OPEN_KEY = 'trilha-musical-last-open:v1'
const JOURNAL_PAGE = 50
const BACKFILL_DAYS = 90
const DAY_MS = 86400000

export interface ActiveSession {
  eventId: string
  trailId: string
  plannedStart: number
  plannedEnd: number
  realStart: number
  extra: boolean
}

export type FinishReason = 'completed' | 'timeEnded' | 'manual'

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

function loadActive(): ActiveSession | null {
  try {
    const raw = localStorage.getItem(ACTIVE_KEY)
    return raw ? (JSON.parse(raw) as ActiveSession) : null
  } catch {
    return null
  }
}

function saveActive(a: ActiveSession | null): void {
  try {
    if (a) localStorage.setItem(ACTIVE_KEY, JSON.stringify(a))
    else localStorage.removeItem(ACTIVE_KEY)
  } catch { /* cota cheia ou storage indisponível */ }
}

interface Fs {
  db: Firestore
  uid: string
  fs: typeof import('firebase/firestore')
}

async function getFs(): Promise<Fs | null> {
  try {
    const { auth, db } = await import('@/lib/firebase')
    if (!auth.currentUser) return null
    const fs = await import('firebase/firestore')
    return { db, uid: auth.currentUser.uid, fs }
  } catch {
    return null
  }
}

export const useSessionsStore = defineStore('sessions', () => {
  const active = ref<ActiveSession | null>(loadActive())
  const pendingJournal = ref<SessionRecord | null>(null)

  function setActive(a: ActiveSession | null): void {
    active.value = a
    saveActive(a)
  }

  function start(ev: AgendaEvent): void {
    setActive({
      eventId: ev.id,
      trailId: ev.trailId ?? '',
      plannedStart: ev.start.getTime(),
      plannedEnd: ev.end.getTime(),
      realStart: Date.now(),
      extra: ev.extra,
    })
  }

  async function startExtra(trail: Trail): Promise<void> {
    const now = new Date()
    const end = new Date(now.getTime() + estimateMinutes(trail) * 60000)
    const ev = await useCalendarStore().createSlot({
      trailId: trail.id, title: trail.name, start: now, end, extra: true,
    })
    setActive({
      eventId: ev.id, trailId: trail.id, plannedStart: now.getTime(), plannedEnd: end.getTime(),
      realStart: Date.now(), extra: true,
    })
  }

  /** Grava sessão + totais (mês e ano) numa transação; se a sessão já existe, não escreve nada. */
  async function writeSession(f: Fs, rec: SessionRecord): Promise<SessionRecord> {
    const { doc, runTransaction, increment } = f.fs
    const sRef = doc(f.db, 'users', f.uid, 'sessions', rec.id)
    const [month, year] = statsKeys(rec)
    const nested = nestStatsDelta(statsDelta(rec), increment)
    return runTransaction(f.db, async (tx: Transaction) => {
      const snap = await tx.get(sRef)
      if (snap.exists()) return snap.data() as SessionRecord
      tx.set(sRef, rec)
      for (const k of [month, year]) tx.set(doc(f.db, 'users', f.uid, 'stats', k), nested, { merge: true })
      return rec
    })
  }

  function completedCardIds(trailId: string): string[] {
    const t = useTrailsStore().trails.find((x) => x.id === trailId)
    if (!t) return []
    return t.nodes.flatMap((n) => n.exercises.filter((e) => e.completed && !e.archived).map((e) => e.id))
  }

  async function finish(reason: FinishReason): Promise<SessionRecord | null> {
    const a = active.value
    if (!a) return null
    const realEnd = Date.now()
    const trail = useTrailsStore().trails.find((t) => t.id === a.trailId)
    const cardIds = completedCardIds(a.trailId)
    const rec: SessionRecord = {
      id: a.eventId,
      date: getLocalDayISO(new Date(a.plannedStart)),
      trailId: a.trailId || null,
      instrument: trail?.instrument ?? null,
      plannedStart: a.plannedStart,
      plannedEnd: a.plannedEnd,
      realStart: a.realStart,
      realEnd,
      status: classifySession({
        plannedStart: a.plannedStart, plannedEnd: a.plannedEnd, realStart: a.realStart, realEnd,
        trailCompleted: reason === 'completed', extra: a.extra,
      }),
      minutes: Math.max(0, Math.round((realEnd - a.realStart) / 60000)),
      cardCount: cardIds.length,
      cardIds,
      mood: null,
      journalId: null,
    }
    const f = await getFs()
    let saved = rec
    if (f) saved = await writeSession(f, rec)
    else console.warn('Sessão não gravada: sem usuário autenticado')

    if (a.extra) {
      const cal = useCalendarStore()
      const ev = cal.events.find((e) => e.id === a.eventId)
      if (ev) {
        try {
          await cal.moveSlot(ev, new Date(a.realStart), new Date(realEnd), 'one')
        } catch (err) {
          console.error('Falha ao ajustar o fim do evento extra', err)
        }
      }
    }
    pendingJournal.value = saved.journalId ? null : saved
    setActive(null)
    return saved
  }

  function lastOpen(): number | null {
    try {
      const n = Number(localStorage.getItem(LAST_OPEN_KEY))
      return Number.isFinite(n) && n > 0 ? n : null
    } catch {
      return null
    }
  }

  async function backfillMissed(): Promise<number> {
    const now = new Date()
    const f = await getFs()
    if (!f) return 0
    const last = lastOpen()
    const markOpen = () => { try { localStorage.setItem(LAST_OPEN_KEY, String(now.getTime())) } catch { /* ignora */ } }
    if (last === null) { markOpen(); return 0 }
    const from = new Date(Math.max(last, now.getTime() - BACKFILL_DAYS * DAY_MS))
    const events = await useCalendarStore().listTrailEventsBetween(from, now)
    const running = active.value?.eventId
    const { collection, query, where, getDocs } = f.fs
    const snap = await getDocs(
      query(collection(f.db, 'users', f.uid, 'sessions'), where('date', '>=', getLocalDayISO(from))),
    )
    const existing = new Set(snap.docs.map((d) => d.id))
    if (running) existing.add(running)
    const missed = missedToBackfill(events, existing, now)
    let written = 0
    for (const rec of missed) {
      const stored = await writeSession(f, rec)
      if (stored === rec) written++
    }
    markOpen()
    return written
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
    const id = input.id ?? crypto.randomUUID()
    const jRef = doc(f.db, 'users', f.uid, 'journal', id)
    const sessRef = (sid: string) => doc(f.db, 'users', f.uid, 'sessions', sid)
    const entry = await runTransaction(f.db, async (tx: Transaction) => {
      const jSnap = await tx.get(jRef)
      const prev = jSnap.exists() ? (jSnap.data() as JournalEntry) : null
      const sSnap = input.sessionId ? await tx.get(sessRef(input.sessionId)) : null
      const oldId = prev?.sessionId && prev.sessionId !== input.sessionId ? prev.sessionId : null
      const oldSnap = oldId ? await tx.get(sessRef(oldId)) : null
      const sess = sSnap?.exists() ? (sSnap.data() as SessionRecord) : null
      const e = entryFrom(id, input, sess, prev, Date.now())
      tx.set(jRef, e)
      if (sess && input.sessionId) {
        applyMood(f, tx, sess, input.mood)
        tx.set(sessRef(input.sessionId), { journalId: id, mood: input.mood }, { merge: true })
      }
      if (oldId && oldSnap?.exists()) {
        const old = oldSnap.data() as SessionRecord
        applyMood(f, tx, old, null)
        tx.set(sessRef(oldId), { journalId: null, mood: null }, { merge: true })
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
        applyMood(f, tx, s, null)
        tx.set(sRef, { journalId: null, mood: null }, { merge: true })
      }
      return entry
    })
  }

  async function loadJournal(): Promise<JournalEntry[]> {
    const f = await getFs()
    if (!f) return []
    const { collection, query, orderBy, limit, startAfter, getDocs } = f.fs
    const coll = collection(f.db, 'users', f.uid, 'journal')
    const out: JournalEntry[] = []
    let cursor: QueryDocumentSnapshot | null = null
    for (;;) {
      const q: Query = cursor
        ? query(coll, orderBy('date', 'desc'), startAfter(cursor), limit(JOURNAL_PAGE))
        : query(coll, orderBy('date', 'desc'), limit(JOURNAL_PAGE))
      const snap: QuerySnapshot = await getDocs(q)
      out.push(...snap.docs.map((d) => d.data() as JournalEntry))
      if (snap.docs.length < JOURNAL_PAGE) break
      cursor = snap.docs[snap.docs.length - 1]!
    }
    return out
  }

  async function sessionsForRange(from: string, to: string): Promise<SessionRecord[]> {
    const f = await getFs()
    if (!f) return []
    const { collection, query, where, orderBy, getDocs } = f.fs
    const snap = await getDocs(
      query(collection(f.db, 'users', f.uid, 'sessions'), where('date', '>=', from), where('date', '<=', to), orderBy('date', 'asc')),
    )
    return snap.docs.map((d) => d.data() as SessionRecord)
  }

  return { active, pendingJournal, start, startExtra, finish, backfillMissed, saveJournal, deleteJournal, loadJournal, sessionsForRange }
})
