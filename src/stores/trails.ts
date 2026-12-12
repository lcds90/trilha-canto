import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore'
import type { Instrument, RoadmapNode, Trail } from '@/types'
import { db, auth } from '@/lib/firebase'
import { getLocalDayISO } from '@/lib/date'
import { cloneTrail, createDefaultTrail, migrateLegacy, fromCloudTrail, pickActiveTrail, toCloudTrail, restoreDefault } from '@/lib/trails'
import { normalizeNodes } from '@/lib/nodeMigrations'
import { takePendingTrail } from '@/lib/pendingTrail'
import { useDebouncedSave } from '@/composables/useDebouncedSave'

export const TRAILS_KEY = 'trilha-musical-trails:v1'
export const ACTIVE_KEY = 'trilha-musical-active:v1'
/** Rotina única da v2 (fonte da migração local; nunca é apagada). */
export const LEGACY_ROUTINE_KEY = 'trilha-canto-routine'

type ActiveState = { activeInstrument: Instrument; lastTrailByInstrument: Partial<Record<Instrument, string>> }

function plain<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T
}

/** Aplica as migrações de carga nos nós de uma trilha (guia de respiração só no canto). */
function normalizeTrail(t: Trail, shape = true): Trail {
  t.nodes = normalizeNodes(t.nodes ?? [], { shape, breathGuide: t.instrument === 'canto' })
  if (t.hidden === undefined) t.hidden = false
  return t
}

function readJSON<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch (e) {
    console.error(`Failed to parse ${key}`, e)
    return null
  }
}

/** Zera os concluídos e retorna as trilhas que mudaram. */
function clearCompletion(list: Trail[]): Trail[] {
  const dirty: Trail[] = []
  for (const t of list) {
    let changed = false
    for (const node of t.nodes) {
      if (node.completed) changed = true
      node.completed = false
      for (const ex of node.exercises) {
        if (ex.completed) changed = true
        ex.completed = false
      }
    }
    if (changed) dirty.push(t)
  }
  return dirty
}

