<script setup lang="ts">
import { useCardDone } from '@/composables/useCardDone'
import RepeatGlyph from './RepeatGlyph.vue'
import { computed, ref, toRef, watch } from 'vue'
import { useRoutineStore } from '@/stores/routine'
import { usePlayerStore } from '@/stores/player'
import { useTrailsStore } from '@/stores/trails'
import { cardDuration, extractYouTubeId, formatTime, mainVideo } from '@/lib/media'
import { checkVideos, type VideoStatus } from '@/lib/ytCache'
import type { Exercise } from '@/types'
import { useUndo } from '@/composables/useUndo'
import AnimatedNumber from '@/components/AnimatedNumber.vue'
import { useCardStagger } from '@/composables/useCardStagger'
import { collapseEnter, collapseLeave, leaveCard, popCard, pulse } from '@/composables/listMotion'

const emit = defineEmits<{ (e: 'completed', ev: MouseEvent, isActive: boolean): void }>()

const routineStore = useRoutineStore()
const playerStore = usePlayerStore()
const { offerUndo } = useUndo()
const trails = useTrailsStore()

// Praticar é o padrão; reordenar, duplicar e excluir ficam no modo de edição da rotina
const editing = toRef(playerStore, 'routineEditing')

const node = computed(() => playerStore.activeNode)
const cards = computed(() => node.value?.exercises ?? [])
const liveCount = computed(() => cards.value.length)

// ============ FILTRO ============
// Opções independentes: "Só YouTube" e "Só mídia" se excluem; ocultar concluídos
// se soma a elas. Nenhuma ativa = todos os cards.
type FilterKey = 'hideDone' | 'video' | 'media'
const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'hideDone', label: 'Ocultar concluídos' },
  { key: 'video', label: 'Só YouTube' },
  { key: 'media', label: 'Só mídia' },
]
const filterOpen = ref(false)
// Escolhas do filtro persistem entre sessões
const FILTER_STORAGE_KEY = 'trilha-canto:card-filters'
function loadFilters(): Set<FilterKey> {
  try {
    const raw = JSON.parse(localStorage.getItem(FILTER_STORAGE_KEY) ?? '[]')
    const keys = FILTERS.map(f => f.key)
    return new Set(Array.isArray(raw) ? raw.filter((k): k is FilterKey => keys.includes(k)) : [])
  } catch {
    return new Set()
  }
}
const active = ref<Set<FilterKey>>(loadFilters())
watch(active, f => {
  try { localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify([...f])) } catch { /* armazenamento indisponível */ }
})
function toggleFilter(k: FilterKey) {
  const next = new Set(active.value)
  if (next.has(k)) next.delete(k)
  else {
    next.add(k)
    if (k === 'video') next.delete('media')
    if (k === 'media') next.delete('video')
  }
  active.value = next
}
const visible = computed(() => {
  // No modo de edição a lista vem completa (para reordenar), sem apagar as escolhas salvas
  const f = editing.value ? new Set<FilterKey>() : active.value
  const only = f.has('video') ? 'video' : f.has('media') ? 'media' : null
  return cards.value
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => (!only || (c.kind ?? 'video') === only)
      && (!f.has('hideDone') || !c.completed))
})
// No modo de edição a lista precisa estar completa para reordenar
watch(editing, on => { if (on) filterOpen.value = false })

// Cascata dos cards: etapa, filtro, edição, ordem e conclusão (selecionar não reanima)
const root = ref<HTMLElement | null>(null)
useCardStagger(root, () => JSON.stringify([
  node.value?.id, editing.value, [...active.value],
  // em edição cada ação anima o próprio card; fora dela a ordem não conta (a troca de lugar já anima)
  editing.value ? null : visible.value.map(({ c }) => `${c.id}:${+!!c.completed}`).sort(),
]))
const enterCard = (el: Element, done: () => void) => (editing.value ? popCard(el, done) : done())
const cardEl = (id: string) => root.value?.querySelector(`[data-id="${CSS.escape(id)}"]`)

