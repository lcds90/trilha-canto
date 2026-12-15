import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { DayRecord, DayCards, Instrument, TunerDayStats } from '@/types'

const STORAGE_KEY = 'trilha-canto-streak'
const TUNER_KEY = 'trilha-canto-tuner-stats'
const EAR_KEY = 'trilha-canto-ear-stats'
/** Pausa sem novos acertos antes de gravar na nuvem (agrupa a sessão em poucas escritas). */
export const TUNER_FLUSH_MS = 30_000
/** Dias de estatística do afinador mantidos. */
export const TUNER_RETENTION_DAYS = 365
import { DEFAULT_EAR_PROGRESS, mergeEarProgress, type EarProgress } from '@/lib/intervals'
import { getLocalDayISO as getTodayISO, getLocalDayISO } from '@/lib/date'

function getDaysDiff(date1: string, date2: string): number {
  const d1 = new Date(date1).getTime()
  const d2 = new Date(date2).getTime()
  return Math.round((d2 - d1) / (1000 * 60 * 60 * 24))
}

/** Dias mantendo o detalhe dos cards; os mais antigos guardam só etapas e tempo. */
export const CARDS_RETENTION_DAYS = 90

/** Remove `cards` dos registros com mais de CARDS_RETENTION_DAYS dias (muta e devolve). */
export function pruneCards(history: DayRecord[], today: string = getTodayISO()): DayRecord[] {
  for (const r of history) if (r.cards && getDaysDiff(r.date, today) >= CARDS_RETENTION_DAYS) delete r.cards
  return history
}

/**
 * Destaques por nota: mais acertadas (mais acertos) e com dificuldade (mais erros,
 * desempate pela menor taxa de acerto). Só notas com erro entram em "dificuldade".
 */
export function noteHighlights(byNote: Record<string, { h: number; m: number }>, top = 3): { best: string[]; hard: string[] } {
  const entries = Object.entries(byNote)
  const best = entries.filter(([, v]) => v.h > 0).sort((a, b) => b[1].h - a[1].h || a[1].m - b[1].m).map(([n]) => n).slice(0, top)
  const rate = (v: { h: number; m: number }) => v.h / (v.h + v.m)
  const hard = entries.filter(([, v]) => v.m > 0).sort((a, b) => b[1].m - a[1].m || rate(a[1]) - rate(b[1])).map(([n]) => n).slice(0, top)
  return { best, hard }
}

/** Soma as estatísticas por nota de vários dias. */
export function sumByNote(days: (TunerDayStats | undefined)[]): Record<string, { h: number; m: number }> {
  const out: Record<string, { h: number; m: number }> = {}
  for (const d of days) for (const [n, v] of Object.entries(d?.byNote ?? {})) {
    const cur = out[n] ?? { h: 0, m: 0 }
    out[n] = { h: cur.h + v.h, m: cur.m + v.m }
  }
  return out
}

