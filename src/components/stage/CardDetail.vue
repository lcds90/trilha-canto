<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoutineStore } from '@/stores/routine'
import { usePlayerStore } from '@/stores/player'
import { useMetronomeStore } from '@/stores/metronome'
import { useVoiceCoach } from '@/composables/useVoiceCoach'
import { usePanelLayout, type PanelId } from '@/composables/usePanelLayout'
import YouTubePlayer from '@/components/YouTubePlayer.vue'
import PanelFrame from './PanelFrame.vue'
import IntervalTrainerModule from '@/components/IntervalTrainerModule.vue'
import MidiPracticeModule from '@/components/MidiPracticeModule.vue'
import RichTextEditor from '@/components/RichTextEditor.vue'
import { useDebouncedSave } from '@/composables/useDebouncedSave'
import { MEDIA_LABEL, extraMedia, extractYouTubeId, formatTime, mainVideo } from '@/lib/media'
import type { MediaItem } from '@/types'
import { useUndo } from '@/composables/useUndo'

const routineStore = useRoutineStore()
const { offerUndo } = useUndo()
function unmark(nodeId: string, cardId: string) {
  routineStore.toggleExercise(nodeId, cardId, false)
  offerUndo('Card desmarcado', () => routineStore.toggleExercise(nodeId, cardId, true))
}
const playerStore = usePlayerStore()
const voiceCoach = useVoiceCoach()

const node = computed(() => playerStore.activeNode)
const card = computed(() => playerStore.activeExercise)
const isVideo = computed(() => (card.value?.kind ?? 'video') === 'video')
const isIntervals = computed(() => card.value?.kind === 'intervals')
/** Card de teclado: vídeo do YouTube + prática no piano (MIDI, tela ou microfone). */
const isMidi = computed(() => card.value?.kind === 'midi')
const video = computed(() => mainVideo(card.value))
const videoId = computed(() => extractYouTubeId(video.value?.url))
const media = computed(() => extraMedia(card.value))
const duration = computed(() => video.value?.duration || 0)

const timestamps = computed(() => [...(card.value?.timestamps ?? [])].sort((a, b) => a.t - b.t))
const seekPct = computed(() => (duration.value ? Math.min(100, (playerStore.videoTime / duration.value) * 100) : 0))
/** Marcador "atual": o último cujo tempo já passou. */
const currentTsId = computed(() => {
  let id: string | null = null
  for (const m of timestamps.value) if (m.t <= playerStore.videoTime + 0.5) id = m.id
  return id
})

// ============ YOUTUBE ============
/** Subconjunto da API do player do YouTube usada aqui. */
interface YTPlayer {
  playVideo?: () => void
  pauseVideo?: () => void
  seekTo?: (t: number, allowSeekAhead: boolean) => void
  setVolume?: (v: number) => void
  getCurrentTime?: () => number
  getDuration?: () => number
}
let yt: YTPlayer | null = null
let poll: ReturnType<typeof setInterval> | null = null

function stopPoll() {
  if (poll) clearInterval(poll)
  poll = null
}

function onReady(p: YTPlayer) {
  yt = p
  yt.setVolume?.(playerStore.videoVolume)
  const d = Math.round(yt.getDuration?.() || 0)
  if (d > 0) playerStore.videoDuration = d
  if (d > 0 && video.value && !video.value.duration && node.value && card.value) {
    const list = (card.value.media ?? []).map(m => (m.id === video.value!.id ? { ...m, duration: d } : m))
    routineStore.updateExercise(node.value.id, card.value.id, { media: list })
  }
  if (playerStore.isPlaying) yt.playVideo?.()
}

function onState(state: number) {
  if (state === 1) {
    playerStore.isPlaying = true
    stopPoll()
    poll = setInterval(() => {
      if (yt?.getCurrentTime) playerStore.videoTime = yt.getCurrentTime()
      const total = yt?.getDuration?.() ?? 0
      if (!playerStore.videoDuration && total > 0) playerStore.videoDuration = total
      checkLoop()
    }, 250)
  } else {
    if (state === 2) playerStore.isPlaying = false
    stopPoll()
    if (yt?.getCurrentTime) playerStore.videoTime = yt.getCurrentTime()
  }
}

function markDone() {
  if (node.value && card.value && !card.value.completed) {
    routineStore.toggleExercise(node.value.id, card.value.id, true)
  }
}

function toggleRepeat() {
  if (node.value && card.value) routineStore.updateExercise(node.value.id, card.value.id, { loop: !card.value.loop })
}

function onEnded() {
  if (card.value?.loop) {
    markDone()
    playerStore.videoTime = 0
    yt?.seekTo?.(0, true)
    yt?.playVideo?.()
    return
  }
  playerStore.isPlaying = false
  voiceCoach.speak('Finalizado')
  markDone()
  if (playerStore.autoAdvance) {
    setTimeout(() => {
      playerStore.next()
      playerStore.isPlaying = true
    }, 1500)
  }
}

// Sincronizar com vídeo (opção do metrônomo): play/pausa do vídeo inicia/pausa o metrônomo
const metronomeStore = useMetronomeStore()
watch(() => playerStore.isPlaying, playing => {
  if (!metronomeStore.syncWithVideo || !videoId.value) return
  if (playing) metronomeStore.startTimer(true)
  else {
    metronomeStore.pauseTimer(true)
    metronomeStore.stop()
  }
})

