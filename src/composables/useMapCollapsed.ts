import { ref, watch, type Ref } from 'vue'

/** Chave do localStorage com a preferência de trilha recolhida ('1' | '0'). */
const KEY = 'trilha-canto-map-collapsed'

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

/** Estado compartilhado (singleton de módulo) da trilha recolhida no desktop. */
const collapsed = ref(read())

watch(
  collapsed,
  v => {
    try {
      localStorage.setItem(KEY, v ? '1' : '0')
    } catch {
      /* storage indisponível: mantém só em memória */
    }
  },
  { flush: 'sync' },
)

export function useMapCollapsed(): { collapsed: Ref<boolean>; toggle(): void } {
  return {
    collapsed,
    toggle: () => {
      collapsed.value = !collapsed.value
    },
  }
}
