import { computed } from 'vue'
import { useMetronomeStore } from '@/stores/metronome'
import { usePlayerStore } from '@/stores/player'
import { formatTime, mainVideo } from '@/lib/media'

/** Uma única ação de "praticar": toca o vídeo do card ou, sem vídeo, roda o timer. */
export function usePractice() {
  const metronome = useMetronomeStore()
  const playerStore = usePlayerStore()

  const hasVideo = computed(() => (playerStore.activeExercise?.kind ?? 'video') === 'video' && !!mainVideo(playerStore.activeExercise))
  const practicing = computed(() => (hasVideo.value ? playerStore.isPlaying : metronome.isTimerRunning))
  // Card de vídeo: contagem regressiva do tempo restante do vídeo; senão, o timer do metrônomo
  const videoTotal = computed(() => playerStore.videoDuration || mainVideo(playerStore.activeExercise)?.duration || 0)
  const timerLabel = computed(() => {
    if (hasVideo.value && videoTotal.value > 0) return formatTime(Math.max(0, videoTotal.value - playerStore.videoTime))
    return metronome.timerDuration === 0 ? '∞' : metronome.timerRemainingFormatted
  })

  function togglePractice() {
    if (hasVideo.value) playerStore.togglePlay()
    else metronome.toggleTimer()
  }

  return { hasVideo, practicing, timerLabel, togglePractice }
}
