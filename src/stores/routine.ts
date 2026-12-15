import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import type { Exercise, RoadmapNode } from '@/types'
import { TRAIL_TEMPLATES } from '@/data/trailTemplates'
import { isNodeDone } from '@/lib/nodeMigrations'
import { toCard } from '@/lib/items'
import { applyDrafts, type StageDraft } from '@/lib/stages'
import { useTrailsStore } from './trails'

// Helpers de migração/conclusão vivem em `@/lib/nodeMigrations` (compartilhados com as trilhas)
import { useSessionsStore } from './sessions'
export { isNodeDone }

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
  const trails = useTrailsStore()

  /** Visão sobre os nós da trilha ativa (sem trilha visível → lista vazia). */
  const nodes = computed<RoadmapNode[]>({
    get: () => trails.activeTrail?.nodes ?? [],
    set: (v) => {
      const t = trails.activeTrail
      if (t) trails.updateNodes(t.id, v)
    },
  })

  /** Mantido por compatibilidade: a sincronização agora é das trilhas. */
  async function syncFromCloud() {
    await trails.syncFromCloud()
  }

  /** Persiste a trilha ativa (local + nuvem com debounce). */
  function saveToStorage(): void {
    const t = trails.activeTrail
    if (t) trails.updateNodes(t.id, t.nodes)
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
  /** Trilha concluída que abriu a celebração (a sessão só encerra se for dela). */
  const celebratedTrailId = ref<string | null>(null)

  function triggerCelebration(): void {
    celebratedTrailId.value = trails.activeTrail?.id ?? null
    showCompletionCelebration.value = true
  }

  function dismissCelebration(): void {
    showCompletionCelebration.value = false
    celebratedTrailId.value = null
  }

  let previousAllCompleted = isAllCompleted.value
  watch(isAllCompleted, (completed) => {
    if (completed && !previousAllCompleted) {
      celebratedTrailId.value = trails.activeTrail?.id ?? null
      showCompletionCelebration.value = true
    }
    previousAllCompleted = completed
  })

  function toggleExercise(nodeId: string, exerciseId: string, forceState?: boolean): void {
    const node = nodes.value.find(n => n.id === nodeId)
    if (!node) return
    const exercise = node.exercises.find(e => e.id === exerciseId)
    if (!exercise) return
    const was = !!exercise.completed
    if (forceState !== undefined) {
      exercise.completed = forceState
    } else {
      exercise.completed = !exercise.completed
    }
    node.completed = isNodeDone(node)
    saveToStorage()
    // Só a mudança conta: um vídeo que termina de novo num card já feito não é repetição
    if (exercise.completed && !was) logDone(node, exercise)
    else if (!exercise.completed && was) {
      const trailId = trails.activeTrail?.id
      if (trailId) useSessionsStore().unlog(trailId, exercise.id)
    }
  }

  function logDone(node: RoadmapNode, exercise: Exercise): void {
    const trailId = trails.activeTrail?.id
    if (trailId) useSessionsStore().logCard(trailId, { nodeId: node.id, cardId: exercise.id, name: exercise.name, stage: node.title })
  }

  /** "Repetir exercício": o card já feito entra mais uma vez no treino. */
  function repeatExercise(nodeId: string, exerciseId: string): void {
    const node = nodes.value.find(n => n.id === nodeId)
    const exercise = node?.exercises.find(e => e.id === exerciseId)
    if (node && exercise) logDone(node, exercise)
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


  /** Restaura a etapa a partir do template da trilha ativa (no-op se não for trilha padrão). */
  function resetSectionToDefault(nodeId: string): void {
    const key = trails.activeTrail?.defaultKey
    if (!key) return
    const node = nodes.value.find(n => n.id === nodeId)
    const defaultNode = TRAIL_TEMPLATES[key].nodes.find(n => n.id === nodeId)
    if (!node || !defaultNode) return
    node.title = defaultNode.title
    node.exercises = JSON.parse(JSON.stringify(defaultNode.exercises))
    node.completed = false
    saveToStorage()
  }

  /** Reset diário: zera os concluídos de todas as trilhas. */
  function resetDaily(): void {
    trails.resetAllCompletion()
    showCompletionCelebration.value = false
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
    // A cópia é outro item: editar uma não muda a original
    copy.itemId = `it-${copy.id}`
    copy.name = `${copy.name} (cópia)`
    copy.completed = false
    node.exercises.splice(idx + 1, 0, copy)
    node.completed = isNodeDone(node)
    saveToStorage()
    return copy.id
  }

  /** Tira o card da etapa; o item fica (na biblioteca, se nenhuma outra o usar). */
  function stashExercise(nodeId: string, exerciseId: string): void {
    const card = nodes.value.find(n => n.id === nodeId)?.exercises.find(e => e.id === exerciseId)
    if (!card) return
    trails.remember(card, nodes.value.find(n => n.id === nodeId)?.title)
    removeExercise(nodeId, exerciseId)
  }

  /** Coloca um item da biblioteca na etapa e retorna o id do card. */
  function addFromLibrary(nodeId: string, itemId: string): string | null {
    const node = nodes.value.find(n => n.id === nodeId)
    const item = trails.items[itemId]
    if (!node || !item) return null
    const id = `${nodeId}-${Date.now()}`
    node.exercises.push({ ...toCard(item, { id }), itemId })
    node.completed = isNodeDone(node)
    saveToStorage()
    return id
  }

  /** Aplica a lista de etapas editada e devolve as anteriores (para o "Desfazer"). */
  function applyStages(drafts: StageDraft[], trailId = trails.activeTrail?.id): RoadmapNode[] | null {
    const t = trails.trails.find(x => x.id === trailId)
    if (!t) return null
    const previous = JSON.parse(JSON.stringify(t.nodes)) as RoadmapNode[]
    const { nodes: next, removed } = applyDrafts(t.nodes, drafts, trails.items)
    for (const r of removed) trails.remember(r.card, r.stage)
    trails.updateNodes(t.id, next)
    return previous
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
    celebratedTrailId,
    triggerCelebration,
    dismissCelebration,
    toggleExercise,
    repeatExercise,
    addExercise,
    createCard,
    duplicateExercise,
    stashExercise,
    addFromLibrary,
    applyStages,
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