watch(() => playerStore.isPlaying, playing => {
  if (!yt) return
  if (playing) yt.playVideo?.()
  else yt.pauseVideo?.()
})
watch(() => playerStore.videoVolume, v => yt?.setVolume?.(v))
watch(() => playerStore.seekRequest, req => {
  if (req && yt?.seekTo) yt.seekTo(req.t, true)
})
watch(videoId, () => {
  stopPoll()
  playerStore.videoTime = 0
  clearLoop()
})

onUnmounted(() => {
  stopPoll()
  yt = null
  notesSave.flush()
  if (savedTimer) clearTimeout(savedTimer)
  document.removeEventListener('visibilitychange', flushNotesOnHide)
  window.removeEventListener('pagehide', notesSave.flush)
})

// ============ ANOTAÇÕES (edição direta, salvamento com debounce) ============
interface NotesDraft { nodeId: string; cardId: string; html: string }
/** Rascunho local: cada tecla só mexe aqui; a store é gravada uma vez quando a digitação para. */
const notesDraft = ref(card.value?.notes ?? '')
const notesSaved = ref(false)
/** Há digitação ainda não gravada (mostra "Salvando…"). */
const notesPending = ref(false)
/** Muda a cada salvamento para reiniciar a animação do check. */
const notesSavedKey = ref(0)
let savedTimer: ReturnType<typeof setTimeout> | null = null

const notesSave = useDebouncedSave<NotesDraft>(({ nodeId, cardId, html }) => {
  notesPending.value = false
  const target = routineStore.nodes.find(n => n.id === nodeId)?.exercises.find(e => e.id === cardId)
  if (!target || (target.notes ?? '') === html) return
  routineStore.updateExercise(nodeId, cardId, { notes: html })
  // Só mostra o check se o card salvo ainda é o que está na tela
  if (card.value?.id !== cardId) return
  notesSaved.value = true
  notesSavedKey.value++
  if (savedTimer) clearTimeout(savedTimer)
  savedTimer = setTimeout(() => { notesSaved.value = false }, 4000)
}, 1200)

function onNotesInput(html: string): void {
  notesDraft.value = html
  if (!node.value || !card.value) return
  notesPending.value = true
  notesSaved.value = false
  notesSave.schedule({ nodeId: node.value.id, cardId: card.value.id, html })
}

// App em segundo plano/fechando (mobile nem sempre dispara blur): grava o pendente
function flushNotesOnHide(): void {
  if (document.visibilityState === 'hidden') notesSave.flush()
}
document.addEventListener('visibilitychange', flushNotesOnHide)
window.addEventListener('pagehide', notesSave.flush)

// Troca de card: grava o pendente do anterior e carrega as anotações do novo
watch(() => card.value?.id, () => {
  notesSave.flush()
  notesDraft.value = card.value?.notes ?? ''
  notesSaved.value = false
})
// Edição pelo formulário (botão Editar) atualiza o rascunho se não houver digitação pendente
watch(() => card.value?.notes, (v) => {
  if (!notesSave.hasPending()) notesDraft.value = v ?? ''
})

// ============ MARCADORES ============
function addTimestampNow() {
  if (!node.value || !card.value) return
  const t = Math.floor(playerStore.videoTime)
  const list = [...(card.value.timestamps ?? []), { id: `ts-${Date.now()}`, t, label: 'Novo marcador' }]
  routineStore.updateExercise(node.value.id, card.value.id, { timestamps: list })
}

// ============ REPETIR TRECHO (entre marcadores) ============
/** Repete do marcador `loopFromId` até o marcador `loopToId` ('end' = fim do vídeo), `times` vezes (0 = sem limite). */
const loopFromId = ref<string>('')
const loopToId = ref<string>('')
const loopTimes = ref(3)
const loopActive = ref(false)
const loopDone = ref(0)
const loopFromIdx = computed(() => timestamps.value.findIndex(m => m.id === loopFromId.value))
/** Marcadores possíveis como fim: os depois do início. */
const loopToOptions = computed(() => (loopFromIdx.value < 0 ? [] : timestamps.value.slice(loopFromIdx.value + 1)))
const loopA = computed(() => timestamps.value[loopFromIdx.value]?.t ?? null)
const loopB = computed(() => {
  if (loopA.value === null) return null
  if (loopToId.value === 'end') return duration.value || null
  return timestamps.value.find(m => m.id === loopToId.value)?.t ?? null
})
const loopValid = computed(() => loopA.value !== null && loopB.value !== null && loopB.value - loopA.value >= 1)

// Ao trocar o início, sugere o próximo marcador como fim.
watch(loopFromId, () => {
  clearLoop()
  loopToId.value = loopToOptions.value[0]?.id ?? 'end'
})
watch(loopToId, () => clearLoop())

function startLoop() {
  if (!loopValid.value) return
  loopDone.value = 0
  loopActive.value = true
  playerStore.seekTo(loopA.value!)
  playerStore.isPlaying = true
}

function clearLoop() {
  loopActive.value = false
  loopDone.value = 0
}

function checkLoop() {
  if (!loopActive.value || loopA.value === null || loopB.value === null) return
  if (playerStore.videoTime < loopB.value) return
  const times = Math.max(0, Math.floor(loopTimes.value || 0))
  loopDone.value++
  if (times > 0 && loopDone.value >= times) {
    // Última volta concluída: segue o vídeo normalmente.
    loopActive.value = false
    voiceCoach.speak('Repetições concluídas')
    return
  }
  yt?.seekTo?.(loopA.value, true)
  playerStore.videoTime = loopA.value
}

