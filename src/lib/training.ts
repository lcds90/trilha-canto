import { format, isSameDay } from 'date-fns'
import type { AgendaEvent, LoggedCard, SessionRecord } from '@/types'

/** Regras puras do treino: cards do registro, escolha do horário, texto da descrição e validação. */

export const MIN_TRAINING_MS = 60_000
export const FORGOTTEN_MS = 3 * 3600_000

export function addCard(list: LoggedCard[], card: Omit<LoggedCard, 'times'>): LoggedCard[] {
  if (!list.some((c) => c.cardId === card.cardId)) return [...list, { ...card, times: 1 }]
  return list.map((c) => (c.cardId === card.cardId ? { ...c, times: c.times + 1 } : c))
}

export function undoCard(list: LoggedCard[], cardId: string): LoggedCard[] {
  return list.map((c) => (c.cardId === cardId ? { ...c, times: c.times - 1 } : c)).filter((c) => c.times > 0)
}

export function removeCard(list: LoggedCard[], cardId: string): LoggedCard[] {
  return list.filter((c) => c.cardId !== cardId)
}

/** Registros antigos não têm `eventId`: o id deles é o do evento. */
export function eventIdOf(r: SessionRecord): string | null {
  return r.eventId === undefined ? r.id : r.eventId
}

/** Horário que o treino cumpre: mesma trilha, mesmo dia, ainda livre, o início mais próximo. */
export function pickSlot(events: AgendaEvent[], records: SessionRecord[], trailId: string, start: Date): AgendaEvent | null {
  const taken = new Set(records.filter((r) => r.status !== 'missed').map(eventIdOf))
  const free = events.filter(
    (e) => e.editable && !e.extra && e.trailId === trailId && isSameDay(e.start, start) && !taken.has(e.id),
  )
  free.sort((a, b) => Math.abs(a.start.getTime() - start.getTime()) - Math.abs(b.start.getTime() - start.getTime()))
  return free[0] ?? null
}

const OPEN = '— Trilha Musical —'
const CLOSE = '— fim —'
const BLOCK = new RegExp(`${OPEN}[\\s\\S]*?${CLOSE}`)
const HTML = /<(br|a|p|div|span|ul|ol|li|b|i|u)\b/i

export interface TrainingSummary {
  realStart: number
  realEnd: number
  minutes: number
  cards?: LoggedCard[]
}

/** Trecho que o app mantém na descrição do evento: link da trilha e, se houver, o que foi feito. */
export function appBlock(input: { trailName: string; link: string; training?: TrainingSummary }): string {
  const lines = [OPEN, `Abrir ${input.trailName}: ${input.link}`]
  const t = input.training
  if (t) {
    lines.push(`${format(t.realStart, 'HH:mm')} – ${format(t.realEnd, 'HH:mm')} · ${t.minutes} min treinados`)
    const stages = new Map<string, LoggedCard[]>()
    for (const c of t.cards ?? []) stages.set(c.stage, [...(stages.get(c.stage) ?? []), c])
    for (const [stage, cards] of stages) {
      lines.push(stage, ...cards.map((c) => `✓ ${c.name}${c.times > 1 ? ` ×${c.times}` : ''}`))
    }
  }
  return [...lines, CLOSE].join('\n')
}

export const hasAppBlock = (description?: string): boolean => BLOCK.test(description ?? '')

/** Troca (ou acrescenta, ou remove com `null`) só o trecho do app; o resto é do usuário. */
export function withAppBlock(description: string | undefined, block: string | null): string {
  const current = description ?? ''
  const html = HTML.test(current)
  const text = block && html ? block.replace(/\n/g, '<br>') : block
  if (BLOCK.test(current)) {
    const next = current.replace(BLOCK, () => text ?? '')
    return text ? next : next.replace(/(\s|<br\s*\/?>)+$/i, '')
  }
  if (!text) return current
  return current ? `${current}${html ? '<br><br>' : '\n\n'}${text}` : text
}

export function validateTimes(start: Date, end: Date, now: Date): string | null {
  if (end.getTime() <= start.getTime()) return 'O fim precisa ser depois do início.'
  if (end.getTime() - start.getTime() < MIN_TRAINING_MS) return 'O treino precisa ter pelo menos 1 minuto.'
  if (end.getTime() > now.getTime()) return 'Não dá para registrar um treino no futuro.'
  return null
}

/** `HH:mm` no dia do início; antes dele (no minuto), é do dia seguinte. */
export function timeAfter(start: Date, hhmm: string): Date {
  const [h, m] = hhmm.split(':').map(Number)
  const end = new Date(start)
  end.setHours(h!, m!, 0, 0)
  if (end.getTime() < new Date(start).setSeconds(0, 0)) end.setDate(end.getDate() + 1)
  return end
}
