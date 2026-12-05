import type { Exercise, MediaItem } from '@/types'

/** Extrai o id de um link do YouTube (watch, youtu.be, shorts, embed). */
export function extractYouTubeId(url: string | undefined | null): string | null {
  if (!url) return null
  const m = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/)
  return m?.[1] ?? null
}

/** Formata segundos como m:ss. */
export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Converte 'm:ss' (ou segundos) em segundos. */
export function parseTime(t: string): number {
  const parts = String(t || '0').trim().split(':').map(Number)
  if (parts.some(isNaN)) return 0
  return parts.reduce((acc, p) => acc * 60 + p, 0)
}

/** Vídeo principal do card (primeiro item de vídeo). */
export function mainVideo(ex: Exercise | null | undefined): MediaItem | null {
  if (!ex) return null
  const list = ex.media ?? []
  return list.find(m => m.type === 'video' && m.url) ?? null
}

/** Duração do card em segundos: vídeo principal (cards de vídeo) ou Cadência somada; null se nenhuma. */
export function cardDuration(ex: Exercise): number | null {
  if ((ex.kind ?? 'video') === 'video') {
    const d = mainVideo(ex)?.duration
    if (d && d > 0) return d
  }
  if (ex.cadence) return ex.cadence.seconds * ex.cadence.repetitions
  return null
}

/** Mídias extras (não-vídeo) de um card. */
export function extraMedia(ex: Exercise | null | undefined): MediaItem[] {
  return (ex?.media ?? []).filter(m => m.type !== 'video')
}

export const MEDIA_LABEL: Record<string, string> = {
  image: 'Imagem',
  audio: 'Áudio',
  pdf: 'PDF',
  reference: 'Link',
  video: 'Vídeo',
}