function tickLeft(t: number) {
  return duration.value ? Math.min(99, (t / duration.value) * 100) + '%' : '0%'
}

// ============ MÍDIAS ============
const previewMedia = ref<MediaItem | null>(null)
function openMedia(m: MediaItem) {
  if (m.type === 'image') previewMedia.value = m
  else window.open(m.url, '_blank', 'noopener')
}

// ============ PAINÉIS REORDENÁVEIS (desktop) ============
/** Palco fixo (prática + mídia principal); os demais blocos viram painéis que o usuário ordena e recolhe. */
type ToolbarSection = 'all' | 'head' | 'meters'
/** Mostra o painel do afinador (só nas etapas de Vocalizes e Prática). Prop em vez de checar o slot: slots não são reativos num computed. */
const props = defineProps<{ showTuner?: boolean }>()

const slots = defineSlots<{
  toolbar?(props: { section: ToolbarSection }): unknown
  tuner?(): unknown
}>()
const panelLayout = usePanelLayout()

const PANEL_TITLE: Record<PanelId, string> = { metronome: 'Metrônomo', notes: 'Anotações', markers: 'Marcadores', media: 'Mídias', tuner: 'Afinador e vocalizes' }

/** Painéis que se aplicam ao card atual, na ordem salva. */
const visiblePanels = computed<PanelId[]>(() =>
  panelLayout.layout.value.order.filter(id => {
    if (id === 'metronome') return !!slots.toolbar
    if (id === 'markers') return (isVideo.value || isMidi.value) && !!videoId.value
    if (id === 'media') return !isVideo.value && !isIntervals.value && !isMidi.value
    if (id === 'tuner') return !!props.showTuner && !!slots.tuner
    return true
  }),
)

const announce = ref('')
function say(id: PanelId) {
  const pos = visiblePanels.value.indexOf(id) + 1
  announce.value = `${PANEL_TITLE[id]} movido para a posição ${pos} de ${visiblePanels.value.length}`
}
function step(id: PanelId, dir: -1 | 1) {
  panelLayout.step(id, dir, visiblePanels.value)
  say(id)
}

/** Coloca `id` na posição `to` entre os visíveis, mantendo os ocultos onde estão na ordem completa. */
function placeVisible(id: PanelId, to: number) {
  const vis = visiblePanels.value.filter(p => p !== id)
  vis.splice(to, 0, id)
  const full = [...panelLayout.layout.value.order]
  let k = 0
  const next = full.map(p => (visiblePanels.value.includes(p) ? vis[k++]! : p))
  panelLayout.layout.value = { ...panelLayout.layout.value, order: next }
}

const asideEl = ref<HTMLElement | null>(null)
const dragging = ref<PanelId | null>(null)
function onGrab(id: PanelId, ev: PointerEvent) {
  if (ev.button !== 0) return
  const handle = ev.currentTarget as HTMLElement
  handle.setPointerCapture(ev.pointerId)
  dragging.value = id
  const onMove = (e: PointerEvent) => {
    const els = [...(asideEl.value?.querySelectorAll<HTMLElement>('[data-panel]') ?? [])].filter(el => el.dataset.panel !== id)
    // Posição = quantos painéis (sem o arrastado) têm o meio acima do ponteiro.
    const to = els.filter(el => {
      const r = el.getBoundingClientRect()
      return r.top + r.height / 2 < e.clientY
    }).length
    if (visiblePanels.value.indexOf(id) !== to) placeVisible(id, to)
  }
  const onUp = () => {
    handle.removeEventListener('pointermove', onMove)
    handle.removeEventListener('pointerup', onUp)
    handle.removeEventListener('pointercancel', onUp)
    dragging.value = null
    say(id)
  }
  handle.addEventListener('pointermove', onMove)
  handle.addEventListener('pointerup', onUp)
  handle.addEventListener('pointercancel', onUp)
}

/** Painel saindo encolhe a altura até 0 (em vez de sumir de uma vez e puxar os de baixo num salto). */
function lockHeight(el: Element) {
  const h = el as HTMLElement
  h.style.height = `${h.offsetHeight}px`
  h.style.overflow = 'hidden'
}
function collapse(el: Element, done: () => void) {
  const h = el as HTMLElement
  void h.offsetHeight // força o reflow antes de animar
  h.style.height = '0px'
  h.style.marginTop = '-10px' // absorve o gap da coluna
  h.style.borderWidth = '0px'
  const end = (e: TransitionEvent) => {
    if (e.target !== h || e.propertyName !== 'height') return
    h.removeEventListener('transitionend', end)
    done()
  }
  h.addEventListener('transitionend', end)
  // Segurança: movimento reduzido ou transição interrompida
  window.setTimeout(done, 400)
}
</script>

