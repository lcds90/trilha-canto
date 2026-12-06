import { collection, deleteDoc, doc, getDocs, onSnapshot, orderBy, query, runTransaction, setDoc, updateDoc, where, writeBatch, type Unsubscribe } from 'firebase/firestore'
import { auth, db } from '@/lib/firebase'
import { buildSearchText, mergeOnSuggest, type LibraryStatus, type LibraryVideo } from '@/lib/libraryPure'
import type { SuggestedVideo } from '@/lib/ytPure'

/**
 * I/O da biblioteca de vídeos: `ytLibrary/{videoId}` (compartilhada; o videoId é a chave,
 * então o mesmo vídeo nunca duplica) e `users/{uid}/favorites/{videoId}` (por usuário).
 * Toda a lógica fica em `libraryPure.ts`.
 */

const LIB = 'ytLibrary'

/** Só o que mudou desde `since` (sincronização incremental; economiza leituras no Spark). */
export async function fetchLibraryChanges(since: number): Promise<LibraryVideo[]> {
  const snap = await getDocs(query(collection(db, LIB), where('updatedAt', '>', since), orderBy('updatedAt')))
  return snap.docs.map(d => d.data() as LibraryVideo)
}

/** Registra os vídeos escolhidos no dia (upsert em lote). */
export async function recordSuggestions(sections: Record<string, SuggestedVideo[]>, lib: Record<string, LibraryVideo>): Promise<void> {
  const now = Date.now()
  const next: Record<string, LibraryVideo> = {}
  for (const [stage, list] of Object.entries(sections))
    for (const s of list) next[s.videoId] = mergeOnSuggest(next[s.videoId] ?? lib[s.videoId], s, stage, now)
  const ids = Object.keys(next)
  for (let i = 0; i < ids.length; i += 400) {
    const batch = writeBatch(db)
    for (const id of ids.slice(i, i + 400)) batch.set(doc(db, LIB, id), strip(next[id]!))
    await batch.commit()
  }
}

/** Vídeo colocado num card: entra como comunidade/pendente, só se ainda não existir. */
export async function contributeVideo(
  videoId: string,
  stage: string,
  meta: { title: string; channel: string; duration: number; thumb?: string },
): Promise<void> {
  const uid = auth.currentUser?.uid
  if (!uid) return
  const ref = doc(db, LIB, videoId)
  await runTransaction(db, async tx => {
    if ((await tx.get(ref)).exists()) return
    const now = Date.now()
    tx.set(ref, strip({
      videoId, title: meta.title, channel: meta.channel, duration: meta.duration, thumb: meta.thumb,
      stages: [stage], source: 'community', status: 'pending', addedBy: uid,
      timesSuggested: 0, createdAt: now, updatedAt: now, searchText: buildSearchText(meta),
    }))
  })
}

/** Moderação (admin): aprova/rejeita e opcionalmente ajusta as etapas. */
export async function moderateVideo(videoId: string, status: LibraryStatus, stages?: string[]): Promise<void> {
  await updateDoc(doc(db, LIB, videoId), { status, updatedAt: Date.now(), ...(stages ? { stages } : {}) })
}

/** Importa o histórico de `ytDaily` para a biblioteca; devolve quantos vídeos gravou. */
export async function backfillFromDaily(lib: Record<string, LibraryVideo>): Promise<number> {
  const snap = await getDocs(query(collection(db, 'ytDaily'), orderBy('builtAt')))
  const work = { ...lib }
  const touched = new Set<string>()
  for (const d of snap.docs) {
    const data = d.data() as { builtAt?: number; sections?: Record<string, SuggestedVideo[]> }
    const at = data.builtAt ?? Date.now()
    for (const [stage, list] of Object.entries(data.sections ?? {}))
      for (const s of list) { work[s.videoId] = mergeOnSuggest(work[s.videoId], s, stage, at); touched.add(s.videoId) }
  }
  const now = Date.now()
  const ids = [...touched]
  for (let i = 0; i < ids.length; i += 400) {
    const batch = writeBatch(db)
    // updatedAt = agora para que todos os clientes recebam na sincronização incremental
    for (const id of ids.slice(i, i + 400)) batch.set(doc(db, LIB, id), strip({ ...work[id]!, updatedAt: now }))
    await batch.commit()
  }
  return ids.length
}

const favCol = (uid: string) => collection(db, 'users', uid, 'favorites')

export function watchFavorites(cb: (ids: Set<string>) => void): Unsubscribe {
  const uid = auth.currentUser?.uid
  if (!uid) { cb(new Set()); return () => {} }
  return onSnapshot(favCol(uid), s => cb(new Set(s.docs.map(d => d.id))), () => cb(new Set()))
}

export async function toggleFavorite(videoId: string, on: boolean): Promise<void> {
  const uid = auth.currentUser?.uid
  if (!uid) return
  const ref = doc(favCol(uid), videoId)
  if (on) await setDoc(ref, { videoId, addedAt: Date.now() })
  else await deleteDoc(ref)
}

/** Firestore rejeita `undefined`. */
function strip<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T
}
