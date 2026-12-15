import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore'
import type { Exercise, Instrument, LibraryItem, RoadmapNode, Trail } from '@/types'
import { dehydrate, hydrate, libraryItems, link, referenced, type Items } from '@/lib/items'
import { db, auth } from '@/lib/firebase'
import { getLocalDayISO } from '@/lib/date'
import { cloneTrail, createDefaultTrail, migrateLegacy, fromCloudItem, fromCloudTrail, toCloudItem, pickActiveTrail, toCloudTrail, restoreDefault } from '@/lib/trails'
import { normalizeNodes } from '@/lib/nodeMigrations'
import { takePendingTrail } from '@/lib/pendingTrail'
import { useDebouncedSave } from '@/composables/useDebouncedSave'
import { takeLinkedTrail } from '@/lib/trailLink'

export const TRAILS_KEY = 'trilha-musical-trails:v1'
export const ITEMS_KEY = 'trilha-musical-items:v1'
/** Cópia das trilhas como estavam antes de virarem referências. */
export const BACKUP_KEY = 'trilha-musical-trails:pre-items'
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
  const items = ref<Items>(readJSON<Items>(ITEMS_KEY) ?? {})
  const library = computed(() => libraryItems(trails.value, items.value))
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
    // Itens primeiro: a trilha gravada depende deles
    localStorage.setItem(ITEMS_KEY, JSON.stringify(items.value))
    localStorage.setItem(TRAILS_KEY, JSON.stringify(trails.value.map(dehydrate)))
  }

  async function writeItem(uid: string, id: string): Promise<void> {
    const it = items.value[id]
    if (it) await setDoc(doc(db, 'users', uid, 'items', id), toCloudItem(it))
  }

  function persistActive(): void {
    const state: ActiveState = { activeInstrument: activeInstrument.value, lastTrailByInstrument: lastTrailByInstrument.value }
    localStorage.setItem(ACTIVE_KEY, JSON.stringify(state))
    const u = auth.currentUser
    if (!u) return
    setDoc(doc(db, 'users', u.uid), plain(state), { merge: true })
      .catch(err => console.error('Failed to save active trail', err))
  }

  /** Itens já iguais na nuvem. */
  const saved = new Set<string>()

  /** Sobe todo item ainda não gravado, inclusive os da biblioteca (nenhuma trilha os cita). */
  async function flushItems(uid: string): Promise<void> {
    await Promise.all(Object.keys(items.value).filter(id => !saved.has(id)).map(async id => {
      await writeItem(uid, id)
      saved.add(id)
    }))
  }

  async function writeTrail(t: Trail): Promise<void> {
    const u = auth.currentUser
    if (!u) return
    let stored = dehydrate(t)
    try {
      await Promise.all([...referenced([t])].filter(id => !saved.has(id)).map(async id => {
        saved.add(id)
        await writeItem(u.uid, id).catch(err => { saved.delete(id); throw err })
      }))
    } catch (err) {
      // Sem os itens na nuvem (ex.: regras não publicadas), a trilha sobe completa
      console.error('Failed to save items', err)
      stored = t
    }
    await setDoc(doc(db, 'users', u.uid, 'trails', t.id), toCloudTrail(stored))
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

  /** Atualiza os itens a partir da trilha editada e agenda as demais que os usam. */
  function relink(t: Trail): void {
    const dirty = link(trails.value, items.value, t)
    if (!dirty.size) return
    for (const id of dirty) saved.delete(id)
    for (const other of trails.value) {
      if (other.id !== t.id && [...referenced([other])].some(id => dirty.has(id))) scheduleCloud(other.id)
    }
  }

  function changed(t: Trail): void {
    t.updatedAt = Date.now()
    relink(t)
    persistLocal()
    scheduleCloud(t.id)
  }

  // ===== Biblioteca =====
  const usageCount = (itemId: string): number =>
    trails.value.reduce((a, t) => a + t.nodes.reduce((b, n) => b + n.exercises.filter(c => c.itemId === itemId).length, 0), 0)

  /** Apaga um item que nenhuma trilha usa e o devolve (para o "Desfazer"). */
  function deleteItem(itemId: string): LibraryItem | null {
    const it = items.value[itemId]
    if (!it || usageCount(itemId)) return null
    delete items.value[itemId]
    saved.delete(itemId)
    persistLocal()
    const u = auth.currentUser
    if (u) deleteDoc(doc(db, 'users', u.uid, 'items', itemId)).catch(err => console.error('Failed to delete item', err))
    return it
  }

  function restoreItem(it: LibraryItem): void {
    items.value[it.itemId] = it
    persistLocal()
    const u = auth.currentUser
    if (u) writeItem(u.uid, it.itemId).catch(err => console.error('Failed to restore item', err))
  }

  /** Guarda no item o que só a posição sabia (eventos da agenda), antes de sair da etapa. */
  function remember(card: Exercise, stage?: string): void {
    const it = card.itemId ? items.value[card.itemId] : undefined
    if (it && card.events) it.events = [...card.events]
    if (it && stage) it.stage = stage
    if (card.itemId) saved.delete(card.itemId)
    const u = auth.currentUser
    if (u && card.itemId) writeItem(u.uid, card.itemId).catch(err => console.error('Failed to save item', err))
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
    relink(trails.value[trails.value.length - 1]!)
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
    link(trails.value, items.value)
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

  /** Trilha do link da agenda: reexibe se oculta e ativa. `false` se ela não existe aqui. */
  function applyLinkedTrail(id: string): boolean {
    const t = trails.value.find(x => x.id === id)
    if (!t) return false
    if (t.hidden) hide(t.id, false)
    activate(t.id)
    return true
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
      const [userSnap, trailSnap, itemSnap] = await Promise.all([
        getDoc(doc(db, 'users', u.uid)),
        getDocs(collection(db, 'users', u.uid, 'trails')),
        // Falha aqui interrompe o sync: sem itens, as referências pareceriam vazias
        getDocs(collection(db, 'users', u.uid, 'items')),
      ])
      for (const d of itemSnap?.docs ?? []) {
        const it = fromCloudItem(d.data())
        items.value[it.itemId] = it
        saved.add(it.itemId)
      }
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
        link(trails.value, items.value)
        await flushItems(u.uid)
        await Promise.all([...trails.value.map(writeTrail), touchActiveDate()])
      } else {
        const raw = trailSnap.docs.map(d => fromCloudTrail(d.data()))
        // Trilhas ainda no formato antigo (card completo) precisam subir como referência
        const legacyIds = new Set(raw.filter(t => t.nodes?.some(n => n.exercises?.some(c => c.name !== undefined))).map(t => t.id))
        if (legacyIds.size && !localStorage.getItem(BACKUP_KEY)) localStorage.setItem(BACKUP_KEY, JSON.stringify(raw))
        const remote = raw.map(t => normalizeTrail(hydrate(t, items.value)))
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
        // A trilha ativa vem primeiro: o nome dela vale quando o mesmo vídeo se repete
        const activeId = data.lastTrailByInstrument?.[data.activeInstrument ?? activeInstrument.value]
        link([...trails.value].sort((a, b) => Number(b.id === activeId) - Number(a.id === activeId)), items.value)
        // Biblioteca primeiro: se falhar, as trilhas antigas não são sobrescritas
        await flushItems(u.uid)
        await Promise.all([...toWrite, ...trails.value.filter(t => legacyIds.has(t.id) && !toWrite.includes(t))].map(writeTrail))
      }
      if (data.activeInstrument) activeInstrument.value = data.activeInstrument
      if (data.lastTrailByInstrument) lastTrailByInstrument.value = data.lastTrailByInstrument
      applyPendingTrail()
      // Depois das preferências da nuvem, senão elas trocariam o instrumento do link
      const linked = takeLinkedTrail()
      if (linked) applyLinkedTrail(linked)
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
  if (stored && stored.length) {
    if (!localStorage.getItem(ITEMS_KEY) && !localStorage.getItem(BACKUP_KEY)) localStorage.setItem(BACKUP_KEY, JSON.stringify(stored))
    trails.value = stored.map(t => normalizeTrail(hydrate(t, items.value)))
    const activeId = lastTrailByInstrument.value[activeInstrument.value]
    link([...trails.value].sort((a, b) => Number(b.id === activeId) - Number(a.id === activeId)), items.value)
    persistLocal()
  } else migrateLocal()

  return {
    trails, activeInstrument, lastTrailByInstrument, applyLinkedTrail,
    activeTrail, visibleByInstrument, trailsPageRequest, openTrailsPage,
    setInstrument, activate, add, rename, duplicate, hide, remove, restore, updateNodes,
    resetAllCompletion, syncFromCloud, migrateLocal,
    items, library, usageCount, deleteItem, restoreItem, remember,
  }
})