export const useStreakStore = defineStore('streak', () => {

  // ============ PERSISTÊNCIA ============
  function loadHistory(): DayRecord[] {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) {
        return JSON.parse(stored)
      }
    } catch (e) {
      console.error('Failed to parse streak history', e)
    }
    return []
  }

  const history = ref<DayRecord[]>(loadHistory())

  // ============ ESTATÍSTICA DO AFINADOR ============
  // Fica fora de `history`: não conta a ofensiva e grava só o dia alterado (campo próprio no documento).
  function loadTuner(): Record<string, TunerDayStats> {
    try {
      return JSON.parse(localStorage.getItem(TUNER_KEY) ?? '{}') ?? {}
    } catch {
      return {}
    }
  }
  const tunerStats = ref<Record<string, TunerDayStats>>(loadTuner())
  const tunerToday = computed<TunerDayStats | undefined>(() => tunerStats.value[getTodayISO()])
  const dirtyTunerDays = new Set<string>()
  let tunerFlushTimer: ReturnType<typeof setTimeout> | null = null

  function addTunerStats(delta: { notes?: number; rounds?: number; hit?: string; miss?: string }): void {
    const today = getTodayISO()
    const cur = tunerStats.value[today] ?? { notes: 0, rounds: 0 }
    const next: TunerDayStats = { notes: cur.notes + (delta.notes ?? 0), rounds: cur.rounds + (delta.rounds ?? 0) }
    const byNote = { ...(cur.byNote ?? {}) }
    for (const [n, k] of [[delta.hit, 'h'], [delta.miss, 'm']] as const) {
      if (!n) continue
      const v = byNote[n] ?? { h: 0, m: 0 }
      byNote[n] = { ...v, [k]: v[k] + 1 }
    }
    if (Object.keys(byNote).length) next.byNote = byNote
    tunerStats.value = { ...tunerStats.value, [today]: next }
    for (const d of Object.keys(tunerStats.value)) {
      if (getDaysDiff(d, today) >= TUNER_RETENTION_DAYS) delete tunerStats.value[d]
    }
    try { localStorage.setItem(TUNER_KEY, JSON.stringify(tunerStats.value)) } catch { /* indisponível */ }
    dirtyTunerDays.add(today)
    if (tunerFlushTimer) clearTimeout(tunerFlushTimer)
    tunerFlushTimer = setTimeout(() => void flushTunerStats(), TUNER_FLUSH_MS)
  }

  /** Grava na nuvem só os dias alterados (merge no mapa `tunerStats`): 1 escrita pequena por lote. */
  async function flushTunerStats(): Promise<void> {
    if (tunerFlushTimer) { clearTimeout(tunerFlushTimer); tunerFlushTimer = null }
    if (dirtyTunerDays.size === 0) return
    const { auth, db } = await import('@/lib/firebase')
    const { doc, setDoc } = await import('firebase/firestore')
    if (!auth.currentUser) return
    const patch: Record<string, TunerDayStats> = {}
    for (const d of dirtyTunerDays) if (tunerStats.value[d]) patch[d] = tunerStats.value[d]!
    dirtyTunerDays.clear()
    try {
      await setDoc(doc(db, 'users', auth.currentUser.uid), { tunerStats: patch }, { merge: true })
    } catch (err) {
      console.error('Failed to save tuner stats to cloud', err)
    }
  }

  // ============ TREINO DE INTERVALOS (earStats) ============
  // Mesmo padrão do afinador: local imediato, nuvem em lote (campo `earStats` em users/{uid}).
  function loadEar(): EarProgress {
    try {
      const raw = JSON.parse(localStorage.getItem(EAR_KEY) ?? 'null') as EarProgress | null
      return raw ? mergeEarProgress(DEFAULT_EAR_PROGRESS, raw) : { ...DEFAULT_EAR_PROGRESS, unlocked: [...DEFAULT_EAR_PROGRESS.unlocked], directions: [...DEFAULT_EAR_PROGRESS.directions] }
    } catch {
      return { ...DEFAULT_EAR_PROGRESS, unlocked: [...DEFAULT_EAR_PROGRESS.unlocked], directions: [...DEFAULT_EAR_PROGRESS.directions] }
    }
  }
  const earStats = ref<EarProgress>(loadEar())
  let earDirty = false
  let earFlushTimer: ReturnType<typeof setTimeout> | null = null

  function setEarProgress(p: EarProgress): void {
    earStats.value = p
    try { localStorage.setItem(EAR_KEY, JSON.stringify(p)) } catch { /* indisponível */ }
    earDirty = true
    if (earFlushTimer) clearTimeout(earFlushTimer)
    earFlushTimer = setTimeout(() => void flushEarStats(), TUNER_FLUSH_MS)
  }

  async function flushEarStats(): Promise<void> {
    if (earFlushTimer) { clearTimeout(earFlushTimer); earFlushTimer = null }
    if (!earDirty) return
    const { auth, db } = await import('@/lib/firebase')
    const { doc, setDoc } = await import('firebase/firestore')
    if (!auth.currentUser) return
    earDirty = false
    try {
      await setDoc(doc(db, 'users', auth.currentUser.uid), { earStats: earStats.value }, { merge: true })
    } catch (err) {
      console.error('Failed to save ear stats to cloud', err)
    }
  }

  async function syncFromCloud() {
    const { auth, db } = await import('@/lib/firebase')
    const { doc, getDoc } = await import('firebase/firestore')
    if (!auth.currentUser) return
    const docRef = doc(db, 'users', auth.currentUser.uid)
    try {
      const snapshot = await getDoc(docRef)
      // Afinador: mantém o maior valor por dia entre nuvem e aparelho
      const cloudTuner = (snapshot.exists() && snapshot.data().tunerStats) as Record<string, TunerDayStats> | undefined
      if (cloudTuner) {
        const merged = { ...tunerStats.value }
        for (const [d, v] of Object.entries(cloudTuner)) {
          const l = merged[d]
          if (!l) { merged[d] = v; continue }
          const byNote = { ...(v.byNote ?? {}) }
          for (const [n, lv] of Object.entries(l.byNote ?? {})) {
            const cv = byNote[n]
            byNote[n] = cv ? { h: Math.max(cv.h, lv.h), m: Math.max(cv.m, lv.m) } : lv
          }
          merged[d] = { notes: Math.max(l.notes, v.notes), rounds: Math.max(l.rounds, v.rounds), ...(Object.keys(byNote).length ? { byNote } : {}) }
        }
        tunerStats.value = merged
        localStorage.setItem(TUNER_KEY, JSON.stringify(merged))
      }
      const cloudEar = (snapshot.exists() && snapshot.data().earStats) as EarProgress | undefined
      if (cloudEar) {
        earStats.value = mergeEarProgress(earStats.value, cloudEar)
        localStorage.setItem(EAR_KEY, JSON.stringify(earStats.value))
      }
      if (snapshot.exists() && snapshot.data().streak) {
        // Mescla em vez de sobrescrever: dias registrados localmente antes do
        // login (ex.: etapa concluída com o auth ainda carregando) não se perdem.
        const cloud: DayRecord[] = snapshot.data().streak
        const cloudDates = new Set(cloud.map(d => d.date))
        const localOnly = history.value.filter(d => !cloudDates.has(d.date))
        history.value = [...cloud, ...localOnly].sort((a, b) => a.date.localeCompare(b.date))
        localStorage.setItem(STORAGE_KEY, JSON.stringify(history.value))
        if (localOnly.length > 0) await saveToCloud()
      } else {
        await saveToCloud()
      }
    } catch (err) {
      console.error('Failed to sync streak from cloud', err)
    }
  }

  async function saveToCloud() {
    const { auth, db } = await import('@/lib/firebase')
    const { doc, setDoc } = await import('firebase/firestore')
    if (!auth.currentUser) return
    const docRef = doc(db, 'users', auth.currentUser.uid)
    try {
      await setDoc(docRef, { streak: history.value }, { merge: true })
    } catch (err) {
      console.error('Failed to save streak to cloud', err)
    }
  }

  function saveHistory(): void {
    pruneCards(history.value)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history.value))
    saveToCloud()
  }

  // ============ GETTERS ============
  const currentStreak = computed<number>(() => {
    if (history.value.length === 0) return 0
    const sorted = [...history.value].sort((a, b) => b.date.localeCompare(a.date))
    const today = getTodayISO()
    const diffToToday = getDaysDiff(sorted[0]!.date, today)
    
    if (diffToToday > 1) return 0
    
    let streak = 1
    for (let i = 0; i < sorted.length - 1; i++) {
      if (getDaysDiff(sorted[i + 1]!.date, sorted[i]!.date) === 1) {
        streak++
      } else {
        break
      }
    }
    return streak
  })

  const longestStreak = computed<number>(() => {
    if (history.value.length === 0) return 0
    const sorted = [...history.value].sort((a, b) => a.date.localeCompare(b.date))
    let max = 1
    let current = 1
    for (let i = 0; i < sorted.length - 1; i++) {
      if (getDaysDiff(sorted[i]!.date, sorted[i + 1]!.date) === 1) {
        current++
        if (current > max) max = current
      } else {
        current = 1
      }
    }
    return max
  })

  const todayRecord = computed<DayRecord | undefined>(() => {
    const today = getTodayISO()
    return history.value.find(d => d.date === today)
  })

  const last30Days = computed<Array<{ date: string; practiced: boolean }>>(() => {
    const days = []
    const today = new Date()
    for (let i = 29; i >= 0; i--) {
      const d = new Date(today)
      d.setDate(today.getDate() - i)
      const iso = getLocalDayISO(d)
      const practiced = history.value.some(record => record.date === iso)
      days.push({ date: iso, practiced })
    }
    return days
  })

  // ============ ACTIONS ============
  /** `totalDuration` nulo: o tempo treinado ainda não foi lido; fica o que já estava. */
  function recordPractice(completedNodes: string[], totalDuration: number | null, cards?: DayCards, instruments?: Instrument[]): void {
    const today = getTodayISO()
    const existing = history.value.find(d => d.date === today)
    if (existing) {
      existing.completedNodes = completedNodes
      if (totalDuration !== null) existing.totalDuration = totalDuration
      if (cards) existing.cards = cards
      existing.durationFromCards = true
      existing.real = true
      if (instruments) existing.instruments = [...new Set([...(existing.instruments ?? []), ...instruments])]
    } else {
      history.value.push({ date: today, completedNodes, totalDuration: totalDuration ?? 0, durationFromCards: true, real: true, ...(cards ? { cards } : {}), ...(instruments ? { instruments } : {}) })
    }
    history.value.sort((a, b) => a.date.localeCompare(b.date))
    saveHistory()
  }

  /** Regra da ofensiva: o dia conta com pelo menos 1 etapa concluída. */
  function syncToday(completedNodes: string[], totalDuration: number | null, cards?: DayCards, instruments?: Instrument[]): void {
    // Sem etapa concluída não grava (nem sobrescreve o registro do dia)
    if (completedNodes.length === 0) return
    recordPractice(completedNodes, totalDuration, cards, instruments)
  }

  /** Tempo treinado de um dia já registrado (treino encerrado, registrado, corrigido ou excluído). */
  function setDayDuration(date: string, seconds: number): void {
    const day = history.value.find(d => d.date === date)
    if (!day || (day.real && day.totalDuration === seconds)) return
    day.totalDuration = seconds
    day.durationFromCards = true
    day.real = true
    saveHistory()
  }

  return {
    history,
    currentStreak,
    longestStreak,
    todayRecord,
    last30Days,
    recordPractice,
    syncToday,
    setDayDuration,
    syncFromCloud,
    tunerStats,
    tunerToday,
    addTunerStats,
    flushTunerStats,
    earStats,
    setEarProgress,
    flushEarStats,
  }
})