function meta(c: Exercise): string {
  const secs = cardDuration(c)
  const dur = secs !== null ? formatTime(secs) : ''
  const n = (c.kind ?? 'video') === 'video' ? (c.timestamps?.length ?? 0) : 0
  return [dur, n ? `${n} ${n === 1 ? 'trecho marcado' : 'trechos marcados'}` : ''].filter(Boolean).join(' · ')
}

function thumb(c: Exercise): string | null {
  if ((c.kind ?? 'video') === 'media') return c.referencePhotoUrl || null
  const url = mainVideo(c)?.url
  const id = url?.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{6,})/)?.[1]
  return id ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : null
}

// Saúde dos vídeos: checa em lote (cache de 7 dias) ao abrir a etapa
const health = ref<Record<string, VideoStatus>>({})
watch(() => cards.value.map(c => extractYouTubeId(mainVideo(c)?.url)).filter((x): x is string => !!x).join(','), async ids => {
  if (!ids) return
  const res = await checkVideos(ids.split(',')).catch(() => null)
  if (!res) return
  const next = { ...health.value }
  for (const [id, m] of res) next[id] = m.status
  health.value = next
}, { immediate: true })
function broken(c: Exercise): boolean {
  if ((c.kind ?? 'video') !== 'video') return false
  const id = extractYouTubeId(mainVideo(c)?.url)
  return !!id && !!health.value[id] && health.value[id] !== 'ok'
}

function move(from: number, to: number) {
  if (!node.value) return
  const activeId = playerStore.activeExercise?.id
  routineStore.reorderExercises(node.value.id, from, to)
  const idx = cards.value.findIndex(c => c.id === activeId)
  if (idx !== -1) playerStore.activeExerciseIndex = idx
}

const doneTap = useCardDone()
function toggleDone(c: Exercise, ev: MouseEvent) {
  if (!node.value) return
  // isActive: só o card selecionado dispara o auto-avanço
  if (doneTap(node.value.id, c)) emit('completed', ev, playerStore.activeExercise?.id === c.id)
}

function edit(i: number, c: Exercise) {
  playerStore.selectCard(i)
  playerStore.editingCardId = c.id
  pulse(cardEl(c.id))
}

function duplicate(c: Exercise) {
  if (!node.value) return
  const id = routineStore.duplicateExercise(node.value.id, c.id)
  const idx = cards.value.findIndex(x => x.id === id)
  if (idx !== -1) playerStore.selectCard(idx)
}

// Guardados nesta edição: já saíram da etapa, mas seguem à vista (com "Desfazer") até Pronto
const stashed = ref<{ card: Exercise; index: number }[]>([])
watch([editing, () => node.value?.id], () => (stashed.value = []))

function stash(i: number, c: Exercise) {
  if (!node.value) return
  const card = JSON.parse(JSON.stringify(c)) as Exercise
  routineStore.stashExercise(node.value.id, c.id)
  stashed.value.push({ card, index: i })
  playerStore.selectCard(Math.max(0, Math.min(i, cards.value.length - 1)))
}

function unstash(k: number) {
  const s = stashed.value[k]
  if (!node.value || !s) return
  routineStore.restoreExercise(node.value.id, s.card, s.index)
  stashed.value.splice(k, 1)
}

function remove(i: number, c: Exercise) {
  if (!node.value) return
  const nodeId = node.value.id
  const snapshot = JSON.parse(JSON.stringify(c)) as Exercise
  routineStore.removeExercise(nodeId, c.id)
  playerStore.selectCard(Math.max(0, Math.min(i, cards.value.length - 1)))
  // Item usado em outro lugar só sai daqui; senão é apagado de vez
  const elsewhere = !!c.itemId && trails.usageCount(c.itemId) > 0
  const item = c.itemId && !elsewhere ? trails.deleteItem(c.itemId) : null
  const message = elsewhere ? `"${c.name}" saiu só desta etapa: continua em outra trilha ou etapa` : `"${c.name}" excluído`
  offerUndo(message, () => {
    if (item) trails.restoreItem(item)
    routineStore.restoreExercise(nodeId, snapshot, i)
    if (playerStore.activeNode?.id === nodeId) playerStore.selectCard(i)
  })
}

