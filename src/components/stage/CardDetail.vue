<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoutineStore } from '@/stores/routine'
import { usePlayerStore } from '@/stores/player'
import { useVoiceCoach } from '@/composables/useVoiceCoach'
import { usePanelLayout, type PanelId } from '@/composables/usePanelLayout'
import YouTubePlayer from '@/components/YouTubePlayer.vue'
import PanelFrame from './PanelFrame.vue'
import { MEDIA_LABEL, extraMedia, extractYouTubeId, formatTime, mainVideo } from '@/lib/media'
import type { MediaItem } from '@/types'

const routineStore = useRoutineStore()
const playerStore = usePlayerStore()
const voiceCoach = useVoiceCoach()

const node = computed(() => playerStore.activeNode)
const card = computed(() => playerStore.activeExercise)
const isVideo = computed(() => (card.value?.kind ?? 'video') === 'video')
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
    }, 400)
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

function onEnded() {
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
})

onUnmounted(() => {
  stopPoll()
  yt = null
})

// ============ MARCADORES ============
function addTimestampNow() {
  if (!node.value || !card.value) return
  const t = Math.floor(playerStore.videoTime)
  const list = [...(card.value.timestamps ?? []), { id: `ts-${Date.now()}`, t, label: 'Novo marcador' }]
  routineStore.updateExercise(node.value.id, card.value.id, { timestamps: list })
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
const slots = defineSlots<{
  toolbar?(props: { section: ToolbarSection }): unknown
  tuner?(): unknown
}>()
const panelLayout = usePanelLayout()
/** O painel de timer/BPM só existe no desktop; no mobile a barra de prática segue inteira. */
const desktopMq = window.matchMedia('(min-width: 901px)')
const isDesktop = ref(desktopMq.matches)
const onMq = (e: MediaQueryListEvent) => (isDesktop.value = e.matches)
desktopMq.addEventListener('change', onMq)
onUnmounted(() => desktopMq.removeEventListener('change', onMq))

const PANEL_TITLE: Record<PanelId, string> = { metronome: 'Metrônomo', notes: 'Anotações', markers: 'Marcadores', media: 'Mídias', tuner: 'Afinador e vocalizes' }

/** Painéis que se aplicam ao card atual, na ordem salva. */
const visiblePanels = computed<PanelId[]>(() =>
  panelLayout.layout.value.order.filter(id => {
    if (id === 'metronome') return isDesktop.value && !!slots.toolbar
    if (id === 'markers') return isVideo.value && !!videoId.value
    if (id === 'media') return !isVideo.value
    if (id === 'tuner') return !!slots.tuner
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
</script>

<template>
  <div v-if="card" class="detail">
    <!-- PALCO FIXO: barra de prática + mídia principal -->
    <div class="stage-col">
      <slot name="toolbar" :section="isDesktop ? 'head' : 'all'" />

      <!-- CARD DE VÍDEO -->
      <template v-if="isVideo">
        <div class="video-box">
          <YouTubePlayer
            v-if="videoId"
            :key="videoId"
            :video-id="videoId"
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
        <div v-if="videoId" class="seek" aria-hidden="true">
          <div class="seek-fill" :style="{ width: seekPct + '%' }"></div>
          <span v-for="m in timestamps" :key="m.id" class="tick" :style="{ left: tickLeft(m.t) }"></span>
        </div>
      </template>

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
          <button type="button" class="btn-outline" @click="addTimestampNow">+ Marcar em {{ formatTime(playerStore.videoTime) }}</button>
        </template>

        <slot v-if="id === 'metronome'" name="toolbar" section="meters" />

        <template v-else-if="id === 'notes'">
          <!-- eslint-disable-next-line vue/no-v-html -- HTML vem do próprio editor do usuário (TipTap) -->
          <div v-if="card.notes" class="rich" v-html="card.notes"></div>
          <p v-else class="hint">Sem anotações ainda. Clique em Editar para adicionar.</p>
        </template>

        <template v-else-if="id === 'markers'">
          <ul v-if="timestamps.length" class="ts-grid">
            <li v-for="m in timestamps" :key="m.id">
              <button type="button" class="ts-row" :class="{ on: currentTsId === m.id }" @click="playerStore.seekTo(m.t)">
                <span class="chip">{{ formatTime(m.t) }}</span>
                <span class="ts-label">{{ m.label }}</span>
              </button>
            </li>
          </ul>
          <p v-else class="hint">Toque em "+ Marcar" durante o vídeo para criar atalhos para os trechos importantes.</p>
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
.detail { display: flex; flex-direction: column; gap: 12px; }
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
.video-empty { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; color: var(--text-muted); font-size: var(--fs-body); }
.yt-big { width: 68px; height: 48px; border-radius: 12px; background: #E11D48; display: flex; align-items: center; justify-content: center; }
.seek { position: relative; height: 8px; border-radius: 99px; background: var(--line); }
.seek-fill { height: 8px; border-radius: 99px; background: #E11D48; transition: width .3s linear; }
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
.ts-label { font-size: var(--fs-label); }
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
.rich { font-size: var(--fs-lead); line-height: 1.6; color: var(--text-soft); }
.rich :deep(p) { margin: 0 0 .5em; }
.rich :deep(ul), .rich :deep(ol) { padding-left: 1.3em; margin: 0 0 .5em; }
.tip { margin-top: 14px; padding: 10px 12px; border-radius: 10px; background: var(--accent-tint); border: 1px solid var(--accent-line); color: var(--accent-ink-soft); font-size: var(--fs-body); }
.dialog-backdrop { position: fixed; inset: 0; background: var(--scrim); display: flex; align-items: center; justify-content: center; z-index: 100; padding: 16px; }
.lightbox { max-width: min(900px, 100%); display: flex; flex-direction: column; gap: 10px; align-items: center; color: var(--text-soft); }
.lightbox img { max-width: 100%; max-height: 75vh; border-radius: 12px; }
@media (max-width: 640px) { .ts-grid { grid-template-columns: 1fr; } }
/* Desktop: palco fixo (prática + vídeo) à esquerda, painéis reordenáveis à direita, tudo na altura da tela */
@media (min-width: 901px) {
  .detail { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) clamp(260px, 30%, 380px); gap: 14px; }
  .stage-col { display: flex; flex-direction: column; gap: 12px; min-height: 0; }
  .aside { display: flex; flex-direction: column; gap: 10px; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
  /* Só o corpo encolhe (e rola por dentro); o cabeçalho de cada painel nunca é cortado */
  .aside > .pf { flex: 0 1 auto; min-height: 46px; }
  .panel-notes { order: 0; }
  .ts-grid { grid-template-columns: 1fr; }
  .video-box, .ref-photo { flex: 1 1 0; min-height: 200px; max-height: none; aspect-ratio: auto; background: #000; }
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
}
</style>
