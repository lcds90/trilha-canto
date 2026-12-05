import { doc, getDoc, increment, setDoc } from 'firebase/firestore'
import { auth, db } from '@/lib/firebase'
import { QUOTA_CAP, quotaDay } from '@/lib/ytPure'

/**
 * Orçamento compartilhado da YouTube Data API (`ytQuota/{dia do Pacífico}`).
 * A chave é única para todos os usuários: o contador fica no Firestore.
 * Sem login, usa só um contador local (conservador).
 */

let cache: { day: string; used: number } | null = null

function localKey(day: string) { return `yt:quota:${day}` }

async function read(day: string): Promise<number> {
  if (cache?.day === day) return cache.used
  let used = Number(localStorage.getItem(localKey(day)) ?? 0)
  if (auth.currentUser) {
    try {
      const snap = await getDoc(doc(db, 'ytQuota', day))
      used = Math.max(used, Number(snap.data()?.used ?? 0))
    } catch { /* offline: fica com o local */ }
  }
  cache = { day, used }
  return used
}

/** Reserva `units`; false quando passaria do teto do dia. */
export async function spend(units: number): Promise<boolean> {
  const day = quotaDay()
  const used = await read(day)
  if (used + units > QUOTA_CAP) return false
  cache = { day, used: used + units }
  localStorage.setItem(localKey(day), String(cache.used))
  if (auth.currentUser) {
    setDoc(doc(db, 'ytQuota', day), { used: increment(units) }, { merge: true }).catch(() => {})
  }
  return true
}

/** A API respondeu quotaExceeded: trava o dia para todos. */
export async function markExhausted(): Promise<void> {
  const day = quotaDay()
  cache = { day, used: 10000 }
  localStorage.setItem(localKey(day), '10000')
  if (auth.currentUser) await setDoc(doc(db, 'ytQuota', day), { used: 10000 }, { merge: true }).catch(() => {})
}

export async function quotaUsed(): Promise<number> {
  cache = null
  return read(quotaDay())
}
