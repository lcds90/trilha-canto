import { ref, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useRoutineStore } from '@/stores/routine'
import { existingVideoIds } from '@/lib/playlistImport'
import { mergeLibrary, type LibraryVideo } from '@/lib/libraryPure'
import { backfillFromDaily, contributeVideo, fetchLibraryChanges, watchFavorites } from '@/lib/ytLibrary'
import { getVideoMeta } from '@/lib/ytCache'
import { isAdmin } from '@/lib/ytCuration'

/**
 * Biblioteca de vídeos (singleton de módulo): cache em localStorage + sincronização
 * incremental por `updatedAt` (só o que mudou é lido do Firestore), favoritos do usuário
 * e envio à biblioteca dos vídeos que o usuário coloca nos cards.
 */

const CACHE_KEY = 'yt-library-v1'
const BACKFILL_KEY = 'yt-library-backfilled'

const lib = ref<Record<string, LibraryVideo>>({})
const favorites = ref<Set<string>>(new Set())
const ready = ref(false)
let lastSync = 0
let started = false
let syncing: Promise<void> | null = null

function loadCache() {
  try {
    const raw = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as { lastSync: number; videos: Record<string, LibraryVideo> } | null
    if (raw?.videos) { lib.value = raw.videos; lastSync = raw.lastSync || 0 }
  } catch { /* cache corrompido: recomeça */ }
}

function saveCache() {
  // TODO: migrar para IndexedDB se a biblioteca passar de ~2 MB
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ lastSync, videos: lib.value })) } catch { /* cheio */ }
}

async function sync(): Promise<void> {
  if (syncing) return syncing
  syncing = (async () => {
    try {
      const changed = await fetchLibraryChanges(lastSync)
      if (changed.length) {
        lib.value = mergeLibrary(lib.value, changed)
        lastSync = Math.max(lastSync, ...changed.map(v => v.updatedAt))
        saveCache()
      }
    } catch (err) {
      console.warn('Biblioteca: falha ao sincronizar', err)
    } finally {
      ready.value = true
      syncing = null
    }
  })()
  return syncing
}

export function useVideoLibrary() {
  if (!started) {
    started = true
    const auth = useAuthStore()
    const routine = useRoutineStore()
    let stopFav: (() => void) | null = null
    const sent = new Set<string>()

    watch(() => auth.user?.uid, async uid => {
      stopFav?.()
      stopFav = null
      if (!uid) return
      loadCache()
      stopFav = watchFavorites(ids => (favorites.value = ids))
      await sync()
      if (isAdmin() && !Object.keys(lib.value).length && !localStorage.getItem(BACKFILL_KEY)) {
        const n = await backfillFromDaily(lib.value).catch(() => -1)
        if (n >= 0) { localStorage.setItem(BACKFILL_KEY, '1'); await sync() }
      }
    }, { immediate: true })

    // Vídeos colocados nos cards entram na biblioteca como pendentes (moderação do admin)
    let timer: ReturnType<typeof setTimeout> | undefined
    watch(() => routine.nodes, nodes => {
      clearTimeout(timer)
      timer = setTimeout(async () => {
        if (!auth.user || !ready.value) return
        for (const n of nodes)
          for (const id of existingVideoIds([n])) {
            if (lib.value[id] || sent.has(id)) continue
            sent.add(id)
            const m = await getVideoMeta(id).catch(() => null)
            if (!m || m.status !== 'ok') continue
            await contributeVideo(id, n.id, { title: m.title, channel: m.channel, duration: m.duration ?? 0, thumb: m.thumb }).catch(() => {})
          }
      }, 2000)
    }, { deep: true })
  }
  return { lib, favorites, ready, sync }
}
