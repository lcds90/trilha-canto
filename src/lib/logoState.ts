import { format, isSameDay } from 'date-fns'
import { INSTRUMENTS, type AgendaEvent, type Trail } from '@/types'
import { currentSlot, nextSlot } from '@/lib/schedule'
import type { LogoIconId } from '@/lib/logoArt'

/** Janela em que o próximo ícone vai chegando: 10 min antes do início do horário. */
export const APPROACH_MS = 600_000

export interface LogoState {
  current: LogoIconId
  incoming: LogoIconId | null
  /** 0..1; a partir de 0.5 o `incoming` fica na frente. */
  progress: number
  label: string | null
}

/** Treino em andamento, visto pelo ícone. */
export interface LogoSession { eventId: string; trailId: string; plannedStart: number; plannedEnd: number }

export const BASE_LOGO_STATE: LogoState = { current: 'base', incoming: null, progress: 0, label: null }

export function frontIcon(s: LogoState): LogoIconId {
  return s.progress >= 0.5 && s.incoming ? s.incoming : s.current
}

interface Primary { start: number; end: number; eventId: string; trailId: string | null }

const hour = (ms: number) => {
  const d = new Date(ms)
  return format(d, d.getMinutes() ? 'HH:mm' : "H'h'")
}

export function resolveLogoState(input: {
  active: LogoSession | null
  events: AgendaEvent[]
  trails: Trail[]
  now: Date
}): LogoState {
  const { active, events, trails, now } = input
  const t = now.getTime()

  let primary: Primary | null = null
  if (active && t < active.plannedEnd) {
    primary = { start: active.plannedStart, end: active.plannedEnd, eventId: active.eventId, trailId: active.trailId || null }
  } else {
    const slot = currentSlot(events, now)
    if (slot) primary = { start: slot.start.getTime(), end: slot.end.getTime(), eventId: slot.id, trailId: slot.trailId }
    else {
      const next = nextSlot(events, now)
      if (next && isSameDay(next.start, now)) primary = { start: next.start.getTime(), end: next.end.getTime(), eventId: next.id, trailId: next.trailId }
    }
  }
  if (!primary) return BASE_LOGO_STATE

  const instrumentOf = (trailId: string | null) => trails.find((x) => x.id === trailId)?.instrument ?? null
  const iconOf = (trailId: string | null): LogoIconId => instrumentOf(trailId) ?? 'base'
  const nameOf = (trailId: string | null) => INSTRUMENTS.find((i) => i.id === instrumentOf(trailId))?.label ?? null

  // Sobreposição: o próximo começa antes do fim do atual
  const inc = events
    .filter((e) => e.editable && e.id !== primary.eventId && e.end.getTime() > t
      && e.start.getTime() > primary.start && e.start.getTime() < primary.end
      && t >= e.start.getTime() - APPROACH_MS)
    .sort((a, b) => a.start.getTime() - b.start.getTime())[0] ?? null

  const current = iconOf(primary.trailId)
  const curName = nameOf(primary.trailId)
  const started = primary.start <= t

  if (!inc) {
    const label = curName ? (started ? `Agora: ${curName}` : `Hoje às ${hour(primary.start)}: ${curName}`) : null
    return { current, incoming: null, progress: 0, label }
  }

  const incStart = inc.start.getTime()
  const progress = Math.min(1, Math.max(0, (t - (incStart - APPROACH_MS)) / APPROACH_MS))
  const incName = nameOf(inc.trailId)
  let label: string | null
  if (curName && incName) {
    label = t >= incStart
      ? `Agora: ${incName} · ${curName} até ${hour(primary.end)}`
      : `Agora: ${curName} · ${hour(incStart)}: ${incName}`
  } else if (incName) {
    label = t >= incStart ? `Agora: ${incName}` : `${hour(incStart)}: ${incName}`
  } else {
    label = curName ? `Agora: ${curName}` : null
  }
  return { current, incoming: iconOf(inc.trailId), progress, label }
}
