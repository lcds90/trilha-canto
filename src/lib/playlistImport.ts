import { extractYouTubeId } from '@/lib/media'
import type { MediaItem, RoadmapNode } from '@/types'

/**
 * Lógica pura da importação de playlist do YouTube (sem rede):
 * parse do link, duração ISO 8601, duplicados, validação da resposta da IA,
 * fallback sem IA e montagem dos exercícios a adicionar.
 */

export const STAGE_IDS = ['respiracao', 'aquecimento-corporal', 'aquecimento-vocal', 'vocalizes', 'pratica'] as const
export const DEFAULT_STAGE = 'pratica'
export const MAX_VIDEOS = 200

export interface PlaylistVideo {
  videoId: string
  title: string
  channel: string
  duration: number
}

export type ImportRole = 'video' | 'reference'

export interface ImportItem {
  videoId: string
  role: ImportRole
  selected: boolean
  /** Já existe na rotina: vem desmarcado. */
  existing: boolean
}

export interface ImportGroup {
  stageId: string
  name: string
  items: ImportItem[]
}

/** Resposta crua da IA (não confiável: validada em `normalizeGroups`). */
export interface RawGroup {
  stageId?: string
  name?: string
  items?: { videoId?: string; role?: string }[]
}

export function parsePlaylistId(url: string): string | null {
  const m = url.trim().match(/[?&]list=([\w-]+)/)
  return m?.[1] ?? null
}

export function parseIsoDuration(iso: string): number {
  const m = iso.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/)
  if (!m) return 0
  const [, d, h, min, s] = m.map(x => Number(x) || 0)
  return d! * 86400 + h! * 3600 + min! * 60 + s!
}

export function existingVideoIds(nodes: RoadmapNode[]): Set<string> {
  const ids = new Set<string>()
  for (const n of nodes)
    for (const e of n.exercises) {
      for (const url of [...(e.media ?? []).map(m => m.url), ...(e.videos ?? []).map(m => m.url), e.videoUrl]) {
        const id = extractYouTubeId(url)
        if (id) ids.add(id)
      }
    }
  return ids
}

function item(videoId: string, role: ImportRole, existing: Set<string>): ImportItem {
  const dup = existing.has(videoId)
  return { videoId, role, selected: !dup, existing: dup }
}

export function normalizeGroups(
  raw: RawGroup[],
  videos: PlaylistVideo[],
  existing: Set<string>,
  opts: { rename: boolean },
): ImportGroup[] {
  const byId = new Map(videos.map(v => [v.videoId, v]))
  const used = new Set<string>()
  const groups: ImportGroup[] = []

  for (const g of raw) {
    const items: ImportItem[] = []
    for (const it of g.items ?? []) {
      const id = it.videoId
      if (!id || !byId.has(id) || used.has(id)) continue
      used.add(id)
      items.push(item(id, it.role === 'reference' ? 'reference' : 'video', existing))
    }
    if (!items.length) continue
    const stageId = (STAGE_IDS as readonly string[]).includes(g.stageId ?? '') ? g.stageId! : DEFAULT_STAGE
    const title = byId.get(items[0]!.videoId)!.title
    const name = opts.rename && g.name?.trim() ? g.name.trim() : title
    groups.push({ stageId, name, items })
  }

  const missing = videos.filter(v => !used.has(v.videoId))
  return [...groups, ...fallbackGroups(missing, existing)]
}

export function fallbackGroups(videos: PlaylistVideo[], existing: Set<string>): ImportGroup[] {
  return videos.map(v => ({ stageId: DEFAULT_STAGE, name: v.title, items: [item(v.videoId, 'video', existing)] }))
}

export function buildExercises(
  groups: ImportGroup[],
  videos: PlaylistVideo[],
): { stageId: string; name: string; media: MediaItem[] }[] {
  const byId = new Map(videos.map(v => [v.videoId, v]))
  const base = Date.now()
  let seq = 0
  const out: { stageId: string; name: string; media: MediaItem[] }[] = []

  for (const g of groups) {
    const chosen = g.items.filter(i => i.selected && byId.has(i.videoId))
    if (!chosen.length) continue
    // Sem vídeo principal (desmarcado ou já na rotina): a primeira referência assume
    const hasVideo = chosen.some(i => i.role === 'video')
    const media = chosen.map((i, idx): MediaItem => {
      const v = byId.get(i.videoId)!
      return {
        id: `media-${base}-${seq++}`,
        type: i.role === 'video' || (!hasVideo && idx === 0) ? 'video' : 'reference',
        url: `https://www.youtube.com/watch?v=${v.videoId}`,
        title: v.title,
        duration: v.duration || undefined,
      }
    })
    out.push({ stageId: g.stageId, name: g.name.trim() || media[0]!.title!, media })
  }
  return out
}

// ============ HISTÓRICO (atualizar playlist importada) ============

export interface ImportedPlaylist { id: string; title: string; importedAt: number }
const HISTORY_KEY = 'yt:playlists'

export function loadPlaylistHistory(): ImportedPlaylist[] {
  try {
    const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]')
    return Array.isArray(raw) ? raw.filter(p => p && typeof p.id === 'string') : []
  } catch { return [] }
}

/** Registra a playlist importada (mais recente primeiro, máx. 10). */
export function rememberPlaylist(list: ImportedPlaylist[], entry: ImportedPlaylist): ImportedPlaylist[] {
  return [entry, ...list.filter(p => p.id !== entry.id)].slice(0, 10)
}

export function savePlaylistHistory(list: ImportedPlaylist[]): void {
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(list)) } catch { /* cheio */ }
}
