<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch, type Directive } from 'vue'
import { usePlayerStore } from '@/stores/player'
import { useMapCollapsed } from '@/composables/useMapCollapsed'
import { useStages } from './useStages'
import StageMapPath from './StageMapPath.vue'
import StagesDialog from './StagesDialog.vue'

/**
 * Trilha: no desktop, mapa vertical animado que pode ser recolhido para um trilho fino;
 * no mobile (≤ 900px), faixa compacta que abre a trilha completa num bottom sheet.
 */
const playerStore = usePlayerStore()
const stages = useStages()
const doneCount = computed(() => stages.value.filter(s => s.completed).length)
const { collapsed, toggle } = useMapCollapsed()

// Sem barra de rolagem, o degradê na borda de baixo avisa que há mais etapas
type MoreEl = HTMLElement & { __more?: () => void }
const vMore: Directive<MoreEl> = {
  mounted(el) {
    const update = () => el.classList.toggle('more', el.scrollHeight - el.clientHeight - el.scrollTop > 4)
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    const watchSizes = () => { ro?.observe(el); for (const c of el.children) ro?.observe(c) }
    // recolher/expandir troca o filho observado
    const mo = new MutationObserver(() => { watchSizes(); update() })
    mo.observe(el, { childList: true })
    el.addEventListener('scroll', update, { passive: true })
    watchSizes()
    update()
    el.__more = () => { ro?.disconnect(); mo.disconnect(); el.removeEventListener('scroll', update) }
  },
  unmounted(el) { el.__more?.() },
}

// ============ BOTTOM SHEET (MOBILE) ============
const sheetOpen = ref(false)

const editingStages = ref(false)
function editStages() {
  sheetOpen.value = false
  editingStages.value = true
}

// Tooltip do trilho recolhido: fixed para escapar do overflow do painel
const railTip = ref<{ text: string; done: boolean; top: number; left: number } | null>(null)
function showRailTip(e: Event, st: { title: string; completed: boolean }) {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  railTip.value = { text: st.title, done: st.completed, top: r.top + r.height / 2, left: r.right + 12 }
}
function hideRailTip() { railTip.value = null }
const openBtn = ref<HTMLButtonElement | null>(null)
const closeBtn = ref<HTMLButtonElement | null>(null)

// O sheet cresce com o conteúdo até 85% da tela: o mapa precisa saber esse teto para caber nele
const sheetSpace = ref(0)
function measureSheet() {
  const el = sheetEl.value
  const head = el?.querySelector<HTMLElement>('.sheet-head')
  if (!el || !head) return
  sheetSpace.value = Math.floor(parseFloat(getComputedStyle(el).maxHeight) - head.offsetHeight - (el.offsetHeight - el.clientHeight))
}
async function openSheet() {
  sheetOpen.value = true
  await nextTick()
  measureSheet()
  closeBtn.value?.focus()
}
function closeSheet() {
  if (!sheetOpen.value) return
  sheetOpen.value = false
  openBtn.value?.focus()
}
function selectFromSheet(index: number) {
  playerStore.goTo(index)
  closeSheet()
}
const sheetEl = ref<HTMLElement | null>(null)

/**
 * Enquanto o sheet está aberto, captura o teclado na `window` (fase de captura):
 * Esc fecha, Tab circula só dentro do sheet e nenhuma tecla chega aos atalhos globais da etapa.
 */
function onSheetKeydown(e: KeyboardEvent) {
  e.stopPropagation()
  if (e.key === 'Escape') {
    e.preventDefault()
    closeSheet()
    return
  }
  if (e.key !== 'Tab' || !sheetEl.value) return
  const items = Array.from(sheetEl.value.querySelectorAll<HTMLElement>('button, a[href]'))
  if (!items.length) return
  const first = items[0]!
  const last = items[items.length - 1]!
  const inside = sheetEl.value.contains(document.activeElement)
  if (e.shiftKey && (!inside || document.activeElement === first)) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && (!inside || document.activeElement === last)) {
    e.preventDefault()
    first.focus()
  }
}
watch(sheetOpen, open => {
  if (open) window.addEventListener('resize', measureSheet)
  else window.removeEventListener('resize', measureSheet)
  if (open) window.addEventListener('keydown', onSheetKeydown, true)
  else window.removeEventListener('keydown', onSheetKeydown, true)
})
onUnmounted(() => {
  window.removeEventListener('keydown', onSheetKeydown, true)
  window.removeEventListener('resize', measureSheet)
})