export const useTrailsStore = defineStore('trails', () => {
  const trails = ref<Trail[]>([])
  const storedActive = readJSON<ActiveState>(ACTIVE_KEY)
  const activeInstrument = ref<Instrument>(storedActive?.activeInstrument ?? 'canto')
  const lastTrailByInstrument = ref<Partial<Record<Instrument, string>>>(storedActive?.lastTrailByInstrument ?? {})

  const activeTrail = computed<Trail | null>(() =>
    pickActiveTrail(trails.value, activeInstrument.value, lastTrailByInstrument.value))

  function visibleByInstrument(i: Instrument): Trail[] {
    return trails.value.filter(t => t.instrument === i && !t.hidden)
  }

  /** Pedido para abrir a página de trilhas filtrada por instrumento (consumido pela TrailsPage, Task 6). */
  const trailsPageRequest = ref<Instrument | null>(null)
  function openTrailsPage(i: Instrument): void { trailsPageRequest.value = i }

  // ===== Persistência =====
  function persistLocal(): void {
    localStorage.setItem(TRAILS_KEY, JSON.stringify(trails.value))
  }

  function persistActive(): void {
    const state: ActiveState = { activeInstrument: activeInstrument.value, lastTrailByInstrument: lastTrailByInstrument.value }
    localStorage.setItem(ACTIVE_KEY, JSON.stringify(state))
    const u = auth.currentUser
    if (!u) return
    setDoc(doc(db, 'users', u.uid), plain(state), { merge: true })
      .catch(err => console.error('Failed to save active trail', err))
  }

  async function writeTrail(t: Trail): Promise<void> {
    const u = auth.currentUser
    if (!u) return
    await setDoc(doc(db, 'users', u.uid, 'trails', t.id), toCloudTrail(t))
  }

  async function touchActiveDate(): Promise<void> {
    const u = auth.currentUser
    if (!u) return
    await setDoc(doc(db, 'users', u.uid), { lastActiveDate: getLocalDayISO() }, { merge: true })
  }

  // Um debounce por trilha: edições em trilhas diferentes não se atropelam
  const savers = new Map<string, ReturnType<typeof useDebouncedSave<string>>>()
  function scheduleCloud(id: string): void {
    if (!auth.currentUser) return
    let s = savers.get(id)
    if (!s) {
      s = useDebouncedSave<string>((tid) => {
        const t = trails.value.find(x => x.id === tid)
        if (!t) return
        Promise.all([writeTrail(t), touchActiveDate()])
          .catch(err => console.error('Failed to save trail to cloud', err))
      })
      savers.set(id, s)
    }
    s.schedule(id)
  }

  function changed(t: Trail): void {
    t.updatedAt = Date.now()
    persistLocal()
    scheduleCloud(t.id)
  }

  function find(id: string): Trail {
    const t = trails.value.find(x => x.id === id)
    if (!t) throw new Error(`Trilha não encontrada: ${id}`)
    return t
  }

  // ===== Ações =====
  function setInstrument(i: Instrument): void {
    activeInstrument.value = i
    persistActive()
  }

  function activate(trailId: string): void {
    const t = find(trailId)
    activeInstrument.value = t.instrument
    lastTrailByInstrument.value = { ...lastTrailByInstrument.value, [t.instrument]: t.id }
    persistActive()
  }

  function add(t: Trail): void {
    trails.value.push(t)
    persistLocal()
    scheduleCloud(t.id)
  }

  function rename(id: string, name: string): void {
    const t = find(id)
    t.name = name.trim() || t.name
    changed(t)
  }

  function duplicate(id: string): Trail {
    const copy = cloneTrail(find(id))
    add(copy)
    return copy
  }

  function hide(id: string, hidden: boolean): void {
    const t = find(id)
    t.hidden = hidden
    changed(t)
  }

  function remove(id: string): Trail {
    const t = find(id)
    if (t.origin === 'default') throw new Error('Trilhas padrão não podem ser excluídas')
    trails.value = trails.value.filter(x => x.id !== id)
    savers.get(id)?.cancel()
    savers.delete(id)
    persistLocal()
    const u = auth.currentUser
    if (u) deleteDoc(doc(db, 'users', u.uid, 'trails', id)).catch(err => console.error('Failed to delete trail', err))
    return t
  }

  function restore(id: string): RoadmapNode[] {
    const t = find(id)
    const previous = plain(t.nodes)
    const fresh = restoreDefault(t)
    t.nodes = normalizeNodes(fresh.nodes, { breathGuide: t.instrument === 'canto' })
    changed(t)
    return previous
  }

  function updateNodes(id: string, nodes: RoadmapNode[]): void {
    const t = trails.value.find(x => x.id === id)
    if (!t) return
    if (t.nodes !== nodes) t.nodes = nodes
    changed(t)
  }

  /** Reset diário: zera os concluídos de todas as trilhas. */
  function resetAllCompletion(): void {
    for (const t of clearCompletion(trails.value)) {
      t.updatedAt = Date.now()
      scheduleCloud(t.id)
    }
    persistLocal()
  }

  /** Converte a rotina única da v2 (localStorage) nas trilhas padrão que faltarem. */
  function migrateLocal(): void {
    const legacy = readJSON<RoadmapNode[]>(LEGACY_ROUTINE_KEY)
    const legacyNodes = legacy ? normalizeNodes(legacy, { shape: true, breathGuide: true }) : null
    const created = migrateLegacy(legacyNodes, trails.value)
    for (const t of created) if (!(legacyNodes && t.id === 'canto-essencial')) normalizeTrail(t, false)
    trails.value = [...trails.value, ...created]
    persistLocal()
  }

  /** Trilha escolhida na vitrine do login: cria se faltar e a deixa ativa. */
  function applyPendingTrail(): void {
    const key = takePendingTrail()
    if (!key) return
    let t = trails.value.find(x => x.id === key)
    if (!t) {
      t = normalizeTrail(createDefaultTrail(key), false)
      add(t)
    }
    if (t.hidden) hide(t.id, false)
    setInstrument(t.instrument)
    activate(t.id)
  }

  /**
   * Lê a subcoleção `users/{uid}/trails`. Vazia → migra `users/{uid}.routine` (ou a trilha
   * de canto local) com ids determinísticos, então é idempotente entre aparelhos.
   * Havendo dado remoto, a nuvem vence o local. O campo `routine` antigo nunca é apagado.
   */
  async function syncFromCloud(): Promise<void> {
    const u = auth.currentUser
    if (!u) return
    try {
      const [userSnap, trailSnap] = await Promise.all([
        getDoc(doc(db, 'users', u.uid)),
        getDocs(collection(db, 'users', u.uid, 'trails')),
      ])
      const data = (userSnap.exists() ? userSnap.data() : {}) as {
        routine?: RoadmapNode[]; lastActiveDate?: string
        activeInstrument?: Instrument; lastTrailByInstrument?: Partial<Record<Instrument, string>>
      }
      const stale = data.lastActiveDate !== getLocalDayISO()
      if (trailSnap.empty) {
        const localCanto = trails.value.find(t => t.id === 'canto-essencial')
        const legacyNodes = data.routine
          ? normalizeNodes(plain(data.routine), { shape: true, breathGuide: true })
          : localCanto ? plain(localCanto.nodes) : null
        const migrated = migrateLegacy(legacyNodes, [])
        for (const t of migrated) if (!(legacyNodes && t.id === 'canto-essencial')) normalizeTrail(t, false)
        // Trilhas criadas antes do login sobem junto
        // (inclui trilhas padrão não semeadas, como Piano, adicionadas pelo usuário)
        const migratedIds = new Set(migrated.map(t => t.id))
        const extras = trails.value.filter(t => !migratedIds.has(t.id))
        // Reset diário antes de subir: a nuvem nunca recebe concluídos de ontem
        if (stale) clearCompletion([...migrated, ...extras])
        trails.value = [...migrated, ...extras]
        await Promise.all([...trails.value.map(writeTrail), touchActiveDate()])
      } else {
        const remote = trailSnap.docs.map(d => normalizeTrail(fromCloudTrail(d.data())))
        // Garante as 3 padrão mesmo se alguma faltar na nuvem
        const missing = migrateLegacy(null, remote).map(t => normalizeTrail(t, false))
        // Trilhas locais não padrão ausentes da nuvem (criadas offline) são preservadas e sobem
        const remoteIds = new Set(remote.map(t => t.id))
        // Inclui padrão não semeada (ex.: Piano) adicionada localmente e ainda não sincronizada
        const missingIds = new Set(missing.map(t => t.id))
        const localOnly = trails.value.filter(t => !remoteIds.has(t.id) && !missingIds.has(t.id))
        const toWrite = [...missing, ...localOnly]
        if (stale) {
          for (const t of clearCompletion(remote)) scheduleCloud(t.id)
          clearCompletion(toWrite)
        }
        trails.value = [...remote, ...toWrite]
        await Promise.all(toWrite.map(writeTrail))
      }
      if (data.activeInstrument) activeInstrument.value = data.activeInstrument
      if (data.lastTrailByInstrument) lastTrailByInstrument.value = data.lastTrailByInstrument
      applyPendingTrail()
      localStorage.setItem(ACTIVE_KEY, JSON.stringify({
        activeInstrument: activeInstrument.value, lastTrailByInstrument: lastTrailByInstrument.value,
      }))
      persistLocal()
    } catch (err) {
      console.error('Failed to sync trails from cloud', err)
    }
  }

  // Carga inicial: trilhas salvas ou migração da rotina antiga
  const stored = readJSON<Trail[]>(TRAILS_KEY)
  if (stored && stored.length) trails.value = stored.map(t => normalizeTrail(t))
  else migrateLocal()

  return {
    trails, activeInstrument, lastTrailByInstrument,
    activeTrail, visibleByInstrument, trailsPageRequest, openTrailsPage,
    setInstrument, activate, add, rename, duplicate, hide, remove, restore, updateNodes,
    resetAllCompletion, syncFromCloud, migrateLocal,
  }
})

