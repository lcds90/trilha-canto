<script setup lang="ts">
/**
 * Moldura de um painel da coluna de apoio da prática (desktop):
 * alça para arrastar (ou Alt+↑/↓ no teclado), título e botão de recolher.
 * No mobile a alça e as setas ficam sempre visíveis (sem hover).
 */
import { onUnmounted, ref, watch } from 'vue'

const props = defineProps<{
  panelId: string
  title: string
  collapsed: boolean
  canUp: boolean
  canDown: boolean
  dragging?: boolean
}>()

const emit = defineEmits<{
  (e: 'toggle'): void
  (e: 'move', dir: -1 | 1): void
  (e: 'grab', ev: PointerEvent): void
}>()

/** Clique em qualquer parte livre do cabeçalho recolhe/expande; botões internos mantêm a própria ação. */
function onHeadClick(ev: MouseEvent) {
  if ((ev.target as HTMLElement).closest('button, a, input, select')) return
  emit('toggle')
}

/** Durante a animação de abrir/fechar o conteúdo é recortado; aberto, volta a poder transbordar (tooltips). */
const animating = ref(false)
let animTimer: number | null = null
watch(() => props.collapsed, () => {
  animating.value = true
  if (animTimer !== null) clearTimeout(animTimer)
  animTimer = window.setTimeout(() => (animating.value = false), 460)
})
onUnmounted(() => { if (animTimer !== null) clearTimeout(animTimer) })

function onKey(ev: KeyboardEvent) {
  if (!ev.altKey || (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown')) return
  ev.preventDefault()
  emit('move', ev.key === 'ArrowUp' ? -1 : 1)
}
</script>

<template>
  <section class="pf" :class="{ collapsed, dragging }" :data-panel="panelId" :aria-label="title">
    <header class="pf-head" @click="onHeadClick">
      <button
        type="button"
        class="pf-grip"
        :aria-label="`Mover ${title} (Alt + setas)`"
        :aria-keyshortcuts="'Alt+ArrowUp Alt+ArrowDown'"
        @pointerdown="emit('grab', $event)"
        @keydown="onKey"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="9" cy="6" r="1.6" /><circle cx="15" cy="6" r="1.6" /><circle cx="9" cy="12" r="1.6" />
          <circle cx="15" cy="12" r="1.6" /><circle cx="9" cy="18" r="1.6" /><circle cx="15" cy="18" r="1.6" />
        </svg>
      </button>
      <h2 class="pf-title">{{ title }}</h2>
      <slot name="actions" />
      <span class="pf-moves">
        <button type="button" class="pf-icon" :disabled="!canUp" :aria-label="`Subir ${title}`" @click="emit('move', -1)">↑</button>
        <button type="button" class="pf-icon" :disabled="!canDown" :aria-label="`Descer ${title}`" @click="emit('move', 1)">↓</button>
      </span>
      <button
        type="button"
        class="pf-icon pf-toggle"
        :aria-expanded="!collapsed"
        :aria-label="collapsed ? `Expandir ${title}` : `Recolher ${title}`"
        @click="emit('toggle')"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </button>
    </header>
    <div class="pf-collapse" :class="{ clipped: collapsed || animating }" :inert="collapsed || undefined">
      <div class="pf-body"><slot /></div>
    </div>
  </section>
</template>

<style scoped>
.pf {
  display: flex; flex-direction: column; min-height: 0; min-width: 0; border-radius: 14px;
  background: var(--surface-1); border: 1px solid var(--line-3);
  transition: box-shadow .15s ease, border-color .15s ease, opacity .15s ease;
}
.pf.collapsed { flex: none !important; }
.pf.dragging { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-tint); opacity: .85; }
.pf-head { cursor: pointer; user-select: none; flex: none; display: flex; align-items: center; gap: 6px; padding: 6px 8px 6px 6px; min-height: 48px; }
/* width: 0 tira o texto do cálculo de largura mínima: o título corta em vez de esticar os cards */
.pf-title { flex: 1; width: 0; min-width: 0; margin: 0; font-family: var(--font-display); font-size: var(--fs-title); line-height: 1.25; color: var(--text-strong); align-self: center;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pf-grip {
  display: inline-flex; width: 28px; height: 32px; flex: none; align-items: center; justify-content: center;
  border: 0; border-radius: 8px; background: transparent; color: var(--text-dim); cursor: grab; touch-action: none;
}
.pf-grip:hover, .pf-grip:focus-visible { color: var(--accent); background: var(--surface-2); }
.pf.dragging .pf-grip { cursor: grabbing; }
.pf-icon {
  width: 32px; height: 32px; flex: none; display: inline-flex; align-items: center; justify-content: center;
  border-radius: 8px; border: 1px solid transparent; background: transparent; color: var(--text-soft); font-size: var(--fs-label);
}
.pf-icon:hover:not(:disabled) { background: var(--surface-2); border-color: var(--line-2); color: var(--text); }
.pf-icon:disabled { opacity: .3; }
.pf-toggle svg { transition: transform .42s cubic-bezier(0.22, 1, 0.36, 1); }
.pf.collapsed .pf-toggle svg { transform: rotate(-90deg); }
.pf-moves { display: inline-flex; }
.pf-collapse {
  display: grid; grid-template-rows: minmax(0, 1fr); min-height: 0; min-width: 0;
  /* Abrindo: a altura vai primeiro e o conteúdo surge (de 0 a 1) até o fim da expansão */
  transition: grid-template-rows .42s cubic-bezier(0.22, 1, 0.36, 1), opacity .3s ease .14s;
}
/* Fechando: o conteúdo some rápido antes da altura terminar de recolher */
.pf.collapsed .pf-collapse { grid-template-rows: minmax(0, 0fr); opacity: 0; transition: grid-template-rows .42s cubic-bezier(0.22, 1, 0.36, 1), opacity .16s ease; }
.pf-collapse.clipped { overflow: hidden; }
.pf-body { min-height: 0; min-width: 0; overflow-x: clip; padding: 0 14px 14px; }

@media (min-width: 901px) {
  /* As setas aparecem ao passar o mouse ou focar: alternativa ao arraste sem poluir o cabeçalho */
  .pf-moves { opacity: 0; transition: opacity .15s ease; }
  .pf:hover .pf-moves, .pf:focus-within .pf-moves { opacity: 1; }
}
@media (prefers-reduced-motion: reduce) {
  .pf, .pf-toggle svg, .pf-moves, .pf .pf-collapse, .pf.collapsed .pf-collapse { transition: none; }
}
</style>