let mq: MediaQueryList | null = null
function onBreakpoint(e: MediaQueryListEvent) {
  if (!e.matches) sheetOpen.value = false
}
onMounted(() => {
  mq = window.matchMedia('(max-width: 900px)')
  mq.addEventListener('change', onBreakpoint)
})
onUnmounted(() => mq?.removeEventListener('change', onBreakpoint))

watch(sheetOpen, open => document.body.classList.toggle('sheet-lock', open))
onUnmounted(() => document.body.classList.remove('sheet-lock'))
</script>

<template>
  <nav id="stage-map-panel" class="stage-map" :class="{ collapsed }" aria-label="Trilha">
    <!-- Desktop: botão recolher/expandir -->
    <button
      type="button"
      class="collapse-btn"
      :aria-expanded="!collapsed"
      aria-controls="stage-map-panel"
      :aria-label="collapsed ? 'Expandir trilha' : 'Recolher trilha'"
      v-tooltip="collapsed ? 'Expandir trilha' : 'Recolher trilha'"
      @click="toggle"
    >
      <span class="chev" aria-hidden="true">‹</span>
    </button>

    <!-- Só o miolo rola: o botão fica por cima da barra de rolagem, na borda -->
    <div v-more class="map-scroll">
    <!-- Desktop expandido: mapa vertical animado -->
    <StageMapPath v-if="!collapsed" class="map-path" fit @select="playerStore.goTo" />

    <!-- Desktop recolhido: trilho fino -->
    <ol v-else class="map-rail">
      <li v-for="(st, i) in stages" :key="st.id">
        <span v-if="i > 0" class="rail-line" :class="{ done: stages[i - 1]!.completed }" aria-hidden="true"></span>
        <button
          type="button"
          class="rail-node"
          :class="{ active: st.active, done: st.completed }"
          :aria-label="`Etapa ${st.index + 1}: ${st.title}`"
          :aria-current="st.active ? 'step' : undefined"
          @click="playerStore.goTo(st.index)"
          @mouseenter="showRailTip($event, st)"
          @focus="showRailTip($event, st)"
          @mouseleave="hideRailTip"
          @blur="hideRailTip"
          @keydown.esc="hideRailTip"
        >
          <template v-if="st.completed">✓</template><template v-else>{{ st.index + 1 }}</template>
        </button>
      </li>
    </ol>
    </div>
    <!-- Editar as etapas direto na trilha: espelha o recolher, sem tirar altura do mapa; no celular fica no sheet -->
    <button type="button" class="stages-btn" aria-label="Editar etapas" v-tooltip="'Editar etapas'" @click="editStages">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" /></svg>
    </button>
    <StagesDialog v-if="editingStages" @close="editingStages = false" />

    <Teleport to="body">
      <div v-if="collapsed && railTip" class="rail-tip" role="tooltip" aria-hidden="true" :style="{ top: `${railTip.top}px`, left: `${railTip.left}px` }">
        <span class="rail-tip-status" :class="{ done: railTip.done }">{{ railTip.done ? 'Concluída' : 'Etapa' }}</span>
        {{ railTip.text }}
      </div>
    </Teleport>

    <!-- Mobile: faixa horizontal -->
    <div class="map-strip">
      <button type="button" class="strip-arrow" aria-label="Etapa anterior" :disabled="playerStore.isFirstNode" @click="playerStore.prevNode()">‹</button>
      <button
        ref="openBtn"
        type="button"
        class="strip-open"
        aria-haspopup="dialog"
        :aria-label="`Ver trilha completa — etapa ${(playerStore.activeNodeIndex ?? 0) + 1} de ${stages.length}, ${doneCount} concluídas hoje`"
        @click="openSheet"
      >
        <span class="strip-nodes" aria-hidden="true">
          <template v-for="(st, i) in stages" :key="st.id">
            <span v-if="i > 0" class="strip-line" :class="{ done: stages[i - 1]!.completed }"></span>
            <span class="strip-node" :class="{ active: st.active, done: st.completed }">
              <template v-if="st.completed">✓</template><template v-else>{{ st.index + 1 }}</template>
            </span>
          </template>
        </span>
      </button>
      <button type="button" class="strip-arrow" aria-label="Próxima etapa" :disabled="playerStore.isLastNode" @click="playerStore.nextNode()">›</button>
    </div>

    <!-- Mobile: trilha completa em bottom sheet -->
    <Teleport to="body">
      <Transition name="sheet">
        <div v-if="sheetOpen" class="sheet-backdrop" @click.self="closeSheet">
          <div class="sheet" role="dialog" aria-modal="true" ref="sheetEl" aria-label="Trilha completa">
            <div class="sheet-head">
              <span class="sheet-grip" aria-hidden="true"></span>
              <button type="button" class="sheet-close sheet-edit" @click="editStages">Editar etapas</button>
              <button ref="closeBtn" type="button" class="sheet-close" @click="closeSheet">Fechar</button>
            </div>
            <div v-more class="sheet-body">
              <StageMapPath :space="sheetSpace" @select="selectFromSheet" />
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </nav>
</template>

