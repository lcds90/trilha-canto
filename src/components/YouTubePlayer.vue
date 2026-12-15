<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted, watch } from 'vue'
import { reportPlayerMeta } from '@/lib/ytCache'

/** Só o que usamos da IFrame API do YouTube. */
interface YTPlayer {
  destroy(): void
  loadVideoById(id: string): void
  cueVideoById(id: string): void
  playVideo(): void
  getDuration?(): number
  getCurrentTime?(): number
}
interface YTNamespace {
  Player: new (el: HTMLElement, options: object) => YTPlayer
  PlayerState: { PLAYING: number; CUED: number; ENDED: number }
}
const yt = window as Window & { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void }

const props = defineProps<{
  videoId: string
  autoplay?: boolean
}>()

const emit = defineEmits<{
  (e: 'ready', player: YTPlayer): void
  (e: 'stateChange', state: number): void
  (e: 'ended'): void
  (e: 'nearEnd'): void
}>()

const playerContainer = ref<HTMLElement | null>(null)
let player: YTPlayer | null = null
// Enquanto a API do YouTube sobe, mostra a capa do vídeo em vez de um vazio preto
const loading = ref(true)
const failed = ref(false)
const thumb = computed(() => `https://i.ytimg.com/vi/${props.videoId}/hqdefault.jpg`)
let timeCheckInterval: ReturnType<typeof setInterval> | null = null
// O iframe é reaproveitado entre vídeos: destruí-lo em tela cheia trava o botão do YouTube
let ready = false
let loadedId = ''
let pendingMeta = false

function loadYouTubeAPI() {
  return new Promise<void>((resolve) => {
    if (yt.YT?.Player) {
      resolve()
      return
    }
    const tag = document.createElement('script')
    tag.src = 'https://www.youtube.com/iframe_api'
    const firstScriptTag = document.getElementsByTagName('script')[0]
    firstScriptTag?.parentNode?.insertBefore(tag, firstScriptTag)

    yt.onYouTubeIframeAPIReady = () => {
      resolve()
    }
  })
}

function initPlayer() {
  if (!playerContainer.value) return

  if (player) {
    player.destroy()
  }

  loadedId = props.videoId
  player = new yt.YT!.Player(playerContainer.value, {
    videoId: props.videoId,
    playerVars: {
      autoplay: props.autoplay ? 1 : 0,
      rel: 0,
      modestbranding: 1,
      playsinline: 1,
    },
    events: {
      onReady: onPlayerReady,
      onStateChange: onPlayerStateChange,
      onError: (e: { data?: number }) => {
        loading.value = false; failed.value = true
        // 100 = removido/privado; 101/150 = dono bloqueou a incorporação
        if (e?.data === 100) reportPlayerMeta(props.videoId, { status: 'removed' }).catch(() => {})
        else if (e?.data === 101 || e?.data === 150) reportPlayerMeta(props.videoId, { status: 'blocked' }).catch(() => {})
      },
    }
  })
}

function announce() {
  if (!player) return
  emit('ready', player)
  // Duração real sem gastar cota da API
  const d = player.getDuration?.() ?? 0
  if (d > 0) reportPlayerMeta(props.videoId, { duration: d }).catch(() => {})
}

function swapVideo() {
  if (!player || !ready || loadedId === props.videoId) return
  loadedId = props.videoId
  pendingMeta = true
  stopTimeCheck()
  if (props.autoplay) player.loadVideoById(props.videoId)
  else player.cueVideoById(props.videoId)
}

function onPlayerReady() {
  ready = true
  loading.value = false
  if (loadedId !== props.videoId) return swapVideo()
  announce()
  if (props.autoplay) {
    player?.playVideo()
  }
}

function onPlayerStateChange(event: { data: number }) {
  emit('stateChange', event.data)
  const { PLAYING, CUED, ENDED } = yt.YT!.PlayerState
  if (pendingMeta && (event.data === PLAYING || event.data === CUED)) {
    pendingMeta = false
    announce()
  }

  if (event.data === PLAYING) {
    startTimeCheck()
  } else {
    stopTimeCheck()
  }

  if (event.data === ENDED) {
    emit('ended')
  }
}

function startTimeCheck() {
  stopTimeCheck()
  timeCheckInterval = setInterval(() => {
    if (player && player.getCurrentTime && player.getDuration) {
      const current = player.getCurrentTime()
      const total = player.getDuration()
      if (total > 0 && total - current <= 2) {
        emit('nearEnd')
      }
    }
  }, 1000)
}

function stopTimeCheck() {
  if (timeCheckInterval) {
    clearInterval(timeCheckInterval)
    timeCheckInterval = null
  }
}

watch(() => props.videoId, () => {
  failed.value = false
  swapVideo()
})

onMounted(async () => {
  // Sem rede a API nunca carrega: depois de 12s, avisa em vez de pulsar para sempre
  const giveUp = setTimeout(() => { if (loading.value) { loading.value = false; failed.value = true } }, 12000)
  await loadYouTubeAPI()
  clearTimeout(giveUp)
  initPlayer()
})

onUnmounted(() => {
  stopTimeCheck()
  if (player) {
    player.destroy()
  }
})
</script>

<template>
  <div class="youtube-wrapper">
    <div ref="playerContainer"></div>
    <Transition name="yt-fade">
      <div v-if="loading || failed" class="yt-cover" :class="{ failed }" role="status">
        <img :src="thumb" alt="" referrerpolicy="no-referrer" @error="($event.target as HTMLImageElement).style.display = 'none'" />
        <span v-if="failed" class="yt-msg">Não foi possível carregar o vídeo. Verifique a conexão.</span>
        <span v-else class="yt-dot" aria-label="Carregando vídeo"></span>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.youtube-wrapper {
  position: relative;
  width: 100%;
  height: 100%;
  display: block;
}
.youtube-wrapper :deep(iframe) {
  width: 100%;
  height: 100%;
  border: none;
  display: block;
}
.yt-cover {
  position: absolute; inset: 0; display: grid; place-items: center; overflow: hidden;
  background: var(--surface-1);
}
.yt-cover img {
  position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;
  filter: blur(6px) brightness(.45); transform: scale(1.06);
}
.yt-cover::after {
  content: ''; position: absolute; inset: 0;
  background: linear-gradient(100deg, transparent 30%, rgba(255, 255, 255, .06) 50%, transparent 70%);
  background-size: 220% 100%; animation: yt-shimmer 1.6s ease-in-out infinite;
}
.yt-cover.failed::after { display: none; }
.yt-dot {
  position: relative; z-index: 1; width: 44px; height: 44px; border-radius: 50%;
  border: 3px solid rgba(250, 204, 21, .25); border-top-color: var(--accent);
  animation: yt-spin .9s linear infinite;
}
.yt-msg {
  position: relative; z-index: 1; max-width: 32ch; padding: 0 16px; text-align: center;
  color: var(--text-soft); font-size: var(--fs-body); font-weight: 600;
}
@keyframes yt-shimmer { from { background-position: 120% 0 } to { background-position: -120% 0 } }
@keyframes yt-spin { to { transform: rotate(360deg) } }
.yt-fade-leave-active { transition: opacity .35s ease; }
.yt-fade-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .yt-cover::after, .yt-dot { animation: none; }
  .yt-fade-leave-active { transition: none; }
}
</style>
