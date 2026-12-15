import { CalendarApiError, type SlotInput } from '@/lib/calendarApi'
import { dropOutbox, pushOutbox, readOutbox, type OutboxItem } from '@/lib/outbox'
import { appBlock, pickSlot, withAppBlock } from '@/lib/training'
import type { AgendaEvent, SessionRecord } from '@/types'

/** Esvazia a fila: primeiro grava no Firestore, depois leva para o Google Agenda. */

export interface TrainingCalendar {
  eventsOn(date: string): Promise<AgendaEvent[] | null>
  get(id: string): Promise<AgendaEvent | null>
  create(input: SlotInput): Promise<void>
  patch(ev: AgendaEvent, patch: { start?: Date; end?: Date; description?: string }): Promise<void>
  remove(ev: AgendaEvent): Promise<void>
}

export interface SyncDeps {
  uid: string
  /** `null` sem acesso ao Google: o que é da agenda espera na fila. */
  calendar: TrainingCalendar | null
  write(record: SessionRecord): Promise<{ rec: SessionRecord; written: boolean }>
  record(id: string): Promise<SessionRecord | null>
  recordsOn(date: string): Promise<SessionRecord[]>
  patchRecord(id: string, patch: Partial<SessionRecord>): Promise<void>
  dropMissed(eventId: string): Promise<void>
  trailName(trailId: string): string
  linkFor(trailId: string): string
  written(record: SessionRecord): void
}

/** Erros que repetir não resolve: segurariam a fila para sempre. */
const PERMANENT = [400, 404, 409, 410]

let chain: Promise<unknown> = Promise.resolve()

/** Em ordem, uma execução por vez; para no primeiro erro e mantém o item. */
export function flushOutbox(deps: SyncDeps): Promise<void> {
  const next = chain.then(() => run(deps))
  chain = next.catch(() => {})
  return next
}

async function run(deps: SyncDeps): Promise<void> {
  for (;;) {
    const item = readOutbox(deps.uid).find((i) => i.op === 'write' || deps.calendar)
    if (!item) return
    try {
      await handle(deps, item)
    } catch (err) {
      if (!(err instanceof CalendarApiError && PERMANENT.includes(err.status))) throw err
      console.error('Envio descartado pelo Google Agenda', item, err)
    }
    dropOutbox(item)
  }
}

async function handle(deps: SyncDeps, item: OutboxItem): Promise<void> {
  if (item.op === 'write') {
    const { rec, written } = await deps.write(item.record)
    if (!rec.eventId) pushOutbox(deps.uid, { op: 'event', recordId: rec.id, date: rec.date })
    if (written) deps.written(rec)
    return
  }
  const cal = deps.calendar!
  if (item.op === 'event') await sendEvent(deps, cal, item.recordId)
}

async function sendEvent(deps: SyncDeps, cal: TrainingCalendar, recordId: string): Promise<void> {
  const rec = await deps.record(recordId)
  if (!rec?.trailId || rec.realStart === null || rec.realEnd === null) return
  let eventId = rec.eventId ?? (await claimSlot(deps, cal, rec))
  let existing = await cal.get(eventId)
  if (!existing && eventId !== rec.id) {
    eventId = rec.id
    await deps.patchRecord(rec.id, { eventId })
    existing = await cal.get(eventId)
  }
  const title = deps.trailName(rec.trailId)
  const block = appBlock({
    trailName: title,
    link: deps.linkFor(rec.trailId),
    training: { realStart: rec.realStart, realEnd: rec.realEnd, minutes: rec.minutes, cards: rec.cards },
  })
  const times = { start: new Date(rec.realStart), end: new Date(rec.realEnd) }
  if (existing) await cal.patch(existing, { ...times, description: withAppBlock(existing.description, block) })
  else await cal.create({ id: rec.id, trailId: rec.trailId, title, ...times, extra: true, description: block })
}

/** Decide qual evento é o do treino e grava no registro antes de escrever no Google. */
async function claimSlot(deps: SyncDeps, cal: TrainingCalendar, rec: SessionRecord): Promise<string> {
  const events = await cal.eventsOn(rec.date)
  if (!events) throw new Error('Agenda indisponível')
  const others = (await deps.recordsOn(rec.date)).filter((r) => r.id !== rec.id)
  const slot = pickSlot(events, others, rec.trailId!, new Date(rec.realStart!))
  if (!slot) {
    await deps.patchRecord(rec.id, { eventId: rec.id })
    return rec.id
  }
  await deps.dropMissed(slot.id)
  await deps.patchRecord(rec.id, { eventId: slot.id, plannedStart: slot.start.getTime(), plannedEnd: slot.end.getTime() })
  return slot.id
}