// ============ DRAG & DROP ============
const dragFrom = ref<number | null>(null)
const dragOver = ref<number | null>(null)
function onDragStart(i: number, e: DragEvent) {
  dragFrom.value = i
  e.dataTransfer?.setData('text/plain', String(i))
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}
function onDrop(i: number) {
  if (dragFrom.value !== null) move(dragFrom.value, i)
  dragFrom.value = null
  dragOver.value = null
}
</script>

<template>
  <section ref="root" class="card-list" :class="{ editing }" aria-label="Exercícios da etapa">
    <!-- Teleportado para o bloco fixo do StageView (abas + cabeçalho com o mesmo fundo/blur) -->
    <Teleport defer to="#list-sticky-head">
    <div class="head">
      <h2 v-if="editing" class="mode-label"><span class="dot" aria-hidden="true"></span>Editando rotina</h2>
      <h2 v-else>Exercícios · <AnimatedNumber :value="liveCount" /></h2>
      <div class="head-actions">
        <button
          v-if="!editing && cards.length"
          type="button"
          class="btn-filter hb"
          data-tip="Filtrar"
          aria-label="Filtrar"
          :class="{ on: filterOpen || active.size }"
          :aria-expanded="filterOpen"
          aria-controls="card-filters"
          @click="filterOpen = !filterOpen"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" /></svg><span>Filtrar</span><span v-if="active.size" class="count" :aria-label="`${active.size} ativos`">{{ active.size }}</span>
        </button>
        <button v-if="editing" type="button" class="btn-new hb" data-tip="Novo card" aria-label="Novo card" @click="playerStore.editingCardId = 'new'">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg><span>Novo</span>
        </button>
        <button
          type="button"
          class="btn-edit hb"
          :class="{ on: editing, keep: editing }"
          :data-tip="editing ? 'Concluir edição' : 'Editar rotina'"
          :aria-label="editing ? 'Concluir edição' : 'Editar rotina'"
          :aria-pressed="editing"
          @click="editing = !editing"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path v-if="editing" d="M5 12.5l4.5 4.5L19 7.5" /><path v-else d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" /></svg><span>{{ editing ? 'Pronto' : 'Editar rotina' }}</span>
        </button>
      </div>
    </div>
    <Transition :css="false" @enter="collapseEnter" @leave="collapseLeave">
    <div v-if="filterOpen && !editing" id="card-filters" class="filters" role="group" aria-label="Filtrar exercícios">
      <button
        v-for="f in FILTERS"
        :key="f.key"
        type="button"
        class="chip"
        :class="[f.key, { on: active.has(f.key) }]"
        :aria-pressed="active.has(f.key)"
        @click="toggleFilter(f.key)"
      >{{ f.label }}</button>
      <button v-if="active.size" type="button" class="chip clear" @click="active = new Set()">Limpar</button>
    </div>
    </Transition>
    </Teleport>

    <!-- A chave troca com etapa, filtro e edição: aí a lista é outra, sem saída card a card -->
    <TransitionGroup :key="`${node?.id}|${editing}|${[...active]}`" tag="ul" move-class="card-move" :css="false" @enter="enterCard" @leave="leaveCard">
      <li
        v-for="{ c, i } in visible"
        :key="c.id"
        data-card
        :data-id="c.id"
        class="card"
        :class="{ selected: playerStore.activeExerciseIndex === i, done: c.completed, dragging: dragFrom === i, over: dragOver === i && dragFrom !== i }"
        :draggable="editing"
        @dragstart="onDragStart(i, $event)"
        @dragover.prevent="dragOver = i"
        @dragleave="dragOver === i && (dragOver = null)"
        @drop.prevent="onDrop(i)"
        @dragend="dragFrom = null; dragOver = null"
      >
        <div class="row">
          <span v-if="editing" class="grip" aria-hidden="true" v-tooltip="'Arraste para reordenar'">⋮⋮</span>
          <button type="button" class="pick" @click="playerStore.selectCard(i)">
            <span class="thumb" :style="thumb(c) ? { backgroundImage: `url(${thumb(c)})` } : undefined">
              <span v-if="(c.kind ?? 'video') === 'video'" class="yt"><svg width="9" height="9" viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg></span>
              <svg v-else-if="!thumb(c)" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" style="color: var(--info)" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="9" cy="9" r="2" /><path d="M21 15l-5-5L5 21" /></svg>
            </span>
            <span class="txt">
              <span class="title">{{ c.name }}</span>
              <span v-if="meta(c)" class="meta">{{ meta(c) }}</span>
              <span v-if="broken(c)" class="broken">Vídeo indisponível · troque o link</span>
            </span>
          </button>
          <button
            v-if="!editing"
            type="button"
            class="check"
            :class="{ on: c.completed }"
            :aria-label="c.completed ? `Repetir exercício ${c.name}` : `Marcar ${c.name} como feito`"
            :data-tip="c.completed ? 'Repetir exercício' : undefined"
            @click="toggleDone(c, $event)"
          ><RepeatGlyph v-if="c.completed" /><template v-else>✓</template></button>
        </div>
        <div v-if="editing" class="tools">
          <button type="button" class="tb" data-tip="Mover para cima" aria-label="Mover para cima" :disabled="i === 0" @click="move(i, i - 1)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
          </button>
          <button type="button" class="tb" data-tip="Mover para baixo" aria-label="Mover para baixo" :disabled="i === cards.length - 1" @click="move(i, i + 1)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6" /></svg>
          </button>
          <span class="sep" aria-hidden="true"></span>
          <button type="button" class="tb lbl" data-tip="Editar" aria-label="Editar" @click="edit(i, c)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></svg><span>Editar</span>
          </button>
          <button type="button" class="tb lbl" data-tip="Duplicar" aria-label="Duplicar" @click="duplicate(c)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg><span>Duplicar</span>
          </button>
          <button type="button" class="tb lbl" data-tip="Guardar na biblioteca" aria-label="Guardar na biblioteca" @click="stash(i, c)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="5" rx="1" /><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9" /><path d="M10 13h4" /></svg><span>Guardar</span>
          </button>
          <button type="button" class="tb lbl del" data-tip="Excluir" aria-label="Excluir" @click="remove(i, c)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg><span>Excluir</span>
          </button>
        </div>

      </li>
    </TransitionGroup>

    <ul v-if="editing && stashed.length" aria-label="Guardados na biblioteca">
      <li v-for="(s, k) in stashed" :key="s.card.id" class="card stashed">
        <span class="title">{{ s.card.name }}</span>
        <span class="meta">Vai para a biblioteca</span>
        <button type="button" class="tb" @click="unstash(k)">Desfazer</button>
      </li>
    </ul>

    <div v-if="cards.length && !visible.length" class="empty">Nenhum exercício com esses filtros. <button type="button" class="link" @click="active = new Set()">Limpar filtros</button></div>
    <div v-if="!cards.length" class="empty">Nenhum exercício nesta etapa ainda. Toque em Editar rotina e adicione um vídeo do YouTube.</div>
  </section>
