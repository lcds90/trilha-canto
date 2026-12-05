import { STAGE_IDS } from '@/lib/playlistImport'
import type { VideoTimestamp } from '@/types'

/** Lógica pura do YouTube (sem rede): capítulos, data da cota, TTL e sugestões diárias. */

export const QUOTA_CAP = 9000
export const META_TTL_DAYS = 30
export const STATUS_TTL_DAYS = 7
export const MIN_SUGGESTION_SECS = 60
export const MAX_SUGGESTION_SECS = 1800
export const DEFAULT_PER_STAGE = 3
export const MIN_PER_STAGE = 1
export const MAX_PER_STAGE = 10

/** Sugestões por etapa configuradas pelo admin, sempre entre 1 e 10. */
export function clampPerStage(n: unknown): number {
  const v = Math.round(Number(n))
  return Number.isFinite(v) ? Math.min(MAX_PER_STAGE, Math.max(MIN_PER_STAGE, v)) : DEFAULT_PER_STAGE
}

export interface CandidateVideo {
  videoId: string
  title: string
  channel: string
  channelId: string
  duration: number
  embeddable: boolean
}

export interface SuggestedVideo {
  videoId: string
  title: string
  channel: string
  duration: number
  reason: string
}

const TIME_RE = /^\s*[[(]?((?:\d{1,2}:)?\d{1,2}:\d{2})[\])]?\s*[-–—:|]?\s*(.+?)\s*$/

function toSecs(t: string): number {
  return t.split(':').map(Number).reduce((acc, p) => acc * 60 + p, 0)
}

/** Capítulos da descrição (`0:00 Título`): exige ≥ 2, começando em 0 e crescentes. */
export function parseChapters(description: string): VideoTimestamp[] {
  const out: VideoTimestamp[] = []
  for (const line of description.split(/\r?\n/)) {
    const m = line.match(TIME_RE)
    if (m) out.push({ id: `ch-${toSecs(m[1]!)}`, t: toSecs(m[1]!), label: m[2]! })
  }
  if (out.length < 2 || out[0]!.t !== 0) return []
  for (let i = 1; i < out.length; i++) if (out[i]!.t <= out[i - 1]!.t) return []
  return out
}

/** Dia da cota do YouTube (zera à meia-noite do Pacífico), `YYYY-MM-DD`. */
export function quotaDay(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

export function isFresh(checkedAt: number, ttlDays: number, now: number = Date.now()): boolean {
  return now - checkedAt < ttlDays * 86400000
}

export function pickCandidates(videos: CandidateVideo[], recentIds: Set<string>): CandidateVideo[] {
  return videos.filter(v =>
    v.embeddable && v.duration >= MIN_SUGGESTION_SECS && v.duration <= MAX_SUGGESTION_SECS && !recentIds.has(v.videoId))
}

/** Valida a resposta crua da IA contra os candidatos reais. */
export function sanitizeDaily(raw: unknown, candidates: CandidateVideo[], perStage = DEFAULT_PER_STAGE): Record<string, SuggestedVideo[]> {
  const byId = new Map(candidates.map(c => [c.videoId, c]))
  const used = new Set<string>()
  const out: Record<string, SuggestedVideo[]> = {}
  const sections = (raw as { sections?: unknown })?.sections
  if (!Array.isArray(sections)) return out
  for (const s of sections as { stageId?: unknown; videos?: unknown }[]) {
    const stageId = typeof s?.stageId === 'string' ? s.stageId : ''
    if (!(STAGE_IDS as readonly string[]).includes(stageId) || !Array.isArray(s.videos)) continue
    const list = out[stageId] ?? []
    for (const v of s.videos as { videoId?: unknown; reason?: unknown }[]) {
      if (list.length >= perStage) break
      const c = typeof v?.videoId === 'string' ? byId.get(v.videoId) : undefined
      if (!c || used.has(c.videoId)) continue
      used.add(c.videoId)
      list.push({ videoId: c.videoId, title: c.title, channel: c.channel, duration: c.duration, reason: typeof v.reason === 'string' ? v.reason : '' })
    }
    if (list.length) out[stageId] = list
  }
  return out
}

/**
 * Sugestões sem IA (Gemini indisponível): por etapa, alterna entre os canais dela
 * pegando os uploads mais recentes; até `perStage` por etapa, sem repetir entre etapas.
 * `candidates` deve vir na ordem dos uploads (mais recente primeiro em cada canal).
 */
export function fallbackDaily(
  candidates: CandidateVideo[],
  stages: { id: string; channelIds: string[] }[],
  perStage = DEFAULT_PER_STAGE,
): Record<string, SuggestedVideo[]> {
  const used = new Set<string>()
  const out: Record<string, SuggestedVideo[]> = {}
  for (const s of stages) {
    const queues = s.channelIds.map(ch => candidates.filter(c => c.channelId === ch))
    const list: SuggestedVideo[] = []
    for (let round = 0; list.length < perStage && queues.some(q => q.length > round); round++) {
      for (const q of queues) {
        const c = q[round]
        if (!c || used.has(c.videoId) || list.length >= perStage) continue
        used.add(c.videoId)
        list.push({ videoId: c.videoId, title: c.title, channel: c.channel, duration: c.duration, reason: 'Novo no canal' })
      }
    }
    if (list.length) out[s.id] = list
  }
  return out
}
