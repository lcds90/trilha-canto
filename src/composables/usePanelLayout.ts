import { ref, watch, type Ref } from 'vue'

/** Painéis da coluna de apoio da área de prática (desktop). */
export type PanelId = 'metronome' | 'notes' | 'markers' | 'media' | 'tuner'

export const DEFAULT_ORDER: PanelId[] = ['metronome', 'notes', 'markers', 'media', 'tuner']

/** Chave do localStorage; o sufixo de versão permite migrar o formato no futuro. */
const KEY = 'trilha-canto-practice-panels:v1'

export interface PanelLayout {
  order: PanelId[]
  collapsed: PanelId[]
}

const isPanel = (v: unknown): v is PanelId => DEFAULT_ORDER.includes(v as PanelId)

/** Normaliza o que veio do storage: descarta IDs desconhecidos/duplicados e acrescenta os novos no fim. */
export function normalize(raw: unknown): PanelLayout {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof PanelLayout, unknown>>
  const order = Array.isArray(obj.order) ? [...new Set(obj.order.filter(isPanel))] : []
  for (const id of DEFAULT_ORDER) if (!order.includes(id)) order.push(id)
  const collapsed = Array.isArray(obj.collapsed) ? [...new Set(obj.collapsed.filter(isPanel))] : []
  return { order, collapsed }
}

function read(): PanelLayout {
  try {
    const s = localStorage.getItem(KEY)
    return normalize(s ? JSON.parse(s) : null)
  } catch {
    return normalize(null)
  }
}

/** Estado compartilhado (singleton de módulo): um único layout para todos os cards. */
const layout = ref<PanelLayout>(read())

watch(
  layout,
  v => {
    try {
      localStorage.setItem(KEY, JSON.stringify(v))
    } catch {
      /* storage indisponível: mantém só em memória */
    }
  },
  { deep: true, flush: 'sync' },
)

export function usePanelLayout(): {
  layout: Ref<PanelLayout>
  /** Move `id` para a posição `to` da ordem completa. */
  moveTo(id: PanelId, to: number): void
  /** Move `id` uma posição entre os painéis `visible` (os que se aplicam ao card atual). */
  step(id: PanelId, dir: -1 | 1, visible: PanelId[]): void
  toggleCollapsed(id: PanelId): void
  isCollapsed(id: PanelId): boolean
  reset(): void
  isDefault(): boolean
} {
  function moveTo(id: PanelId, to: number) {
    const order = layout.value.order.filter(p => p !== id)
    order.splice(Math.max(0, Math.min(to, order.length)), 0, id)
    layout.value = { ...layout.value, order }
  }
  return {
    layout,
    moveTo,
    step(id, dir, visible) {
      const i = visible.indexOf(id)
      const target = visible[i + dir]
      if (i < 0 || !target) return
      // Troca com o vizinho visível, preservando a posição dos painéis ocultos.
      const order = [...layout.value.order]
      const a = order.indexOf(id)
      const b = order.indexOf(target)
      order[a] = target
      order[b] = id
      layout.value = { ...layout.value, order }
    },
    toggleCollapsed(id) {
      const c = layout.value.collapsed
      layout.value = { ...layout.value, collapsed: c.includes(id) ? c.filter(p => p !== id) : [...c, id] }
    },
    isCollapsed: id => layout.value.collapsed.includes(id),
    reset() {
      layout.value = { order: [...DEFAULT_ORDER], collapsed: [] }
    },
    isDefault: () =>
      !layout.value.collapsed.length && layout.value.order.every((p, i) => p === DEFAULT_ORDER[i]),
  }
}