</template>

<style scoped>
.card-list { display: flex; flex-direction: column; gap: 10px; }
.head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.head h2 { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
/* Botões do cabeçalho: ícone + rótulo; no desktop com mouse viram só ícone com tooltip */
.hb { position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
.hb svg { width: 16px; height: 16px; flex: none; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
@media (hover: none), (max-width: 640px) {
  .head-actions { flex-shrink: 0; }
  .hb { padding: 0 10px; }
}
@media (hover: hover) and (pointer: fine) and (min-width: 641px) {
  .hb:not(.keep) { width: 40px; padding: 0; }
  .hb:not(.keep) > span:not(.count) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .hb .count { position: absolute; top: -6px; right: -6px; }
  .hb:not(.on):hover { border-color: var(--text-dim); color: var(--text-strong); }
  .hb::after {
    content: attr(data-tip); position: absolute; top: calc(100% + 8px); right: 0; transform: translateY(-4px);
    padding: 5px 8px; border-radius: 6px; background: var(--surface-1); border: 1px solid var(--line-2); color: var(--text-strong);
    font-size: var(--fs-caption); font-weight: 600; letter-spacing: 0; text-transform: none; white-space: nowrap; pointer-events: none; opacity: 0; z-index: 20;
    transition: opacity .12s, transform .12s;
  }
  .hb:hover::after, .hb:focus-visible::after { opacity: 1; transform: translateY(0); transition-delay: .25s; }
}
h2 { font-size: var(--fs-label); letter-spacing: .08em; text-transform: uppercase; color: var(--text-dim); font-weight: 600; }
.head-actions { display: flex; gap: 8px; margin-left: auto; }
/* Celular: título numa linha e os botões embaixo, à esquerda */
@media (max-width: 640px) {
  .head h2 { flex-basis: 100%; }
  .head-actions { margin-left: 0; }
}
.btn-edit { white-space: nowrap; height: 40px; padding: 0 14px; border-radius: 10px; background: transparent; border: 1px solid var(--line-2); color: var(--text-soft); font-weight: 600; font-size: var(--fs-body); }
.btn-edit.on { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
.mode-label { display: flex; align-items: center; gap: 8px; color: var(--accent-ink); white-space: nowrap; }
.mode-label .dot { width: 8px; height: 8px; border-radius: 999px; background: var(--accent); box-shadow: 0 0 8px var(--accent); }
.card-list.editing .card { border-style: dashed; border-color: var(--accent-line); }
.card-list.editing .card.selected { border-style: solid; border-color: var(--accent); }
.btn-filter { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; height: 40px; padding: 0 12px; border-radius: 10px; background: transparent; border: 1px solid var(--line-2); color: var(--text-soft); font-weight: 600; font-size: var(--fs-body); }
.btn-filter.on { border-color: var(--accent-line); color: var(--text-strong); }
.btn-filter .count { min-width: 18px; height: 18px; padding: 0 5px; border-radius: 999px; background: var(--accent); color: var(--on-accent); font-size: var(--fs-caption); line-height: 18px; text-align: center; }
.filters { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.chip { height: 32px; padding: 0 12px; border-radius: 999px; background: var(--surface-1); border: 1px solid var(--line-2); color: var(--text-soft); font-size: var(--fs-label); font-weight: 600; }
.chip.on { background: var(--accent-tint); border-color: var(--accent); color: var(--text-strong); }
.chip.video.on { background: color-mix(in srgb, #E11D48 18%, transparent); border-color: #E11D48; }
.chip.hideDone.on { background: color-mix(in srgb, #15803D 30%, transparent); border-color: #22C55E; }
.chip.clear { background: transparent; border-color: transparent; color: var(--text-dim); }
.empty .link { background: none; border: 0; padding: 0; color: var(--accent-ink); font: inherit; text-decoration: underline; }
.btn-new { white-space: nowrap; height: 40px; padding: 0 14px; border-radius: 10px; background: transparent; border: 1px solid var(--line-2); color: var(--text-soft); font-weight: 600; font-size: var(--fs-body); }
/* Grade fluida: com a lista larga (desktop) os cards se reorganizam em colunas */
ul { list-style: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: 8px; align-items: start; }
.card {
  padding: 12px; border-radius: 14px; background: var(--surface-1); border: 1px solid var(--line-3); color: var(--text-soft);
  transition: border-color .15s, background .15s, opacity .15s;
}
@media (hover: hover) { .card-list:not(.editing) .card:not(.selected):not(.done):hover { border-color: var(--line-strong); } }
.card.done { background: color-mix(in srgb, #14532D 38%, var(--surface-1)); border-color: color-mix(in srgb, #15803D 55%, transparent); }
.card.done .title { color: var(--text); }
.card.done .thumb { box-shadow: inset 0 0 0 1px color-mix(in srgb, #22C55E 45%, transparent); position: relative; overflow: hidden; }
/* Thumb concluída: véu verde escuro sobre a imagem/gradiente */
.card.done .thumb::after { content: ''; position: absolute; inset: 0; background: color-mix(in srgb, #14532D 55%, transparent); mix-blend-mode: multiply; }
.card.done .thumb > * { position: relative; z-index: 1; }
.card.done .yt { background: #15803D; }
.card.done .thumb > svg { color: #4ADE80 !important; }
.card.selected { background: var(--accent-tint); border-color: var(--accent); color: var(--text-strong); }
/* Selecionado + concluído: verde em vez de amarelo */
.card.selected.done { background: var(--ok-tint); border-color: var(--ok); box-shadow: 0 0 0 1px var(--ok); }
/* Foco do teclado dentro de um card concluído: verde mais escuro que a borda, em vez do amarelo global */
.card.done :focus-visible { outline-color: #15803D; }
.card.dragging { opacity: .4; }
/* Reordenar: os cards deslizam até o lugar novo (FLIP do TransitionGroup) */
.card.card-move { transition: transform .35s cubic-bezier(.22, 1, .36, 1), border-color .15s, background .15s; }
.thumb { transition: filter .25s; }
@media (prefers-reduced-motion: reduce) { .card.card-move, .thumb { transition: none; } }
.card.over { border-style: dashed; border-color: var(--accent); }
.row { display: flex; align-items: center; gap: 10px; }
.grip { cursor: grab; color: var(--text-dim); font-size: var(--fs-lead); letter-spacing: -2px; }
.pick {
  flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; padding: 0; background: transparent; border: 0; color: inherit; text-align: left;
}
.thumb {
  width: 64px; height: 40px; flex: none; border-radius: 6px; background: linear-gradient(135deg, var(--thumb-a), var(--thumb-b)) center / cover;
  display: flex; align-items: center; justify-content: center;
}
.yt { width: 22px; height: 16px; border-radius: 4px; background: #E11D48; display: flex; align-items: center; justify-content: center; }
.txt { min-width: 0; }
.title { display: block; font-size: var(--fs-body); font-weight: 600; line-height: 1.3; }
.broken { display: block; margin-top: 2px; font-size: var(--fs-caption); font-weight: 600; color: var(--danger); }
.meta { display: block; font-size: var(--fs-caption); color: var(--text-dim); margin-top: 2px; }
.check {
  width: 44px; height: 44px; flex: none; border-radius: 999px; font-weight: 700; font-size: var(--fs-title); background: transparent; border: 2px solid var(--text-dim); color: var(--text-dim);
  transition: transform .15s;
}
.check:active { transform: scale(.9); }
.check.on { background: var(--ok); border-color: var(--ok); color: var(--on-accent); }
.tools { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--accent-line); }
.tb {
  position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  height: 36px; min-width: 40px; padding: 0 10px; border-radius: 8px; background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text-soft); font-size: var(--fs-label); font-weight: 600;
  transition: background .15s, border-color .15s, color .15s;
}
.tb svg { width: 16px; height: 16px; flex: none; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.tb:disabled { opacity: .4; }
.tb.lbl { flex: 1 1 auto; }
.tb.del { background: var(--danger-tint); border-color: var(--danger-line); color: var(--danger); }
.sep { display: none; }
/* Mobile/toque: rótulos por extenso, setas numa linha e ações dividindo a de baixo */
@media (hover: none), (max-width: 640px) {
  .tb.lbl { flex: 1 1 calc(50% - 3px); }
  .sep { display: block; flex-basis: 100%; height: 0; }
}
/* Desktop com mouse: só ícones, rótulo vira tooltip */
@media (hover: hover) and (pointer: fine) and (min-width: 641px) {
  .tb { width: 36px; min-width: 0; padding: 0; }
  .tb.lbl { flex: none; }
  .tb.lbl span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .tb.del { margin-left: auto; }
  .tb:not(:disabled):hover { background: var(--surface-1); border-color: var(--line-1, var(--text-dim)); color: var(--text-strong); }
  .tb.del:hover { background: var(--danger-tint); border-color: var(--danger); color: var(--danger); }
  .tb::after {
    content: attr(data-tip); position: absolute; bottom: calc(100% + 8px); left: 50%; transform: translate(-50%, 4px);
    padding: 5px 8px; border-radius: 6px; background: var(--surface-1); border: 1px solid var(--line-2); color: var(--text-strong);
    font-size: var(--fs-caption); font-weight: 600; white-space: nowrap; pointer-events: none; opacity: 0; z-index: 5;
    transition: opacity .12s, transform .12s;
  }
  .tb:not(:disabled):hover::after, .tb:focus-visible::after { opacity: 1; transform: translate(-50%, 0); transition-delay: .25s; }
}
.card.stashed { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; opacity: .6; border-style: dashed; }
.card.stashed .meta { flex: 1; }
.empty { padding: 24px; border-radius: 12px; border: 1px dashed var(--line-2); text-align: center; color: var(--text-muted); font-size: var(--fs-body); }
</style>
