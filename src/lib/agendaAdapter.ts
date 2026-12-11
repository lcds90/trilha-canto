import type { AgendaEvent } from '@/types'

/**
 * Ponte entre `AgendaEvent` e o evento da vue-cal v5 (único lugar, junto com
 * AgendaCalendar.vue, que conhece o formato da biblioteca).
 */
export interface VueCalRawEvent {
  id: string
  start: Date
  end: Date
  title: string
  class: string
  draggable: boolean
  resizable: boolean
  deletable: boolean
  /** Evento original, lido pelo slot de renderização do card. */
  agenda: AgendaEvent
}

export function toVueCalEvent(ev: AgendaEvent): VueCalRawEvent {
  return {
    id: `${ev.calendarId}::${ev.id}`,
    start: ev.start,
    end: ev.end,
    title: ev.title,
    class: ev.editable ? 'ag-ev ag-ev--mine' : 'ag-ev ag-ev--personal',
    draggable: ev.editable,
    resizable: ev.editable,
    deletable: false,
    agenda: ev,
  }
}

/** vue-cal aceita `Date` ou `YYYY-MM-DD HH:mm`; normaliza para `Date` local. */
function toDate(v: unknown, fallback: Date): Date {
  if (v instanceof Date) return new Date(v.getTime())
  if (typeof v === 'string') {
    const m = v.match(/^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2}))?/)
    if (m) return new Date(+m[1]!, +m[2]! - 1, +m[3]!, +(m[4] ?? 0), +(m[5] ?? 0))
  }
  return fallback
}

/** Novo início/fim depois de um arraste ou redimensionamento (mantém a duração se faltar o fim). */
export function fromVueCalChange(raw: { start?: unknown; end?: unknown }, original: AgendaEvent): { start: Date; end: Date } {
  const start = toDate(raw.start, original.start)
  const duration = original.end.getTime() - original.start.getTime()
  const end = toDate(raw.end, new Date(start.getTime() + duration))
  return { start, end }
}

/** Evento original guardado no objeto da vue-cal. */
export function agendaOf(raw: { agenda?: AgendaEvent }): AgendaEvent | undefined {
  return raw.agenda
}
