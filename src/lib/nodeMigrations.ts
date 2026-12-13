import type { RoadmapNode } from '@/types'
import { migrateExerciseCadence } from '@/lib/cadence'
import { BREATH_GUIDE } from '@/data/trailTemplates'

/** Uma etapa conta como concluída quando tem pelo menos 1 card concluído (etapa vazia nunca conclui). */
export function isNodeDone(node: Pick<RoadmapNode, 'exercises'>): boolean {
  return node.exercises.some(e => e.completed && !e.archived)
}

/** Recalcula `completed` de cada etapa (dados salvos com a regra antiga de "todos os cards"). */
export function recomputeCompletion(list: RoadmapNode[]): void {
  for (const node of list) node.completed = isNodeDone(node)
}

/** Preenche cards de respiração já salvos com o conteúdo do guia (sem sobrescrever o que o usuário escreveu). */
export function applyBreathGuide(nodes: RoadmapNode[]): void {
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

/** Migrações de carga dos nós salvos (kind, media, timestamps). */
export function migrateNodeShape(nodes: RoadmapNode[]): void {
  for (const node of nodes) {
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
}

/**
 * Normaliza nós vindos do armazenamento (local ou nuvem). `shape` aplica as migrações
 * de formato (só existiam para o localStorage); o guia de respiração vale para canto.
 */
export function normalizeNodes(nodes: RoadmapNode[], opts: { shape?: boolean; breathGuide?: boolean } = {}): RoadmapNode[] {
  if (opts.shape) migrateNodeShape(nodes)
  // A 5ª etapa do canto virou "Repertório" (só se o nome não foi trocado pela pessoa)
  for (const n of nodes) if (n.id === 'pratica' && n.title === 'Aplicação na Música') n.title = 'Repertório'
  if (opts.breathGuide) applyBreathGuide(nodes)
  else for (const n of nodes) for (const ex of n.exercises) migrateExerciseCadence(ex)
  recomputeCompletion(nodes)
  return nodes
}
