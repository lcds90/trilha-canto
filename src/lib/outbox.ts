import type { SessionRecord } from '@/types'

/** Fila local do que ainda falta enviar (Firestore e Google), separada por conta. */
export const OUTBOX_KEY = 'trilha-musical-training-outbox:v1'

export type OutboxOp =
  | { op: 'write'; record: SessionRecord }
  | { op: 'event'; recordId: string; date: string }
  | { op: 'restore'; eventId: string; trailId: string; start: number; end: number }
  | { op: 'remove'; eventId: string }
  | { op: 'link'; eventId: string; trailId: string }

export type OutboxItem = OutboxOp & { uid: string; key: string }

function all(): OutboxItem[] {
  try {
    const list = JSON.parse(localStorage.getItem(OUTBOX_KEY) ?? '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

function save(list: OutboxItem[]): void {
  try {
    if (list.length) localStorage.setItem(OUTBOX_KEY, JSON.stringify(list))
    else localStorage.removeItem(OUTBOX_KEY)
  } catch { /* cota cheia ou storage indisponível */ }
}

export function readOutbox(uid: string): OutboxItem[] {
  return all().filter((i) => i.uid === uid)
}

/** A chave própria evita que um pedido novo, igual a um em andamento, seja apagado junto com ele. */
export function pushOutbox(uid: string, op: OutboxOp): void {
  save([...all(), { ...op, uid, key: crypto.randomUUID() }])
}

export function dropOutbox(item: OutboxItem): void {
  save(all().filter((i) => i.key !== item.key))
}