<style scoped>
.stage-map {
  position: relative;
  flex: 0 0 240px;
  border-right: 1px solid var(--line);
  background: var(--map-bg);
  transition: flex-basis .25s ease;
}
.stage-map.collapsed { flex-basis: 64px; }
.map-scroll { position: absolute; inset: 0; overflow-y: auto; overflow-x: hidden; scrollbar-width: none; }
.map-scroll::-webkit-scrollbar { display: none; }

.stages-btn {
  position: absolute; top: 10px; left: 0; z-index: 2; width: 40px; height: 44px; padding: 0; display: flex; align-items: center; justify-content: center;
  border-radius: 0 10px 10px 0; background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text);
}
.stages-btn:hover { border-color: var(--text-muted); }
/* Trilho recolhido: abaixo do botão de expandir */
.collapsed .stages-btn { left: 12px; top: 56px; height: 40px; border-radius: 999px; }
.collapsed .map-rail { padding-top: 108px; }

.collapse-btn {
  position: absolute; top: 10px; right: 0; z-index: 2;
  width: 40px; height: 44px; border-radius: 10px 0 0 10px; padding: 0;
  background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text); font-size: var(--fs-title);
  display: flex; align-items: center; justify-content: center;
}
.collapse-btn:hover { border-color: var(--text-muted); }
.collapse-btn .chev { display: inline-block; transition: transform .25s; line-height: 1; }
.collapsed .collapse-btn { right: 12px; width: 40px; height: 40px; border-radius: 999px; }
.collapsed .collapse-btn .chev { transform: rotate(180deg); }

.map-rail { list-style: none; margin: 0; padding: 60px 0 24px; display: flex; flex-direction: column; align-items: center; }
.map-rail li { display: flex; flex-direction: column; align-items: center; }
.rail-line { width: 2px; height: 18px; background: var(--line-2); transition: background-color .3s; }
.rail-line.done { background: var(--ok); }
.rail-node {
  width: 40px; height: 40px; border-radius: 999px; padding: 0; border: 2px solid var(--line-strong); background: var(--surface-node); color: var(--text-muted);
  display: flex; align-items: center; justify-content: center; font-size: var(--fs-label); font-weight: 600;
  transition: border-color .3s, color .3s, background-color .3s;
}
.rail-node:not(.active):hover { border-color: var(--text-muted); color: var(--text); }
.rail-node.done { border-color: var(--ok); color: var(--ok-ink); }
.rail-node.active { width: 44px; height: 44px; border: 3px solid var(--accent); color: var(--accent-ink); background: var(--accent-tint); font-weight: 700; }

