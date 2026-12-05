import { addDoc, collection, deleteDoc, doc, getDoc, onSnapshot, orderBy, query, setDoc, updateDoc, where, type Unsubscribe } from 'firebase/firestore'
import { auth, db } from '@/lib/firebase'
import { clampPerStage, DEFAULT_PER_STAGE } from '@/lib/ytPure'

/**
 * Curadoria de canais do YouTube para as sugestões diárias.
 * Escrita em `ytChannels` e moderação de `ytChannelSuggestions` só para o admin
 * (garantido também em `firestore.rules`).
 */

export const ADMIN_UID = 'tiR6YgJ1KfSbbO0aLztcdoLWo3B2'

export function isAdmin(): boolean {
  return auth.currentUser?.uid === ADMIN_UID
}

export interface Channel {
  channelId: string
  title: string
  thumb: string
  /** ids das etapas (STAGE_IDS) que este canal alimenta */
  sections: string[]
  active: boolean
  addedAt: number
}

export type SuggestionStatus = 'pending' | 'approved' | 'rejected'

export interface ChannelSuggestion {
  id: string
  input: string
  note: string
  sections: string[]
  uid: string
  displayName: string
  createdAt: number
  status: SuggestionStatus
}

export function watchChannels(cb: (list: Channel[]) => void): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'ytChannels'), orderBy('addedAt')),
    snap => cb(snap.docs.map(d => d.data() as Channel)),
    () => cb([]),
  )
}

export async function saveChannel(c: Channel): Promise<void> {
  await setDoc(doc(db, 'ytChannels', c.channelId), c)
}

export async function deleteChannel(channelId: string): Promise<void> {
  await deleteDoc(doc(db, 'ytChannels', channelId))
}

export async function submitSuggestion(input: string, note: string, sections: string[]): Promise<void> {
  const u = auth.currentUser
  if (!u) throw new Error('Entre com sua conta para sugerir um canal.')
  await addDoc(collection(db, 'ytChannelSuggestions'), {
    input: input.trim().slice(0, 300), note: note.trim().slice(0, 500), sections,
    uid: u.uid, displayName: u.displayName ?? '', createdAt: Date.now(), status: 'pending',
  })
}

export function watchPendingSuggestions(cb: (list: ChannelSuggestion[]) => void): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'ytChannelSuggestions'), where('status', '==', 'pending')),
    snap => cb(snap.docs.map(d => ({ ...(d.data() as Omit<ChannelSuggestion, 'id'>), id: d.id })).sort((a, b) => a.createdAt - b.createdAt)),
    () => cb([]),
  )
}

export async function setSuggestionStatus(id: string, status: SuggestionStatus): Promise<void> {
  await updateDoc(doc(db, 'ytChannelSuggestions', id), { status })
}

// ============ CONFIGURAÇÃO (ytConfig/settings) ============

export interface CurationSettings {
  /** quantas sugestões por etapa (1–10) */
  perStage: number
}

const SETTINGS = () => doc(db, 'ytConfig', 'settings')

function toSettings(d: Record<string, unknown> | undefined): CurationSettings {
  return { perStage: d?.perStage === undefined ? DEFAULT_PER_STAGE : clampPerStage(d.perStage) }
}

export async function getSettings(): Promise<CurationSettings> {
  try { return toSettings((await getDoc(SETTINGS())).data()) } catch { return toSettings(undefined) }
}

export function watchSettings(cb: (s: CurationSettings) => void): Unsubscribe {
  return onSnapshot(SETTINGS(), snap => cb(toSettings(snap.data())), () => cb(toSettings(undefined)))
}

export async function saveSettings(s: CurationSettings): Promise<void> {
  await setDoc(SETTINGS(), { perStage: clampPerStage(s.perStage) }, { merge: true })
}
