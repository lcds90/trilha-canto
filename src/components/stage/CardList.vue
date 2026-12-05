<script setup lang="ts">
import { computed, ref, toRef, watch } from 'vue'
import { useRoutineStore } from '@/stores/routine'
import { usePlayerStore } from '@/stores/player'
import { cardDuration, extractYouTubeId, formatTime, mainVideo } from '@/lib/media'
import { checkVideos, type VideoStatus } from '@/lib/ytCache'
import type { Exercise } from '@/types'
import { useUndo } from '@/composables/useUndo'

const emit = defineEmits<{ (e: 'completed', ev: MouseEvent): void }>()

const routineStore = useRoutineStore()
const playerStore = usePlayerStore()
const { offerUndo } = useUndo()

// Praticar é o padrão; reordenar, duplicar e excluir ficam no modo de edição da rotina
const editing = toRef(playerStore, 'routineEditing')

const node = computed(() => playerStore.activeNode)
const cards = computed(() => node.value?.exercises ?? [])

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

function toggleDone(c: Exercise, ev: MouseEvent) {
  if (!node.value) return
  const willComplete = !c.completed
  routineStore.toggleExercise(node.value.id, c.id)
  if (willComplete) emit('completed', ev)
}

function edit(i: number, c: Exercise) {
  playerStore.selectCard(i)
  playerStore.editingCardId = c.id
}

function duplicate(c: Exercise) {
  if (!node.value) return
  const id = routineStore.duplicateExercise(node.value.id, c.id)
  const idx = cards.value.findIndex(x => x.id === id)
  if (idx !== -1) playerStore.selectCard(idx)
}

function remove(i: number, c: Exercise) {
  if (!node.value) return
  const nodeId = node.value.id
  const snapshot = JSON.parse(JSON.stringify(c)) as Exercise
  routineStore.removeExercise(nodeId, c.id)
  playerStore.selectCard(Math.max(0, Math.min(i, cards.value.length - 1)))
  offerUndo(`"${c.name}" excluído`, () => {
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
  <section class="card-list" :class="{ editing }" aria-label="Exercícios da etapa">
    <!-- Teleportado para o bloco fixo do StageView (abas + cabeçalho com o mesmo fundo/blur) -->
    <Teleport defer to="#list-sticky-head">
    <div class="head">
      <h2 v-if="editing" class="mode-label"><span class="dot" aria-hidden="true"></span>Editando rotina</h2>
      <h2 v-else>Exercícios · {{ cards.length }}</h2>
      <div class="head-actions">
        <button v-if="editing" type="button" class="btn-new" @click="playerStore.editingCardId = 'new'">+ Novo</button>
        <button type="button" class="btn-edit" :class="{ on: editing }" :aria-pressed="editing" @click="editing = !editing">
          {{ editing ? 'Pronto' : 'Editar rotina' }}
        </button>
      </div>
    </div>
    </Teleport>

    <ul>
      <li
        v-for="(c, i) in cards"
        :key="c.id"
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
          <span v-if="editing" class="grip" aria-hidden="true" title="Arraste para reordenar">⋮⋮</span>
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
            :aria-pressed="c.completed"
            :aria-label="c.completed ? `Desmarcar ${c.name}` : `Marcar ${c.name} como feito`"
            @click="toggleDone(c, $event)"
          >✓</button>
        </div>
        <div v-if="editing" class="tools">
          <button type="button" aria-label="Mover para cima" :disabled="i === 0" @click="move(i, i - 1)">↑</button>
          <button type="button" aria-label="Mover para baixo" :disabled="i === cards.length - 1" @click="move(i, i + 1)">↓</button>
          <button type="button" class="grow" @click="edit(i, c)">Editar</button>
          <button type="button" class="grow" @click="duplicate(c)">Duplicar</button>
          <button type="button" class="del" @click="remove(i, c)">Excluir</button>
        </div>
      </li>
    </ul>

    <div v-if="!cards.length" class="empty">Nenhum exercício nesta etapa ainda. Toque em Editar rotina e adicione um vídeo do YouTube.</div>
  </section>
</template>

<style scoped>
.card-list { display: flex; flex-direction: column; gap: 10px; }
.head { display: flex; align-items: center; justify-content: space-between; gap: 8px 12px; flex-wrap: wrap; }
h2 { font-size: var(--fs-label); letter-spacing: .08em; text-transform: uppercase; color: var(--text-dim); font-weight: 600; }
.head-actions { display: flex; gap: 8px; margin-left: auto; }
.btn-edit { white-space: nowrap; height: 40px; padding: 0 14px; border-radius: 10px; background: transparent; border: 1px solid var(--line-2); color: var(--text-soft); font-weight: 600; font-size: var(--fs-body); }
.btn-edit.on { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
.mode-label { display: flex; align-items: center; gap: 8px; color: var(--accent-ink); white-space: nowrap; }
.mode-label .dot { width: 8px; height: 8px; border-radius: 999px; background: var(--accent); box-shadow: 0 0 8px var(--accent); }
.card-list.editing .card { border-style: dashed; border-color: var(--accent-line); }
.card-list.editing .card.selected { border-style: solid; border-color: var(--accent); }
.btn-new { white-space: nowrap; height: 40px; padding: 0 14px; border-radius: 10px; background: transparent; border: 1px solid var(--line-2); color: var(--text-soft); font-weight: 600; font-size: var(--fs-body); }
/* Grade fluida: com a lista larga (desktop) os cards se reorganizam em colunas */
ul { list-style: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: 8px; align-items: start; }
.card {
  padding: 12px; border-radius: 14px; background: var(--surface-1); border: 1px solid var(--line-3); color: var(--text-soft);
  transition: border-color .15s, background .15s, opacity .15s;
}
.card.selected { background: var(--accent-tint); border-color: var(--accent); color: var(--text-strong); }
/* Selecionado + concluído: verde em vez de amarelo */
.card.selected.done { background: var(--ok-tint); border-color: var(--ok); box-shadow: 0 0 0 1px var(--ok); }
/* Foco do teclado dentro de um card concluído: verde mais escuro que a borda, em vez do amarelo global */
.card.done :focus-visible { outline-color: #15803D; }
.card.dragging { opacity: .4; }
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
.tools { display: flex; gap: 6px; margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--accent-line); }
.tools button {
  width: 40px; height: 36px; border-radius: 8px; background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text-soft); font-size: var(--fs-label);
}
.tools button:disabled { opacity: .4; }
.tools .grow { flex: 1; width: auto; color: var(--text); }
.tools .del { width: auto; padding: 0 12px; margin-left: 12px; background: var(--danger-tint); border-color: var(--danger-line); color: var(--danger); }
.empty { padding: 24px; border-radius: 12px; border: 1px dashed var(--line-2); text-align: center; color: var(--text-muted); font-size: var(--fs-body); }
</style>
