<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoutineStore } from '@/stores/routine'
import { usePlayerStore } from '@/stores/player'
import { useVoiceCoach } from '@/composables/useVoiceCoach'
import YouTubePlayer from '@/components/YouTubePlayer.vue'
import BreathTimer from './BreathTimer.vue'
import { MEDIA_LABEL, extraMedia, extractYouTubeId, formatTime, mainVideo } from '@/lib/media'
import type { BreathTimerConfig, MediaItem } from '@/types'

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

// ============ TIMER DE RESPIRAÇÃO ============
function updateBreath(patch: Partial<BreathTimerConfig>) {
  if (!node.value || !card.value?.breath) return
  routineStore.updateExercise(node.value.id, card.value.id, { breath: { ...card.value.breath, ...patch } })
}
function onBreathFinished() {
  if (node.value && card.value) routineStore.toggleExercise(node.value.id, card.value.id, true)
}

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
</script>

<template>
  <div v-if="card" class="detail">
    <BreathTimer v-if="card.breath" :key="card.id" :config="card.breath" @update="updateBreath" @finished="onBreathFinished" />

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

      <template v-if="videoId">
        <div class="seek" aria-hidden="true">
          <div class="seek-fill" :style="{ width: seekPct + '%' }"></div>
          <span v-for="m in timestamps" :key="m.id" class="tick" :style="{ left: tickLeft(m.t) }"></span>
        </div>

        <div class="panel">
          <div class="panel-head">
            <span class="eyebrow">Marcadores · {{ timestamps.length }}</span>
            <button type="button" class="btn-outline" @click="addTimestampNow">+ Marcar em {{ formatTime(playerStore.videoTime) }}</button>
          </div>
          <ul v-if="timestamps.length" class="ts-grid">
            <li v-for="m in timestamps" :key="m.id">
              <button type="button" class="ts-row" :class="{ on: currentTsId === m.id }" @click="playerStore.seekTo(m.t)">
                <span class="chip">{{ formatTime(m.t) }}</span>
                <span class="ts-label">{{ m.label }}</span>
              </button>
            </li>
          </ul>
          <p v-else class="hint">Toque em "+ Marcar" durante o vídeo para criar atalhos para os trechos importantes.</p>
        </div>
      </template>
    </template>

    <!-- CARD SEM VÍDEO -->
    <template v-else>
      <figure class="ref-photo" :class="{ empty: !card.referencePhotoUrl }">
        <img v-if="card.referencePhotoUrl" :src="card.referencePhotoUrl" alt="Foto de referência" />
        <template v-else>
          <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#7DD3FC" stroke-width="1.6" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="9" cy="9" r="2" /><path d="M21 15l-5-5L5 21" /></svg>
          <figcaption>Sem foto de referência</figcaption>
        </template>
        <span class="badge">Foto de referência</span>
        <button type="button" class="swap" @click="playerStore.editingCardId = card.id">{{ card.referencePhotoUrl ? 'Trocar foto' : 'Adicionar foto' }}</button>
      </figure>

      <div class="panel">
        <div class="eyebrow">Mídias · {{ media.length }}</div>
        <ul class="media-grid">
          <li v-for="m in media" :key="m.id">
            <button type="button" class="media-tile" @click="openMedia(m)">
              <span class="mbadge" :class="m.type">{{ MEDIA_LABEL[m.type] }}</span>
              <span class="mlabel">{{ m.title || m.url }}</span>
            </button>
          </li>
          <li><button type="button" class="media-add" @click="playerStore.editingCardId = card.id">+ Adicionar mídia</button></li>
        </ul>
      </div>
    </template>

    <!-- INSTRUÇÕES -->
    <div class="instructions">
      <div class="ins-head">
        <h2>{{ card.name }}</h2>
        <button type="button" class="btn-ghost" @click="playerStore.editingCardId = card.id">Editar</button>
      </div>
      <div class="eyebrow">Anotações</div>
      <!-- eslint-disable-next-line vue/no-v-html -- HTML vem do próprio editor do usuário (TipTap) -->
      <div v-if="card.notes" class="rich" v-html="card.notes"></div>
      <p v-else class="hint">Sem anotações ainda. Clique em Editar para adicionar.</p>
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
.video-box {
  position: relative; aspect-ratio: 16 / 9; max-height: 420px; border-radius: 16px; overflow: hidden;
  background: linear-gradient(135deg, #1A1F3D, #0D1024); border: 1px solid var(--line-3);
}
.video-empty { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; color: var(--text-muted); font-size: 14px; }
.yt-big { width: 68px; height: 48px; border-radius: 12px; background: #E11D48; display: flex; align-items: center; justify-content: center; }
.seek { position: relative; height: 8px; border-radius: 99px; background: var(--line); }
.seek-fill { height: 8px; border-radius: 99px; background: #E11D48; transition: width .3s linear; }
.tick { position: absolute; top: -3px; width: 4px; height: 14px; border-radius: 2px; background: var(--accent); }
.panel { padding: 14px; border-radius: 14px; background: var(--surface-1); border: 1px solid var(--line-3); }
.panel-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; flex-wrap: wrap; }
.eyebrow { font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: var(--text-dim); margin-bottom: 6px; }
.panel-head .eyebrow { margin: 0; }
.btn-outline { height: 36px; padding: 0 12px; border-radius: 8px; background: var(--surface-2); border: 1px solid var(--accent); color: var(--accent); font-size: 13px; font-weight: 600; }
.btn-ghost { height: 36px; padding: 0 12px; flex: none; border-radius: 8px; background: transparent; border: 1px solid #383E63; color: var(--text-soft); font-size: 13px; }
.ts-grid { list-style: none; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.ts-row {
  width: 100%; min-height: 44px; display: flex; align-items: center; gap: 10px; padding: 6px 8px; border-radius: 10px;
  color: var(--text); background: var(--surface-2); border: 1px solid var(--line-2); text-align: left;
}
.ts-row.on { background: #1F1C0A; border-color: var(--accent); }
.chip { flex: none; padding: 3px 7px; border-radius: 6px; font-family: var(--font-display); font-weight: 700; font-size: 13px; background: var(--line-2); color: var(--accent); }
.ts-row.on .chip { background: var(--accent); color: var(--surface-0); }
.ts-label { font-size: 13px; }
.hint { font-size: 13px; color: var(--text-muted); line-height: 1.5; }
.ref-photo {
  position: relative; aspect-ratio: 16 / 9; max-height: 420px; border-radius: 16px; overflow: hidden; border: 1px solid var(--line-3);
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; background: #0F1228;
}
.ref-photo.empty { background: repeating-linear-gradient(45deg, #121630 0 14px, #0F1228 14px 28px); }
.ref-photo img { width: 100%; height: 100%; object-fit: contain; }
.ref-photo figcaption { font-size: 14px; color: var(--text-soft); }
.badge { position: absolute; left: 14px; top: 12px; padding: 4px 8px; border-radius: 6px; background: #0C2A3A; color: #7DD3FC; font-size: 12px; font-weight: 600; }
.swap { position: absolute; right: 12px; top: 10px; height: 36px; padding: 0 12px; border-radius: 8px; background: rgba(8,10,22,.8); border: 1px solid #383E63; color: var(--text); font-size: 13px; }
.media-grid { list-style: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 8px; }
.media-tile, .media-add {
  width: 100%; height: 84px; padding: 10px; border-radius: 10px; display: flex; flex-direction: column; justify-content: space-between; align-items: flex-start; text-align: left;
}
.media-tile { background: var(--surface-2); border: 1px solid var(--line-2); }
.media-add { background: transparent; border: 1px dashed var(--accent); color: var(--accent); font-size: 13px; font-weight: 600; justify-content: center; align-items: center; }
.mbadge { padding: 2px 6px; border-radius: 5px; font-size: 11px; font-weight: 700; background: #0C2A3A; color: #7DD3FC; }
.mbadge.audio { background: #2A1F0A; color: #FDBA74; }
.mbadge.pdf { background: #2A1018; color: #FDA4AF; }
.mlabel { font-size: 12px; line-height: 1.3; color: var(--text-soft); overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; word-break: break-all; }
.instructions { padding: 20px 22px; border-radius: 16px; background: var(--surface-1); border: 1px solid var(--line-3); }
.ins-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.ins-head h2 { margin: 0 0 10px; font-family: var(--font-display); font-size: 22px; color: #fff; }
.rich { font-size: 15px; line-height: 1.6; color: var(--text-soft); }
.rich :deep(p) { margin: 0 0 .5em; }
.rich :deep(ul), .rich :deep(ol) { padding-left: 1.3em; margin: 0 0 .5em; }
.tip { margin-top: 14px; padding: 10px 12px; border-radius: 10px; background: #1F1C0A; border: 1px solid #4A400F; color: #FDE68A; font-size: 14px; }
.dialog-backdrop { position: fixed; inset: 0; background: rgba(4,5,12,.8); display: flex; align-items: center; justify-content: center; z-index: 100; padding: 16px; }
.lightbox { max-width: min(900px, 100%); display: flex; flex-direction: column; gap: 10px; align-items: center; color: var(--text-soft); }
.lightbox img { max-width: 100%; max-height: 75vh; border-radius: 12px; }
@media (max-width: 640px) { .ts-grid { grid-template-columns: 1fr; } }
</style>
