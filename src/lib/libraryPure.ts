import type { CandidateVideo } from '@/lib/ytPure'

/** Biblioteca de vídeos por etapa (`ytLibrary/{videoId}`): modelo e lógica pura, sem rede. */

export type LibrarySource = 'curated' | 'community'
export type LibraryStatus = 'approved' | 'pending' | 'rejected'

export interface LibraryVideo {
  videoId: string
  title: string
  channel: string
  channelId?: string
  duration: number
  thumb?: string
  /** ids das etapas (STAGE_IDS), união de todas as origens */
  stages: string[]
  /** curated prevalece sobre community */
  source: LibrarySource
  status: LibraryStatus
  addedBy?: string
  timesSuggested: number
  lastSuggestedAt?: number
  createdAt: number
  /** base da sincronização incremental */
  updatedAt: number
  /** título + canal normalizados (ver `norm`) */
  searchText: string
}

/** Dias de carência antes de um vídeo poder ser sugerido de novo. */
export const RESUGGEST_DAYS = 30
const DAY_MS = 86400000

/** Normaliza para busca: sem acento, minúsculas, pontuação vira espaço. */
export function norm(s: string): string {
  return s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

export function buildSearchText(v: Pick<LibraryVideo, 'title' | 'channel'>): string {
  return norm(`${v.title} ${v.channel}`)
}

/** Aplica as mudanças vindas do Firestore ao cache local; o maior `updatedAt` vence. */
export function mergeLibrary(cache: Record<string, LibraryVideo>, changed: LibraryVideo[]): Record<string, LibraryVideo> {
  const out = { ...cache }
  for (const v of changed) {
    const cur = out[v.videoId]
    if (!cur || v.updatedAt >= cur.updatedAt) out[v.videoId] = v
  }
  return out
}

/** Entrada após o vídeo ser escolhido nas sugestões diárias de `stage`. */
export function mergeOnSuggest(
  prev: LibraryVideo | undefined,
  s: { videoId: string; title: string; channel: string; duration: number },
  stage: string,
  now: number,
): LibraryVideo {
  const stages = prev?.stages.includes(stage) ? prev.stages : [...(prev?.stages ?? []), stage]
  return {
    ...prev,
    videoId: s.videoId,
    title: s.title || prev?.title || '',
    channel: s.channel || prev?.channel || '',
    duration: s.duration || prev?.duration || 0,
    stages,
    source: 'curated',
    status: prev?.status === 'rejected' ? 'rejected' : 'approved',
    timesSuggested: (prev?.timesSuggested ?? 0) + 1,
    lastSuggestedAt: now,
    createdAt: prev?.createdAt ?? now,
    updatedAt: now,
    searchText: buildSearchText({ title: s.title || prev?.title || '', channel: s.channel || prev?.channel || '' }),
  }
}

/**
 * Candidatos para a IA: tira os que estão na rotina, os rejeitados e os sugeridos há menos de
 * `RESUGGEST_DAYS`; prioriza os nunca sugeridos e, depois, os menos sugeridos (ordenação estável).
 */
export function filterCandidates(
  all: CandidateVideo[],
  lib: Record<string, LibraryVideo>,
  inRoutine: Set<string>,
  now: number,
): CandidateVideo[] {
  const times = (id: string) => lib[id]?.timesSuggested ?? 0
  return all
    .filter(c => {
      if (inRoutine.has(c.videoId)) return false
      const e = lib[c.videoId]
      if (!e) return true
      if (e.status === 'rejected') return false
      return !(e.lastSuggestedAt && now - e.lastSuggestedAt < RESUGGEST_DAYS * DAY_MS)
    })
    .map((c, i) => ({ c, i }))
    .sort((a, b) => times(a.c.videoId) - times(b.c.videoId) || a.i - b.i)
    .map(x => x.c)
}
