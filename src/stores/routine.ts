import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import type { Exercise, RoadmapNode } from '@/types'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { db, auth } from '@/lib/firebase'
import { getLocalDayISO } from '@/lib/date'
import { migrateExerciseCadence } from '@/lib/cadence'
import { CANTO_NODES as DEFAULT_NODES, BREATH_GUIDE } from '@/data/trailTemplates'

const STORAGE_KEY = 'trilha-canto-routine'


/** Preenche cards de respiração já salvos com o conteúdo do guia (sem sobrescrever o que o usuário escreveu). */
function applyBreathGuide(nodes: RoadmapNode[]): void {
  try {
    applyBreathGuideContent(nodes)
  } finally {
    // Converte qualquer `breath` legado (local, nuvem ou guia) em Cadência
    for (const n of nodes) for (const ex of n.exercises) migrateExerciseCadence(ex)
  }
}

function applyBreathGuideContent(nodes: RoadmapNode[]): void {
  const node = nodes.find(n => n.id === 'respiracao')
  if (!node) return
  for (const ex of node.exercises) {
    const g = BREATH_GUIDE[ex.id]
    if (!g) continue
    if (!ex.breath && !ex.cadence && g.breath) ex.breath = { ...g.breath }
    if (!ex.notes?.trim() && g.notes) ex.notes = g.notes
    if (!ex.tip && g.tip) ex.tip = g.tip
  }
  // Insere o card de isometria uma única vez (respeita exclusão posterior pelo usuário)
  const FLAG = 'trilha-canto-breath-guide-v1'
  if (localStorage.getItem(FLAG)) return
  localStorage.setItem(FLAG, '1')
  if (!node.exercises.some(e => e.id === 'resp-hold' || e.breath?.phase === 'hold' || e.instruction?.startsWith('🛡️'))) {
    const at = node.exercises.findIndex(e => e.id === 'resp-1')
    node.exercises.splice(at + 1, 0, {
      id: 'resp-hold', name: 'Isometria e sustentação', kind: 'video', media: [], timestamps: [], completed: false,
      ...structuredClone(BREATH_GUIDE['resp-hold']),
    })
    node.completed = false
  }
}


/** Uma etapa conta como concluída quando tem pelo menos 1 card concluído (etapa vazia nunca conclui). */
export function isNodeDone(node: Pick<RoadmapNode, 'exercises'>): boolean {
  return node.exercises.some(e => e.completed && !e.archived)
}

/** Recalcula `completed` de cada etapa (dados salvos com a regra antiga de "todos os cards"). */
function recomputeCompletion(list: RoadmapNode[]): void {
  for (const node of list) node.completed = isNodeDone(node)
}

/** Duração dos vídeos de um card, em segundos (0 para cards sem vídeo). */
export function exerciseDuration(exercise: Exercise): number {
  if (exercise.media && exercise.media.length > 0) {
    return exercise.media.reduce((acc, m) => acc + (m.duration || 0), 0)
  } else if (exercise.videos && exercise.videos.length > 0) {
    return exercise.videos.reduce((acc, v) => acc + (v.duration || 0), 0)
  }
  return exercise.videoDuration || 0
}