<template>
  <div v-if="card" class="detail">
    <!-- PALCO FIXO: barra de prática + mídia principal -->
    <div class="stage-col">
      <slot name="toolbar" section="head" />
      <button v-if="card.completed && node" type="button" class="unmark" @click="unmark(node.id, card.id)">Desmarcar</button>

      <!-- CARD DE VÍDEO -->
      <template v-if="isVideo || isMidi">
        <div class="video-box" data-practice-video>
          <YouTubePlayer
            v-if="videoId"
            :video-id="videoId"
            :autoplay="playerStore.isPlaying"
            @ready="onReady"
            @state-change="onState"
            @ended="onEnded"
            @near-end="markDone"
          />
          <div v-else class="video-empty">
            <div class="yt-big"><svg width="22" height="22" viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg></div>
            <span>Nenhum vídeo ainda.</span>
            <button type="button" class="btn-ghost" @click="playerStore.editingCardId = card.id">Adicionar link do YouTube</button>
          </div>
        </div>
        <div v-if="videoId" class="seek" :class="{ 'has-badge': loopActive }" aria-hidden="true">
          <Transition name="fade">
          <div
            v-if="loopValid && duration"
            class="seek-loop"
            :class="{ active: loopActive }"
            :style="{ left: (loopA! / duration) * 100 + '%', width: ((loopB! - loopA!) / duration) * 100 + '%' }"
          >
            <Transition name="pop">
              <span v-if="loopActive" class="seek-loop-badge">↻ {{ loopDone + 1 }}{{ loopTimes > 0 ? `/${loopTimes}` : '' }}</span>
            </Transition>
          </div>
          </Transition>
          <div class="seek-fill" :style="{ width: seekPct + '%' }"></div>
          <span v-for="m in timestamps" :key="m.id" class="tick" :style="{ left: tickLeft(m.t) }"></span>
        </div>
        <button v-if="videoId" type="button" class="btn-outline repeat" :aria-pressed="!!card.loop" @click="toggleRepeat">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 2l4 4-4 4" /><path d="M3 11V9a3 3 0 0 1 3-3h15" /><path d="M7 22l-4-4 4-4" /><path d="M21 13v2a3 3 0 0 1-3 3H3" /></svg>
          Repetir música
        </button>
        <!-- CARD DE TECLADO: prática junto com o vídeo -->
        <MidiPracticeModule v-if="isMidi && node" :key="card.id" :node-id="node.id" :exercise="card" />
      </template>

      <!-- CARD DE TREINO DE INTERVALOS -->
      <IntervalTrainerModule v-else-if="isIntervals && node" :key="card.id" :node-id="node.id" :exercise="card" />

      <!-- CARD SEM VÍDEO -->
      <figure v-else class="ref-photo" :class="{ empty: !card.referencePhotoUrl }">
        <img v-if="card.referencePhotoUrl" :src="card.referencePhotoUrl" alt="Foto de referência" />
        <template v-else>
          <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" style="color: var(--info)" stroke-width="1.6" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="9" cy="9" r="2" /><path d="M21 15l-5-5L5 21" /></svg>
          <figcaption>Sem foto de referência</figcaption>
        </template>
        <span class="badge">Foto de referência</span>
        <button type="button" class="swap" @click="playerStore.editingCardId = card.id">{{ card.referencePhotoUrl ? 'Trocar foto' : 'Adicionar foto' }}</button>
      </figure>
    </div>

    <!-- COLUNA DE APOIO: painéis reordenáveis e recolhíveis (ordem salva no localStorage) -->
    <div ref="asideEl" class="aside">
      <TransitionGroup name="panel" @before-leave="lockHeight" @leave="collapse">
      <PanelFrame
        v-for="(id, i) in visiblePanels"
        :key="id"
        :panel-id="id"
        :class="`panel-${id}`"
        :title="id === 'markers' ? `Marcadores · ${timestamps.length}` : id === 'media' ? `Mídias · ${media.length}` : PANEL_TITLE[id]"
        :collapsed="panelLayout.isCollapsed(id)"
        :can-up="i > 0"
        :can-down="i < visiblePanels.length - 1"
        :dragging="dragging === id"
        @toggle="panelLayout.toggleCollapsed(id)"
        @move="step(id, $event)"
        @grab="onGrab(id, $event)"
      >
        <template v-if="id === 'markers'" #actions>
          <Transition name="pop">
          <button
            v-if="loopActive"
            type="button"
            class="loop-pill"
            :aria-label="`Repetindo trecho, volta ${loopDone + 1}${loopTimes > 0 ? ' de ' + loopTimes : ''}. Parar repetição`"
            v-tooltip="'Parar repetição'"
            @click.stop="clearLoop"
          >↻ {{ loopDone + 1 }}{{ loopTimes > 0 ? `/${loopTimes}` : '' }}</button>
          </Transition>
          <button type="button" class="btn-outline btn-mark" :aria-label="`Marcar em ${formatTime(playerStore.videoTime)}`" @click.stop="addTimestampNow">+ {{ formatTime(playerStore.videoTime) }}</button>
        </template>

        <template v-else-if="id === 'notes'" #actions>
          <span class="sr-only" aria-live="polite">{{ notesSaved ? 'Anotações salvas' : '' }}</span>
          <Transition name="saved" mode="out-in">
            <span v-if="notesPending" key="saving" class="saving-badge" aria-hidden="true">
              <svg class="saving-pen" viewBox="0 0 24 24" width="18" height="18"><path d="M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3" /></svg>
              <span>Salvando</span><span class="saving-dots"><i></i><i></i><i></i></span>
            </span>
            <span v-else-if="notesSaved" :key="notesSavedKey" class="saved-badge" aria-hidden="true">
              <span class="saved-burst">
                <i v-for="n in 6" :key="n" :style="{ '--a': `${n * 60}deg` }"></i>
              </span>
              <svg class="saved-check" viewBox="0 0 24 24" width="22" height="22">
                <circle cx="12" cy="12" r="11" />
                <path d="M7 12.5l3.2 3.2L17 9" />
              </svg>
              <span class="saved-text">Salvo!</span>
            </span>
          </Transition>
        </template>

        <slot v-if="id === 'metronome'" name="toolbar" section="meters" />

        <template v-else-if="id === 'notes'">
          <div class="notes-edit" @focusout="notesSave.flush()">
            <RichTextEditor variant="inline" :model-value="notesDraft" @update:model-value="onNotesInput" />
          </div>
          <p v-if="!notesDraft || notesDraft === '<p></p>'" class="hint">Toque para escrever. Comece a linha com “- ” para virar lista; salvamos sozinho.</p>
        </template>

        <template v-else-if="id === 'markers'">
          <ul v-if="timestamps.length" class="ts-grid" :class="{ scroll: timestamps.length > 5 }">
            <li v-for="m in timestamps" :key="m.id" class="ts-item">
              <button type="button" class="ts-row" :class="{ on: currentTsId === m.id }" @click="playerStore.seekTo(m.t)">
                <span class="chip">{{ formatTime(m.t) }}</span>
                <span class="ts-label">{{ m.label }}</span>
              </button>
            </li>
          </ul>
          <p v-else class="hint">Toque em "+" durante o vídeo para criar atalhos para os trechos importantes.</p>

          <div v-if="timestamps.length" class="loop" :class="{ active: loopActive }">
            <span class="loop-title"><span v-if="loopActive" class="loop-dot" aria-hidden="true"></span>{{ loopActive ? 'Repetindo trecho' : 'Repetir trecho' }}</span>
            <div class="loop-row">
              <select v-model="loopFromId" class="loop-select" aria-label="Repetir a partir do marcador">
                <option value="" disabled>De…</option>
                <option v-for="m in timestamps" :key="m.id" :value="m.id">{{ formatTime(m.t) }} · {{ m.label }}</option>
              </select>
              <select v-model="loopToId" class="loop-select" aria-label="Repetir até o marcador" :disabled="!loopFromId">
                <option v-for="m in loopToOptions" :key="m.id" :value="m.id">até {{ formatTime(m.t) }} · {{ m.label }}</option>
                <option value="end">até o fim do vídeo</option>
              </select>
              <label class="loop-times">
                <input v-model.number="loopTimes" type="number" min="0" max="99" inputmode="numeric" aria-label="Quantas vezes repetir (0 = sem limite)" />
                <span>×</span>
              </label>
              <button v-if="!loopActive" type="button" class="btn-outline loop-go" :disabled="!loopValid" @click="startLoop">Repetir</button>
              <button v-else type="button" class="btn-outline loop-go" @click="clearLoop">Parar</button>
            </div>
            <p class="hint" aria-live="polite">
              <template v-if="loopActive">Volta {{ loopDone + 1 }}{{ loopTimes > 0 ? ` de ${loopTimes}` : '' }} · {{ formatTime(loopA ?? 0) }}–{{ formatTime(loopB ?? 0) }}</template>
              <template v-else>Escolha o marcador de início e o de fim. 0 repete sem parar.</template>
            </p>
          </div>
        </template>

        <ul v-else-if="id === 'media'" class="media-grid">
          <li v-for="m in media" :key="m.id">
            <button type="button" class="media-tile" @click="openMedia(m)">
              <span class="mbadge" :class="m.type">{{ MEDIA_LABEL[m.type] }}</span>
              <span class="mlabel">{{ m.title || m.url }}</span>
            </button>
          </li>
          <li><button type="button" class="media-add" @click="playerStore.editingCardId = card.id">+ Adicionar mídia</button></li>
        </ul>

        <slot v-else-if="id === 'tuner'" name="tuner" />
      </PanelFrame>
      </TransitionGroup>

      <button v-if="!panelLayout.isDefault()" type="button" class="restore" @click="panelLayout.reset()">Restaurar ordem padrão</button>
      <p class="sr-only" aria-live="polite">{{ announce }}</p>
    </div>

    <div v-if="previewMedia" class="dialog-backdrop" @click.self="previewMedia = null">
      <figure class="lightbox">
        <img :src="previewMedia.url" :alt="previewMedia.title || 'Mídia'" />
        <figcaption>{{ previewMedia.title }}</figcaption>
        <button type="button" class="btn-ghost" @click="previewMedia = null">Fechar</button>
      </figure>
    </div>
  </div>