.map-strip { display: none; }
.more { -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 56px), transparent); mask-image: linear-gradient(to bottom, #000 calc(100% - 56px), transparent); }
.rail-tip {
  position: fixed; z-index: 60; transform: translateY(-50%); pointer-events: none; max-width: 240px;
  padding: 8px 12px; border-radius: 10px; background: var(--surface-1); border: 1px solid var(--line-2);
  -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); box-shadow: 0 6px 20px rgba(0, 0, 0, .35);
  color: var(--text-strong); font-size: var(--fs-label); font-weight: 600; line-height: 1.3;
  display: flex; flex-direction: column; gap: 2px; animation: rail-tip-in .14s ease-out;
}
.rail-tip::before {
  content: ''; position: absolute; left: -5px; top: 50%; width: 8px; height: 8px; transform: translateY(-50%) rotate(45deg);
  background: var(--surface-1); border-left: 1px solid var(--line-2); border-bottom: 1px solid var(--line-2);
}
.rail-tip-status { font-size: var(--fs-caption); font-weight: 500; color: var(--text-muted); text-transform: uppercase; letter-spacing: .06em; }
.rail-tip-status.done { color: var(--ok-ink); }
@keyframes rail-tip-in { from { opacity: 0; transform: translate(-4px, -50%); } }
@media (prefers-reduced-motion: reduce) { .rail-tip { animation: none; } }

@media (max-width: 900px) {
  .stage-map, .stage-map.collapsed { flex: none; border-right: 0; border-bottom: 1px solid var(--line); overflow: visible; background: radial-gradient(circle at 20% 50%, var(--map-glow) 0, var(--bg) 75%); }
  .collapse-btn, .map-scroll, .stages-btn { display: none; }
  .map-strip { display: flex; align-items: center; gap: 6px; padding: 12px 10px; }
  .strip-arrow {
    width: 44px; height: 44px; flex: none; border-radius: 999px; background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text); font-size: var(--fs-title-lg);
  }
  .strip-arrow:disabled { color: var(--text-dim); background: var(--surface-1); }
  .strip-open { flex: 1; min-width: 0; min-height: 44px; background: transparent; border: 0; padding: 0; border-radius: 12px; }
  .strip-open:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .strip-nodes { display: flex; align-items: center; justify-content: center; gap: 4px; }
  .strip-line { flex: 0 1 14px; min-width: 0; height: 2px; background: var(--line-2); transition: background-color .3s; }
  .strip-line.done { background: var(--ok); }
  .strip-node {
    width: 32px; height: 32px; flex: none; border-radius: 999px; border: 2px solid var(--line-strong); color: var(--text-muted);
    display: flex; align-items: center; justify-content: center; font-size: var(--fs-label);
    transition: border-color .3s, color .3s;
  }
  .strip-node.done { border-color: var(--ok); color: var(--ok-ink); }
  .strip-node.active { width: 38px; height: 38px; border: 3px solid var(--accent); color: var(--accent-ink); font-weight: 700; }
}

.sheet-backdrop {
  position: fixed; inset: 0; z-index: 50; background: var(--scrim);
  display: flex; align-items: flex-end; justify-content: center;
}
.sheet {
  width: 100%; max-height: 85vh; max-height: 85dvh; display: flex; flex-direction: column;
  background: var(--map-bg); border: 1px solid var(--line-2); border-bottom: 0; border-radius: 20px 20px 0 0;
}
.sheet-head { position: relative; display: flex; justify-content: flex-end; align-items: center; padding: 10px 12px 0; }
.sheet-edit { margin-right: auto; }
.sheet-grip { position: absolute; left: 50%; top: 8px; width: 40px; height: 4px; margin-left: -20px; border-radius: 4px; background: var(--line-2); }
.sheet-close {
  min-height: 44px; padding: 0 16px; border-radius: 999px; background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text); font-size: var(--fs-body);
}
.sheet-body { overflow-y: auto; overflow-x: hidden; display: flex; justify-content: center; padding-bottom: env(safe-area-inset-bottom); scrollbar-width: none; }
.sheet-body::-webkit-scrollbar { display: none; }

.sheet-enter-active, .sheet-leave-active { transition: opacity .25s ease; }
.sheet-enter-active .sheet, .sheet-leave-active .sheet { transition: transform .25s ease; }
.sheet-enter-from, .sheet-leave-to { opacity: 0; }
.sheet-enter-from .sheet, .sheet-leave-to .sheet { transform: translateY(100%); }

@media (prefers-reduced-motion: reduce) {
  .stage-map, .collapse-btn .chev, .rail-line, .rail-node, .strip-line, .strip-node { transition: none; }
  .sheet-enter-active, .sheet-leave-active, .sheet-enter-active .sheet, .sheet-leave-active .sheet { transition: none; }
}
</style>

<style>
body.sheet-lock { overflow: hidden; }
</style>