export const useRoutineStore = defineStore('routine', () => {
  function loadFromStorage(): RoadmapNode[] {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) {
        const parsed = JSON.parse(stored) as RoadmapNode[]
        for (const node of parsed) {
          for (const ex of node.exercises) {
            if (!ex.kind) {
              const hasVideo = (ex.media ?? []).some(m => m.type === 'video') || !!ex.videos?.length || !!ex.videoUrl
              ex.kind = hasVideo || !(ex.media?.length) ? 'video' : 'media'
            }
            if (!ex.timestamps) ex.timestamps = []
            // Migrar videos antigos para media
            if (!ex.media) {
              ex.media = []
              if (ex.videos && ex.videos.length > 0) {
                ex.media.push(...ex.videos.map(v => ({ id: `mig-${Date.now()}-${Math.random()}`, type: 'video' as const, url: v.url, duration: v.duration })))
              } else if (ex.videoUrl) {
                ex.media.push({ id: `mig-${Date.now()}-${Math.random()}`, type: 'video', url: ex.videoUrl, duration: ex.videoDuration })
              }
            }
          }
        }
        applyBreathGuide(parsed)
        recomputeCompletion(parsed)
        return parsed
      }
    } catch (e) {
      console.error('Failed to parse routine from storage', e)
    }
    const defaults = structuredClone(DEFAULT_NODES)
    applyBreathGuide(defaults)
    return defaults
  }

  const nodes = ref<RoadmapNode[]>(loadFromStorage())

  async function syncFromCloud() {
    if (!auth.currentUser) return
    const docRef = doc(db, 'users', auth.currentUser.uid)
    try {
      const snapshot = await getDoc(docRef)
      if (snapshot.exists() && snapshot.data().routine) {
        const data = snapshot.data()
        nodes.value = data.routine
        applyBreathGuide(nodes.value)
        recomputeCompletion(nodes.value)
        
        const today = getLocalDayISO()
        if (data.lastActiveDate !== today) {
          // Os dados da nuvem são de um dia anterior, resetamos
          resetDaily()
        } else {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(nodes.value))
        }
      } else {
        await saveToCloud()
      }
    } catch (err) {
      console.error('Failed to sync routine from cloud', err)
    }
  }

  async function saveToCloud() {
    if (!auth.currentUser) return
    const docRef = doc(db, 'users', auth.currentUser.uid)
    try {
      const today = getLocalDayISO()
      await setDoc(docRef, { routine: nodes.value, lastActiveDate: today }, { merge: true })
    } catch (err) {
      console.error('Failed to save routine to cloud', err)
    }
  }

  function saveToStorage(): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nodes.value))
    saveToCloud()
  }

  const totalDuration = computed<number>(() => {
    let sum = 0
    for (const node of nodes.value) {
      for (const exercise of node.exercises) sum += exerciseDuration(exercise)
    }
    return sum
  })

  const isAllCompleted = computed<boolean>(() => {
    const filled = nodes.value.filter(n => n.exercises.length > 0)
    return filled.length > 0 && filled.every(n => n.completed)
  })

  const showCompletionCelebration = ref(false)

  function triggerCelebration(): void {
    showCompletionCelebration.value = true
  }

  function dismissCelebration(): void {
    showCompletionCelebration.value = false
  }

  let previousAllCompleted = isAllCompleted.value
  watch(isAllCompleted, (completed) => {
    if (completed && !previousAllCompleted) {
      showCompletionCelebration.value = true
    }
    previousAllCompleted = completed
  })

  function toggleExercise(nodeId: string, exerciseId: string, forceState?: boolean): void {
    const node = nodes.value.find(n => n.id === nodeId)
    if (!node) return
    const exercise = node.exercises.find(e => e.id === exerciseId)
    if (!exercise) return
    if (forceState !== undefined) {
      exercise.completed = forceState
    } else {
      exercise.completed = !exercise.completed
    }
    node.completed = isNodeDone(node)
    saveToStorage()
  }

  function addExercise(nodeId: string, name: string, media?: import('@/types').MediaItem[], notes?: string): void {
    const node = nodes.value.find(n => n.id === nodeId)
    if (!node) return
    const id = `${nodeId}-${Date.now()}`
    node.exercises.push({ id, name, media: media || [], notes: notes || '', completed: false })
    node.completed = isNodeDone(node)
    saveToStorage()
  }

  function removeExercise(nodeId: string, exerciseId: string): void {
    const node = nodes.value.find(n => n.id === nodeId)
    if (!node) return
    node.exercises = node.exercises.filter(e => e.id !== exerciseId)
    node.completed = isNodeDone(node)
    saveToStorage()
  }

  function updateExercise(nodeId: string, exerciseId: string, updates: Partial<RoadmapNode['exercises'][0]>): void {
    const node = nodes.value.find(n => n.id === nodeId)
    if (!node) return
    const exercise = node.exercises.find(e => e.id === exerciseId)
    if (!exercise) return
    Object.assign(exercise, updates)
    saveToStorage()
  }


  function resetSectionToDefault(nodeId: string): void {
    const node = nodes.value.find(n => n.id === nodeId)
    const defaultNode = DEFAULT_NODES.find(n => n.id === nodeId)
    if (!node || !defaultNode) return
    node.title = defaultNode.title
    node.exercises = JSON.parse(JSON.stringify(defaultNode.exercises))
    node.completed = false
    saveToStorage()
  }

  function resetDaily(): void {
    for (const node of nodes.value) {
      node.completed = false
      for (const exercise of node.exercises) {
        exercise.completed = false
      }
    }
    showCompletionCelebration.value = false
    saveToStorage()
  }

  function reorderExercises(nodeId: string, fromIndex: number, toIndex: number): void {
    const node = nodes.value.find(n => n.id === nodeId)
    if (!node) return
    if (fromIndex < 0 || fromIndex >= node.exercises.length) return
    if (toIndex < 0 || toIndex >= node.exercises.length) return
    if (fromIndex === toIndex) return

    const [moved] = node.exercises.splice(fromIndex, 1)
    if (moved) {
      node.exercises.splice(toIndex, 0, moved)
      saveToStorage()
    }
  }

  /** Cria um card completo (novo modelo de cards) e retorna seu id. */
  function createCard(nodeId: string, data: Partial<Exercise>): string | null {
    const node = nodes.value.find(n => n.id === nodeId)
    if (!node) return null
    const id = `${nodeId}-${Date.now()}`
    node.exercises.push({
      kind: 'video',
      media: [],
      timestamps: [],
      notes: '',
      ...data,
      name: data.name?.trim() || 'Novo card',
      id,
      completed: false,
    })
    node.completed = isNodeDone(node)
    saveToStorage()
    return id
  }

  /** Duplica um card logo abaixo do original e retorna o id da cópia. */
  function duplicateExercise(nodeId: string, exerciseId: string): string | null {
    const node = nodes.value.find(n => n.id === nodeId)
    if (!node) return null
    const idx = node.exercises.findIndex(e => e.id === exerciseId)
    if (idx === -1) return null
    // JSON: structuredClone falha com os proxies reativos aninhados (media, timestamps)
    const copy = JSON.parse(JSON.stringify(node.exercises[idx]!)) as Exercise
    copy.id = `${nodeId}-${Date.now()}`
    copy.name = `${copy.name} (cópia)`
    copy.completed = false
    node.exercises.splice(idx + 1, 0, copy)
    node.completed = isNodeDone(node)
    saveToStorage()
    return copy.id
  }

  /** Arquiva/desarquiva um card: fora da prática, mas preservado. Arquivar desmarca o concluído. */
  function setArchived(nodeId: string, exerciseId: string, archived: boolean): void {
    const node = nodes.value.find(n => n.id === nodeId)
    const ex = node?.exercises.find(e => e.id === exerciseId)
    if (!node || !ex) return
    ex.archived = archived || undefined
    if (archived) ex.completed = false
    node.completed = isNodeDone(node)
    saveToStorage()
  }

  /** Recoloca um card excluído na posição original (usado pelo "Desfazer"). */
  function restoreExercise(nodeId: string, exercise: Exercise, index: number): void {
    const node = nodes.value.find(n => n.id === nodeId)
    if (!node || node.exercises.some(e => e.id === exercise.id)) return
    node.exercises.splice(Math.min(index, node.exercises.length), 0, exercise)
    node.completed = isNodeDone(node)
    saveToStorage()
  }

  /** Restaura o estado concluído de cada card (usado pelo "Desfazer" de Concluir etapa). */
  function restoreCompletion(nodeId: string, completedIds: string[]): void {
    const node = nodes.value.find(n => n.id === nodeId)
    if (!node) return
    node.exercises.forEach(e => { e.completed = completedIds.includes(e.id) })
    node.completed = isNodeDone(node)
    saveToStorage()
  }

  /** Marca todos os cards da etapa como concluídos. */
  function completeNode(nodeId: string): void {
    const node = nodes.value.find(n => n.id === nodeId)
    if (!node) return
    node.exercises.forEach(e => { e.completed = true })
    node.completed = isNodeDone(node)
    saveToStorage()
  }

  function moveExerciseUp(nodeId: string, index: number): void {
    reorderExercises(nodeId, index, index - 1)
  }

  function moveExerciseDown(nodeId: string, index: number): void {
    reorderExercises(nodeId, index, index + 1)
  }

  return {
    nodes,
    totalDuration,
    isAllCompleted,
    showCompletionCelebration,
    triggerCelebration,
    dismissCelebration,
    toggleExercise,
    addExercise,
    createCard,
    duplicateExercise,
    setArchived,
    completeNode,
    restoreExercise,
    restoreCompletion,
    updateExercise,
    removeExercise,
    reorderExercises,
    moveExerciseUp,
    moveExerciseDown,
    resetSectionToDefault,
    resetDaily,
    saveToStorage,
    syncFromCloud,
  }
})