</template>

<style scoped>
.detail { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.stage-col, .aside { min-width: 0; }
.aside { display: flex; flex-direction: column; gap: 10px; }
/* Mobile: palco e coluna se dissolvem na pilha de antes (anotações primeiro) */
.stage-col, .aside { display: contents; }
.panel-notes { order: -1; }
:slotted(.toolbar-desktop) { order: -2; }
.restore { display: none; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.video-box {
  position: relative; aspect-ratio: 16 / 9; max-height: 420px; border-radius: 16px; overflow: hidden;
  background: linear-gradient(135deg, var(--thumb-a), var(--thumb-b)); border: 1px solid var(--line-3);
}
.video-empty { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; color: var(--text-soft); font-size: var(--fs-body); }
.yt-big { width: 68px; height: 48px; border-radius: 12px; background: #E11D48; display: flex; align-items: center; justify-content: center; }
.seek { position: relative; height: 8px; border-radius: 99px; background: var(--line); }
.seek-fill { height: 8px; border-radius: 99px; background: #E11D48; transition: width .3s linear; }
.seek { transition: margin-bottom .3s ease; }
.seek.has-badge { margin-bottom: 24px; }
.seek-loop {
  position: absolute; top: -4px; bottom: -4px; border-radius: 4px; pointer-events: none;
  border: 1px dashed var(--line-strong); background: transparent; z-index: 1;
  transition: left .35s ease, width .35s ease, border-color .3s ease, background-color .3s ease, border-width .3s ease;
}
.seek-loop.active { border: 2px solid var(--accent); background: var(--accent-tint); animation: loop-pulse 1.6s ease-in-out infinite; }
.seek-loop-badge {
  position: absolute; top: calc(100% + 4px); left: 50%; transform: translateX(-50%); white-space: nowrap;
  padding: 2px 7px; border-radius: 6px; background: var(--accent); color: var(--on-accent);
  font-family: var(--font-display); font-weight: 700; font-size: var(--fs-caption);
}
@keyframes loop-pulse { 50% { box-shadow: 0 0 0 3px var(--accent-tint); } }
@media (prefers-reduced-motion: reduce) { .seek-loop.active { animation: none; } }
.tick { position: absolute; top: -3px; width: 4px; height: 14px; border-radius: 2px; background: var(--accent); }
.eyebrow { font-size: var(--fs-caption); letter-spacing: .08em; text-transform: uppercase; color: var(--text-dim); margin-bottom: 6px; }
.btn-outline { height: 36px; padding: 0 12px; border-radius: 8px; background: var(--surface-2); border: 1px solid var(--line-strong); color: var(--text); font-size: var(--fs-label); font-weight: 600; }
.btn-ghost { height: 36px; padding: 0 12px; flex: none; border-radius: 8px; background: transparent; border: 1px solid var(--line-strong); color: var(--text-soft); font-size: var(--fs-label); }
.ts-grid { list-style: none; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.ts-row {
  width: 100%; min-height: 44px; display: flex; align-items: center; gap: 10px; padding: 6px 8px; border-radius: 10px;
  color: var(--text); background: var(--surface-2); border: 1px solid var(--line-2); text-align: left;
}
.ts-row.on { background: var(--accent-tint); border-color: var(--accent); }
.chip { flex: none; padding: 3px 7px; border-radius: 6px; font-family: var(--font-display); font-weight: 700; font-size: var(--fs-label); background: var(--line-2); color: var(--accent-ink); }
.ts-row.on .chip { background: var(--accent); color: var(--on-accent); }
.ts-label { font-size: var(--fs-label); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ts-grid.scroll { max-height: calc(3 * 44px + 2 * 6px); overflow-y: auto; overscroll-behavior: contain; padding-right: 4px; }
.btn-mark { flex: none; white-space: nowrap; }
.ts-item { display: flex; gap: 4px; min-width: 0; }
.ts-item .ts-row { flex: 1; min-width: 0; }
.loop-select { height: 36px; flex: 1 1 140px; min-width: 0; padding: 0 8px; border-radius: 8px; background: var(--surface-2); border: 1px solid var(--line-strong); color: var(--text); font-size: var(--fs-label); }
.loop-select:disabled { opacity: .4; }
.loop {
  margin-top: 10px; padding: 10px 0 0; border: 1px solid transparent; border-top-color: var(--line-2); border-radius: 0;
  background: transparent; transition: padding .3s ease, border-color .3s ease, border-radius .3s ease, background-color .3s ease, margin .3s ease; display: flex; flex-direction: column; gap: 6px; }
.loop-title { font-size: var(--fs-caption); letter-spacing: .08em; text-transform: uppercase; color: var(--text-dim); }
.loop-row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.loop-row .btn-outline { white-space: nowrap; }
.loop.active {
  margin-top: 12px; padding: 10px; border: 1px solid var(--accent); border-radius: 12px; background: var(--accent-tint);
}
.loop-title { transition: color .3s ease; }
.loop.active .loop-title { color: var(--accent-ink); display: inline-flex; align-items: center; gap: 6px; }
.loop-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); animation: loop-blink 1.2s ease-in-out infinite; }
@keyframes loop-blink { 50% { opacity: .3; } }
.loop.active .loop-go { border-color: var(--accent); color: var(--accent-ink); }
.loop-pill {
  flex: none; height: 28px; padding: 0 9px; border-radius: 99px; white-space: nowrap; cursor: pointer;
  background: var(--accent); color: var(--on-accent); border: 0; font-family: var(--font-display); font-weight: 700; font-size: var(--fs-caption);
}
.pop-enter-active, .pop-leave-active { transition: opacity .25s ease, transform .25s cubic-bezier(.16, 1, .3, 1); }
.pop-enter-from, .pop-leave-to { opacity: 0; transform: scale(.6); }
.seek-loop-badge.pop-enter-from, .seek-loop-badge.pop-leave-to { transform: translateX(-50%) scale(.6); }
.fade-enter-active, .fade-leave-active { transition: opacity .3s ease; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .loop-dot { animation: none; }
  .loop, .loop-title, .seek, .seek-loop, .pop-enter-active, .pop-leave-active, .fade-enter-active, .fade-leave-active { transition: none; }
}
.loop-go:disabled { opacity: .4; }
.unmark { align-self: flex-end; min-height: 40px; margin: -4px 0 0; padding: 0 12px; font: inherit; font-size: var(--fs-caption); color: var(--text-muted); background: none; border: 0; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }
.unmark:hover { color: var(--text); }
.repeat { align-self: flex-start; display: inline-flex; align-items: center; gap: 8px; min-height: 40px; }
.repeat[aria-pressed='true'] { background: var(--surface-2); border-color: var(--text-muted); color: var(--text-strong); }
.loop-times { display: inline-flex; align-items: center; gap: 4px; color: var(--text-soft); font-size: var(--fs-label); }
.loop-times input { width: 52px; height: 36px; padding: 0 6px; border-radius: 8px; background: var(--surface-2); border: 1px solid var(--line-strong); color: var(--text); text-align: center; }
.hint { font-size: var(--fs-label); color: var(--text-muted); line-height: 1.5; }
.ref-photo {
  position: relative; aspect-ratio: 16 / 9; max-height: 420px; border-radius: 16px; overflow: hidden; border: 1px solid var(--line-3);
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; background: var(--surface-1);
}
.ref-photo.empty { background: repeating-linear-gradient(45deg, var(--surface-2) 0 14px, var(--surface-1) 14px 28px); }
.ref-photo img { width: 100%; height: 100%; object-fit: contain; }
.ref-photo figcaption { font-size: var(--fs-body); color: var(--text-soft); }
.badge { position: absolute; left: 14px; top: 12px; padding: 4px 8px; border-radius: 6px; background: var(--info-tint); color: #7DD3FC; font-size: var(--fs-caption); font-weight: 600; }
.swap { position: absolute; right: 12px; top: 10px; height: 36px; padding: 0 12px; border-radius: 8px; background: color-mix(in srgb, var(--bg) 85%, transparent); border: 1px solid var(--line-strong); color: var(--text); font-size: var(--fs-label); }
.media-grid { list-style: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 8px; }
.media-tile, .media-add {
  width: 100%; height: 84px; padding: 10px; border-radius: 10px; display: flex; flex-direction: column; justify-content: space-between; align-items: flex-start; text-align: left;
}
.media-tile { background: var(--surface-2); border: 1px solid var(--line-2); }
.media-add { background: transparent; border: 1px dashed var(--line-strong); color: var(--text-soft); font-size: var(--fs-label); font-weight: 600; justify-content: center; align-items: center; }
.mbadge { padding: 2px 6px; border-radius: 5px; font-size: var(--fs-caption); font-weight: 700; background: var(--info-tint); color: #7DD3FC; }
.mbadge.audio { background: var(--warm-tint); color: var(--warm); }
.mbadge.pdf { background: var(--danger-tint); color: var(--danger); }
.mlabel { font-size: var(--fs-caption); line-height: 1.3; color: var(--text-soft); overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; word-break: break-all; }
/* Mobile-first: base compacta, amplia em telas maiores */
/* ---- "Salvando…" nas anotações ---- */
.saving-badge { display: inline-flex; align-items: center; gap: 5px; color: var(--text-soft); font-family: var(--font-display); font-weight: 700; font-size: var(--fs-caption); }
.saving-pen { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; transform-origin: 20% 80%; animation: saving-scribble .5s ease-in-out infinite alternate; }
.saving-dots { display: inline-flex; gap: 2px; align-items: flex-end; height: 10px; }
.saving-dots i { width: 3px; height: 3px; border-radius: 50%; background: currentColor; animation: saving-hop .9s ease-in-out infinite; }
.saving-dots i:nth-child(2) { animation-delay: .15s; }
.saving-dots i:nth-child(3) { animation-delay: .3s; }
@keyframes saving-scribble { from { transform: rotate(-12deg) translateX(-1px); } to { transform: rotate(8deg) translateX(1px); } }
@keyframes saving-hop { 0%, 60%, 100% { transform: translateY(0); opacity: .4; } 30% { transform: translateY(-5px); opacity: 1; } }

/* ---- Check de "salvo" nas anotações ---- */
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.saved-badge { position: relative; display: inline-flex; align-items: center; gap: 6px; color: #22c55e; font-family: var(--font-display); font-weight: 700; font-size: var(--fs-caption); }
.saved-check { overflow: visible; animation: saved-boing .6s cubic-bezier(.16, 1, .3, 1) both; }
.saved-check circle { fill: rgba(34, 197, 94, .18); stroke: #22c55e; stroke-width: 2; }
.saved-check path { fill: none; stroke: #22c55e; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 16; stroke-dashoffset: 16; animation: saved-draw .35s .3s ease-out forwards; }
.saved-text { animation: saved-slide .5s .4s cubic-bezier(.16, 1, .3, 1) both; }
.saved-burst { position: absolute; left: 11px; top: 50%; width: 0; height: 0; pointer-events: none; }
.saved-burst i { position: absolute; width: 5px; height: 5px; margin: -2.5px; border-radius: 50%; background: #22c55e; opacity: 0; animation: saved-confetti .7s .2s ease-out forwards; }
.saved-burst i:nth-child(3n+2) { background: var(--accent); }
.saved-burst i:nth-child(3n) { background: #8b5cf6; border-radius: 1px; }
@keyframes saved-boing { from { transform: scale(0) rotate(-90deg); } to { transform: scale(1) rotate(0); } }
@keyframes saved-draw { to { stroke-dashoffset: 0; } }
@keyframes saved-slide { from { opacity: 0; transform: translateX(-8px); } to { opacity: 1; transform: none; } }
@keyframes saved-confetti {
  0% { opacity: 1; transform: rotate(var(--a)) translateY(0) scale(1); }
  100% { opacity: 0; transform: rotate(var(--a)) translateY(-20px) scale(.3); }
}
.saved-enter-active { transition: opacity .15s ease; }
.saved-leave-active { transition: opacity .35s ease, transform .35s ease-in; }
.saved-enter-from, .saved-leave-to { opacity: 0; }
.saved-leave-to { transform: scale(.4) translateY(-6px); }
.notes-edit { margin-bottom: 6px; }
@media (prefers-reduced-motion: reduce) {
  .saved-check, .saved-check path, .saved-text { animation: none; stroke-dashoffset: 0; }
  .saved-burst { display: none; }
  .saving-pen, .saving-dots i { animation: none; }
  .saved-leave-active { transition: opacity .3s ease; }
  .saved-leave-to { transform: none; }
}
.rich { font-size: var(--fs-lead); line-height: 1.6; color: var(--text-soft); }
.rich :deep(p) { margin: 0 0 .5em; }
.rich :deep(ul), .rich :deep(ol) { padding-left: 1.3em; margin: 0 0 .5em; }
.tip { margin-top: 14px; padding: 10px 12px; border-radius: 10px; background: var(--accent-tint); border: 1px solid var(--accent-line); color: var(--accent-ink-soft); font-size: var(--fs-body); }
.dialog-backdrop { position: fixed; inset: 0; background: var(--scrim); display: flex; align-items: center; justify-content: center; z-index: 100; padding: 16px; }
.lightbox { max-width: min(900px, 100%); display: flex; flex-direction: column; gap: 10px; align-items: center; color: var(--text-soft); }
.lightbox img { max-width: 100%; max-height: 75vh; border-radius: 12px; }
@media (max-width: 640px) { .ts-grid { grid-template-columns: 1fr; } .ts-grid.scroll { max-height: calc(5 * 44px + 4 * 6px); } }
/* Desktop: palco fixo (prática + vídeo) à esquerda, painéis reordenáveis à direita, tudo na altura da tela */
@media (min-width: 901px) {
  .detail { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) clamp(260px, 30%, 380px); grid-template-rows: minmax(0, 1fr); gap: 14px; }
  .stage-col { display: flex; flex-direction: column; gap: 12px; min-height: 0; }
  .aside { display: flex; flex-direction: column; gap: 10px; min-height: 0; overflow-y: auto; scrollbar-width: none; }
  /* Rola sem barra visível (Chrome/Safari) */
  .aside::-webkit-scrollbar { display: none; }
  /* Painéis mantêm a altura do conteúdo (nenhum é espremido até sumir); quem rola é a coluna */
  .aside > .pf { flex: none; }
  .panel-notes { order: 0; }
  .ts-grid { grid-template-columns: 1fr; }
  .ts-grid.scroll { max-height: calc(5 * 44px + 4 * 6px); }
  .video-box, .ref-photo { flex: 1 1 0; min-height: 200px; max-height: none; aspect-ratio: auto; background: #000; }
  /* Fundo preto nos dois temas: texto claro fixo */
  .video-empty, .video-empty .btn-ghost { color: #E8EAF4; }
  .video-empty .btn-ghost { border-color: rgba(255, 255, 255, .4); }
  .restore {
    display: block; align-self: center; margin-top: auto; padding: 6px 10px; border: 0; border-radius: 8px;
    background: transparent; color: var(--text-dim); font-size: var(--fs-caption); text-decoration: underline;
  }
  .restore:hover { color: var(--text-soft); }
}
/* Telas médias: o cabeçalho do card ocupa a largura toda; vídeo e painéis dividem a linha de baixo */
@media (min-width: 901px) and (max-width: 1200px) {
  .detail { grid-template-columns: minmax(0, 1fr) 240px; grid-template-rows: auto minmax(0, 1fr) auto; gap: 10px 12px; }
  .stage-col { display: contents; }
  :slotted(.toolbar-desktop) { grid-column: 1 / -1; }
  .video-box, .ref-photo { grid-column: 1; grid-row: 2; }
  .seek { grid-column: 1; grid-row: 3; }
  .aside { grid-column: 2; grid-row: 2 / 4; }
  /* Card de teclado: a coluna de prática é estreita aqui, então o piano ocupa a largura toda, abaixo de vídeo e painéis */
  .detail:has(.midi) { grid-template-rows: auto minmax(0, 1fr) auto auto; }
  .midi { grid-column: 1 / -1; grid-row: 4; }
}
/* Painéis entram/saem (ex.: afinador ao trocar de etapa) e deslizam ao reordenar */
.panel-enter-active { transition: opacity .22s ease, transform .26s cubic-bezier(0.16, 1, 0.3, 1); }
.panel-leave-active { transition: opacity .18s ease, height .28s cubic-bezier(0.16, 1, 0.3, 1), margin-top .28s cubic-bezier(0.16, 1, 0.3, 1); }
.panel-enter-from { opacity: 0; transform: translateY(-8px) scale(.98); }
.panel-leave-to { opacity: 0; }
.panel-move { transition: transform .26s cubic-bezier(0.16, 1, 0.3, 1); }
@media (prefers-reduced-motion: reduce) {
  .panel-enter-active, .panel-move { transition: opacity .15s ease; transform: none; }
  .panel-leave-active { transition: opacity .15s ease, height .15s ease, margin-top .15s ease; }
}
</style>
