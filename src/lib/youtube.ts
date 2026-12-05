import { MAX_VIDEOS, parseIsoDuration, type PlaylistVideo } from '@/lib/playlistImport'

/**
 * Leitura de playlists pela YouTube Data API v3 (cota gratuita).
 * A chave vai no bundle: restrinja-a por referrer HTTP e à YouTube Data API no Google Cloud.
 */

const API = 'https://www.googleapis.com/youtube/v3'
const KEY = import.meta.env.YOUTUBE_API_KEY as string | undefined

export const hasYouTubeKey = Boolean(KEY)

interface ApiError { error?: { code?: number; message?: string; errors?: { reason?: string }[] } }

async function get<T>(path: string, params: Record<string, string>): Promise<T> {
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
    if (reason.includes('quota') || reason === 'rateLimitExceeded')
      throw new Error('A cota diária do YouTube acabou. Tente de novo amanhã.')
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
