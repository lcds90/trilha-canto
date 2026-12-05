import { MAX_VIDEOS, parseIsoDuration, type PlaylistVideo } from '@/lib/playlistImport'
import { markExhausted, spend } from '@/lib/ytQuota'

/**
 * Leitura de playlists pela YouTube Data API v3 (cota gratuita).
 * A chave vai no bundle: restrinja-a por referrer HTTP e à YouTube Data API no Google Cloud.
 */

const API = 'https://www.googleapis.com/youtube/v3'
const KEY = import.meta.env.YOUTUBE_API_KEY as string | undefined

export const hasYouTubeKey = Boolean(KEY)

interface ApiError { error?: { code?: number; message?: string; errors?: { reason?: string }[] } }

/** Sem chave ou sem orçamento do dia: o chamador usa o fallback (oEmbed/iframe). */
export class QuotaUnavailable extends Error {
  constructor() { super('A cota diária do YouTube acabou. Tente de novo amanhã.') }
}

async function get<T>(path: string, params: Record<string, string>): Promise<T> {
  if (!KEY) throw new QuotaUnavailable()
  if (!(await spend(1))) throw new QuotaUnavailable()
  const qs = new URLSearchParams({ ...params, key: KEY ?? '' })
  let res: Response
  try {
    res = await fetch(`${API}/${path}?${qs}`)
  } catch {
    throw new Error('Sem conexão com o YouTube. Verifique a internet e tente de novo.')
  }
  const body = (await res.json().catch(() => ({}))) as T & ApiError
  if (!res.ok) {
    const reason = body.error?.errors?.[0]?.reason ?? ''
    if (res.status === 404 || reason === 'playlistNotFound')
      throw new Error('Playlist não encontrada. Ela precisa ser pública ou não listada.')
    if (reason.includes('quota') || reason === 'rateLimitExceeded') {
      await markExhausted()
      throw new QuotaUnavailable()
    }
    throw new Error('O YouTube recusou a leitura da playlist. Verifique a chave da API.')
  }
  return body
}

interface ItemsPage {
  nextPageToken?: string
  pageInfo?: { totalResults?: number }
  items?: { contentDetails?: { videoId?: string } }[]
}
interface VideosPage {
  items?: { id: string; snippet?: { title?: string; channelTitle?: string }; contentDetails?: { duration?: string } }[]
}

/** Lê até `MAX_VIDEOS` vídeos da playlist; privados/removidos são ignorados. */
export async function fetchPlaylist(playlistId: string): Promise<{ videos: PlaylistVideo[]; total: number }> {
  if (!KEY) throw new Error('Importação não configurada: falta YOUTUBE_API_KEY.')

  const ids: string[] = []
  let total = 0
  let pageToken = ''
  do {
    const page = await get<ItemsPage>('playlistItems', {
      part: 'contentDetails', playlistId, maxResults: '50', ...(pageToken ? { pageToken } : {}),
    })
    total = page.pageInfo?.totalResults ?? total
    for (const it of page.items ?? []) {
      const id = it.contentDetails?.videoId
      if (id && !ids.includes(id)) ids.push(id)
    }
    pageToken = page.nextPageToken ?? ''
  } while (pageToken && ids.length < MAX_VIDEOS)

  const wanted = ids.slice(0, MAX_VIDEOS)
  const found = new Map<string, PlaylistVideo>()
  for (let i = 0; i < wanted.length; i += 50) {
    const page = await get<VideosPage>('videos', { part: 'snippet,contentDetails', id: wanted.slice(i, i + 50).join(',') })
    for (const v of page.items ?? []) {
      found.set(v.id, {
        videoId: v.id,
        title: v.snippet?.title ?? v.id,
        channel: v.snippet?.channelTitle ?? '',
        duration: parseIsoDuration(v.contentDetails?.duration ?? ''),
      })
    }
  }
  const videos = wanted.map(id => found.get(id)).filter((v): v is PlaylistVideo => !!v)
  return { videos, total: Math.max(total, ids.length) }
}

// ============ VÍDEOS, CANAIS ============

export interface YtVideo {
  videoId: string
  title: string
  channel: string
  channelId: string
  duration: number
  thumb: string
  embeddable: boolean
  status: 'ok' | 'private' | 'removed'
  description: string
}

interface FullVideosPage {
  items?: {
    id: string
    snippet?: { title?: string; channelTitle?: string; channelId?: string; description?: string; thumbnails?: Record<string, { url?: string }> }
    contentDetails?: { duration?: string }
    status?: { embeddable?: boolean; privacyStatus?: string; uploadStatus?: string }
  }[]
}

/** Metadados em lotes de 50 (1 unidade por lote). Ids não devolvidos = removidos. */
export async function getVideos(ids: string[]): Promise<YtVideo[]> {
  const out: YtVideo[] = []
  const uniq = [...new Set(ids)]
  for (let i = 0; i < uniq.length; i += 50) {
    const chunk = uniq.slice(i, i + 50)
    const page = await get<FullVideosPage>('videos', { part: 'snippet,contentDetails,status', id: chunk.join(',') })
    const got = new Map((page.items ?? []).map(v => [v.id, v]))
    for (const id of chunk) {
      const v = got.get(id)
      if (!v) {
        out.push({ videoId: id, title: '', channel: '', channelId: '', duration: 0, thumb: '', embeddable: false, status: 'removed', description: '' })
        continue
      }
      const th = v.snippet?.thumbnails ?? {}
      out.push({
        videoId: id,
        title: v.snippet?.title ?? id,
        channel: v.snippet?.channelTitle ?? '',
        channelId: v.snippet?.channelId ?? '',
        duration: parseIsoDuration(v.contentDetails?.duration ?? ''),
        thumb: th.medium?.url ?? th.default?.url ?? `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
        embeddable: v.status?.embeddable !== false,
        status: v.status?.privacyStatus === 'private' ? 'private' : 'ok',
        description: v.snippet?.description ?? '',
      })
    }
  }
  return out
}

/** Últimos uploads do canal pela playlist de uploads (UU…), 1 unidade. */
export async function getChannelUploads(channelId: string, max = 15): Promise<string[]> {
  const page = await get<ItemsPage>('playlistItems', {
    part: 'contentDetails', playlistId: `UU${channelId.slice(2)}`, maxResults: String(Math.min(max, 50)),
  })
  return (page.items ?? []).map(it => it.contentDetails?.videoId).filter((id): id is string => !!id)
}

interface ChannelsPage { items?: { id: string; snippet?: { title?: string; thumbnails?: Record<string, { url?: string }> } }[] }

/** Aceita UC…, /channel/UC…, @handle ou URL com @handle (1 unidade). */
export async function resolveChannel(input: string): Promise<{ channelId: string; title: string; thumb: string }> {
  const s = input.trim()
  const id = s.match(/(UC[\w-]{22})/)?.[1]
  const handle = id ? null : s.match(/@([\w.-]+)/)?.[1] ?? (/^[\w.-]+$/.test(s) ? s : null)
  if (!id && !handle) throw new Error('Link de canal não reconhecido. Use o link do canal ou o @handle.')
  const page = await get<ChannelsPage>('channels', { part: 'snippet', ...(id ? { id } : { forHandle: `@${handle}` }) })
  const c = page.items?.[0]
  if (!c) throw new Error('Canal não encontrado.')
  const th = c.snippet?.thumbnails ?? {}
  return { channelId: c.id, title: c.snippet?.title ?? c.id, thumb: th.default?.url ?? th.medium?.url ?? '' }
}
