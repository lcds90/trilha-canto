import { collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, orderBy, limit, query, runTransaction, setDoc, type Unsubscribe } from 'firebase/firestore'
import { auth, db } from '@/lib/firebase'
import { pickDailyVideos } from '@/lib/ai'
import { getChannelUploads, getVideos, hasYouTubeKey } from '@/lib/youtube'
import { fallbackDaily, pickCandidates, quotaDay, sanitizeDaily, type CandidateVideo, type SuggestedVideo } from '@/lib/ytPure'
import { getSettings, type Channel } from '@/lib/ytCuration'
import { useAIUsageStore } from '@/stores/aiUsage'
import { filterCandidates, type LibraryVideo } from '@/lib/libraryPure'
import { recordSuggestions } from '@/lib/ytLibrary'

/**
 * Sugestões diárias por etapa (`ytDaily/{dia}`), geradas uma vez por dia para TODOS:
 * o primeiro cliente do dia faz o claim por transação, lê os uploads dos canais curados
 * e pede ao Gemini a escolha. Os demais só leem — zero cota.
 */

export type DailySections = Record<string, SuggestedVideo[]>

interface DailyDoc {
  status: 'building' | 'ready'
  claimedBy: string
  claimedAt: number
  sections?: DailySections
  builtAt?: number
  /** canais/etapas usados na geração: mudou a curadoria, regera */
  channelsSig?: string
}

export interface DailyView {
  day: string
  sections: DailySections
  /** true quando hoje ainda não está pronto e mostramos o último dia disponível */
  stale: boolean
}

const CLAIM_TIMEOUT = 5 * 60 * 1000
const UPLOADS_PER_CHANNEL = 15

/** Observa as sugestões de hoje; sem hoje pronto, entrega o último dia pronto (stale). */
export function watchDaily(cb: (d: DailyView | null) => void): Unsubscribe {
  const today = quotaDay()
  return onSnapshot(doc(db, 'ytDaily', today), async snap => {
    const d = snap.data() as DailyDoc | undefined
    if (d?.status === 'ready' && d.sections) return cb({ day: today, sections: d.sections, stale: false })
    try {
      const prev = await getDocs(query(collection(db, 'ytDaily'), orderBy('builtAt', 'desc'), limit(3)))
      const p = prev.docs.find(x => (x.data() as DailyDoc).status === 'ready' && x.id !== today) ?? prev.docs.find(x => (x.data() as DailyDoc).sections)
      cb(p ? { day: p.id, sections: (p.data() as DailyDoc).sections ?? {}, stale: true } : null)
    } catch { cb(null) }
  }, () => cb(null))
}

async function claim(day: string, force: boolean): Promise<boolean> {
  const uid = auth.currentUser?.uid
  if (!uid) return false
  const ref = doc(db, 'ytDaily', day)
  return runTransaction(db, async tx => {
    const snap = await tx.get(ref)
    const d = snap.data() as DailyDoc | undefined
    const free = !d || (d.status === 'building' && Date.now() - d.claimedAt > CLAIM_TIMEOUT) || (force && d.status === 'ready')
    if (!free) return false
    tx.set(ref, { ...d, status: 'building', claimedBy: uid, claimedAt: Date.now() })
    return true
  })
}

async function recentIds(day: string): Promise<Set<string>> {
  const ids = new Set<string>()
  const snap = await getDocs(query(collection(db, 'ytDaily'), orderBy('builtAt', 'desc'), limit(8)))
  for (const d of snap.docs) {
    if (d.id === day) continue
    for (const list of Object.values((d.data() as DailyDoc).sections ?? {})) for (const v of list) ids.add(v.videoId)
  }
  return ids
}

/**
 * Gera as sugestões de hoje se ninguém gerou ainda. Silenciosa em qualquer falha
 * (sem chave, sem cota, sem IA): a UI continua mostrando o último dia pronto.
 */
export async function ensureDaily(
  stages: { id: string; title: string }[],
  channels: Channel[],
  force = false,
  /** histórico da biblioteca e vídeos já na rotina: evitam repetir sugestões */
  ctx: { lib: Record<string, LibraryVideo>; inRoutine: Set<string> } = { lib: {}, inRoutine: new Set() },
): Promise<'built' | 'skipped' | 'failed'> {
  const active = channels.filter(c => c.active && c.sections.length)
  if (!hasYouTubeKey || !auth.currentUser || !active.length) return 'skipped'
  const day = quotaDay()
  const { perStage } = await getSettings()
  const sig = `n${perStage}|` + active.map(c => `${c.channelId}:${[...c.sections].sort().join('+')}`).sort().join(',')
  let regen = force
  if (!force) {
    const cur = (await getDoc(doc(db, 'ytDaily', day)).catch(() => null))?.data() as DailyDoc | undefined
    if (cur?.status === 'building' && Date.now() - cur.claimedAt <= CLAIM_TIMEOUT) return 'skipped'
    const usable = cur?.status === 'ready' && Object.keys(cur.sections ?? {}).length > 0
    if (usable && cur.channelsSig === sig) return 'skipped'
    regen = !!cur
  }
  const aiUsage = useAIUsageStore()
  if (!(await claim(day, regen).catch(() => false))) return 'skipped'

  const ref = doc(db, 'ytDaily', day)
  try {
    const ids: string[] = []
    for (const c of active) {
      try { ids.push(...(await getChannelUploads(c.channelId, UPLOADS_PER_CHANNEL))) } catch { /* canal sem uploads */ }
    }
    const videos = await getVideos(ids)
    const all: CandidateVideo[] = videos
      .filter(v => v.status === 'ok')
      .map(v => ({ videoId: v.videoId, title: v.title, channel: v.channel, channelId: v.channelId, duration: v.duration, embeddable: v.embeddable }))
    const candidates = pickCandidates(filterCandidates(all, ctx.lib, ctx.inRoutine, Date.now()), await recentIds(day))
    if (!candidates.length) throw new Error('sem candidatos')

    const stageChannels = stages.map(s => ({
      id: s.id, title: s.title, channelIds: active.filter(c => c.sections.includes(s.id)).map(c => c.channelId),
    })).filter(s => s.channelIds.length)
    // Gemini escolhe; sem IA (cota, App Check, erro) caem os uploads mais recentes de cada etapa
    let sections: DailySections = {}
    if (aiUsage.canCall) {
      try {
        aiUsage.recordCall()
        sections = sanitizeDaily(await pickDailyVideos(candidates, stageChannels, perStage), candidates, perStage)
      } catch (err) {
        console.warn('Sugestões diárias sem IA:', err)
      }
    }
    if (!Object.keys(sections).length) sections = fallbackDaily(candidates, stageChannels, perStage)
    if (!Object.keys(sections).length) throw new Error('sem sugestões')
    await setDoc(ref, { status: 'ready', claimedBy: auth.currentUser.uid, claimedAt: Date.now(), builtAt: Date.now(), sections, channelsSig: sig } satisfies DailyDoc)
    await recordSuggestions(sections, ctx.lib).catch(err => console.warn('Biblioteca não atualizada:', err))
    return 'built'
  } catch (err) {
    console.warn('Falha ao gerar sugestões diárias:', err)
    // Libera o claim para outro cliente tentar; mantém um 'ready' anterior se for regeneração
    const cur = (await getDoc(ref).catch(() => null))?.data() as DailyDoc | undefined
    if (cur?.sections) await setDoc(ref, { ...cur, status: 'ready' }).catch(() => {})
    else await deleteDoc(ref).catch(() => {})
    return 'failed'
  }
}
