import { doc, getDoc, setDoc } from 'firebase/firestore'
import { auth, db } from '@/lib/firebase'
import { getVideos, hasYouTubeKey, type YtVideo } from '@/lib/youtube'
import { isFresh, META_TTL_DAYS, parseChapters, STATUS_TTL_DAYS } from '@/lib/ytPure'
import type { VideoTimestamp } from '@/types'

/**
 * Metadados de vídeos com cache em camadas para economizar cota:
 * localStorage → Firestore (`ytVideos/{id}`, compartilhado) → Data API → oEmbed (sem cota).
 */

export type VideoStatus = 'ok' | 'private' | 'removed' | 'blocked'

export interface VideoMeta {
  videoId: string
  title: string
  channel: string
  duration?: number
  thumb: string
  embeddable: boolean
  status: VideoStatus
  chapters: VideoTimestamp[]
  checkedAt: number
  source: 'api' | 'oembed' | 'player'
}

const LS = (id: string) => `yt:meta:${id}`

/** Leitura síncrona só do cache local (ex.: montar prompt da IA). */
export function peekVideoMeta(id: string): VideoMeta | null {
  try {
    const raw = localStorage.getItem(LS(id))
    return raw ? (JSON.parse(raw) as VideoMeta) : null
  } catch { return null }
}

function saveLocal(m: VideoMeta) {
  try { localStorage.setItem(LS(m.videoId), JSON.stringify(m)) } catch { /* cheio */ }
}

async function saveShared(m: VideoMeta) {
  saveLocal(m)
  if (auth.currentUser) await setDoc(doc(db, 'ytVideos', m.videoId), m).catch(() => {})
}

async function readShared(id: string): Promise<VideoMeta | null> {
  if (!auth.currentUser) return null
  try {
    const snap = await getDoc(doc(db, 'ytVideos', id))
    return snap.exists() ? (snap.data() as VideoMeta) : null
  } catch { return null }
}

function fromApi(v: YtVideo): VideoMeta {
  return {
    videoId: v.videoId, title: v.title, channel: v.channel, duration: v.duration || undefined,
    thumb: v.thumb || `https://i.ytimg.com/vi/${v.videoId}/mqdefault.jpg`,
    embeddable: v.embeddable, status: v.status === 'ok' && !v.embeddable ? 'blocked' : v.status,
    chapters: parseChapters(v.description), checkedAt: Date.now(), source: 'api',
  }
}

/** oEmbed: título/canal/capa sem chave e sem cota. 401 = não incorporável, 404 = removido/privado. */
async function oembed(id: string, prev: VideoMeta | null): Promise<VideoMeta | null> {
  try {
    const res = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}&format=json`)
    const base: VideoMeta = {
      videoId: id, title: prev?.title ?? '', channel: prev?.channel ?? '', duration: prev?.duration,
      thumb: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`, embeddable: true, status: 'ok',
      chapters: prev?.chapters ?? [], checkedAt: Date.now(), source: 'oembed',
    }
    if (res.status === 401 || res.status === 403) return { ...base, embeddable: false, status: 'blocked' }
    if (res.status === 404 || res.status === 400) return { ...base, embeddable: false, status: 'removed' }
    if (!res.ok) return null
    const j = (await res.json()) as { title?: string; author_name?: string; thumbnail_url?: string }
    return { ...base, title: j.title ?? base.title, channel: j.author_name ?? base.channel, thumb: j.thumbnail_url ?? base.thumb }
  } catch { return null }
}

const fresh = (m: VideoMeta | null, ttl: number): m is VideoMeta => !!m && isFresh(m.checkedAt, ttl)

/** Metadados de um vídeo, gastando cota só quando nenhum cache serve. */
export async function getVideoMeta(id: string): Promise<VideoMeta | null> {
  const local = peekVideoMeta(id)
  if (fresh(local, META_TTL_DAYS) && local.title) return local
  const shared = await readShared(id)
  if (fresh(shared, META_TTL_DAYS) && shared.title) { saveLocal(shared); return shared }
  if (hasYouTubeKey) {
    try {
      const [v] = await getVideos([id])
      if (v) { const m = fromApi(v); await saveShared(m); return m }
    } catch { /* cota/ rede: fallback */ }
  }
  const o = await oembed(id, shared ?? local)
  if (o) await saveShared(o)
  return o ?? shared ?? local
}

/** Checa a saúde de vários vídeos: só os com status vencido (7 dias) vão à rede, em lote. */
export async function checkVideos(ids: string[]): Promise<Map<string, VideoMeta>> {
  const out = new Map<string, VideoMeta>()
  const stale: string[] = []
  for (const id of new Set(ids)) {
    const m = peekVideoMeta(id)
    if (fresh(m, STATUS_TTL_DAYS)) out.set(id, m)
    else stale.push(id)
  }
  const pending: string[] = []
  for (const id of stale) {
    const s = await readShared(id)
    if (fresh(s, STATUS_TTL_DAYS)) { saveLocal(s); out.set(id, s) } else pending.push(id)
  }
  if (!pending.length) return out
  if (hasYouTubeKey) {
    try {
      for (const v of await getVideos(pending)) {
        const m = fromApi(v)
        await saveShared(m)
        out.set(m.videoId, m)
      }
      return out
    } catch { /* fallback abaixo */ }
  }
  for (const id of pending) {
    const o = await oembed(id, peekVideoMeta(id))
    if (o) { await saveShared(o); out.set(id, o) }
  }
  return out
}

/** O player aprendeu algo (duração real, erro de reprodução): grava no cache. */
export async function reportPlayerMeta(id: string, patch: { duration?: number; status?: 'blocked' | 'removed' }): Promise<void> {
  const prev = peekVideoMeta(id)
  if (patch.duration && prev?.duration === Math.round(patch.duration) && !patch.status) return
  const m: VideoMeta = {
    videoId: id, title: prev?.title ?? '', channel: prev?.channel ?? '',
    thumb: prev?.thumb ?? `https://i.ytimg.com/vi/${id}/mqdefault.jpg`, chapters: prev?.chapters ?? [],
    embeddable: patch.status ? false : (prev?.embeddable ?? true),
    status: patch.status ?? prev?.status ?? 'ok',
    duration: patch.duration ? Math.round(patch.duration) : prev?.duration,
    checkedAt: patch.status ? Date.now() : (prev?.checkedAt ?? Date.now()),
    source: prev?.source ?? 'player',
  }
  await saveShared(m)
}
