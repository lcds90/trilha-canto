<script setup lang="ts">
import { computed, ref } from 'vue'
import { useMetronomeStore } from '@/stores/metronome'
import { usePlayerStore } from '@/stores/player'
import { useRoutineStore } from '@/stores/routine'
import { mainVideo } from '@/lib/media'
import MetronomeWidget from '@/components/MetronomeWidget.vue'

const emit = defineEmits<{ (e: 'practice', ev: MouseEvent): void }>()

const metronome = useMetronomeStore()
const playerStore = usePlayerStore()
const routineStore = useRoutineStore()

const showSettings = ref(false)

const hasVideo = computed(() => (playerStore.activeExercise?.kind ?? 'video') === 'video' && !!mainVideo(playerStore.activeExercise))
const practicing = computed(() => (hasVideo.value ? playerStore.isPlaying : metronome.isTimerRunning))
const ringStyle = computed(() => ({
  background: `conic-gradient(var(--accent) ${metronome.timerProgress * 3.6}deg, var(--line-2) 0)`,
}))
const timerLabel = computed(() => (metronome.timerDuration === 0 ? '∞' : metronome.timerRemainingFormatted))

function practice(ev: MouseEvent) {
  if (hasVideo.value) playerStore.togglePlay()
  else metronome.toggleTimer()
  emit('practice', ev)
}

function completeStage() {
  const node = playerStore.activeNode
  if (!node) return
  routineStore.completeNode(node.id)
  if (!playerStore.isLastNode) setTimeout(() => playerStore.nextNode(), 700)
}
</script>

<template>
  <div class="toolbar">
    <button
      type="button"
      class="ring"
      :style="ringStyle"
      :aria-label="metronome.isTimerRunning ? 'Pausar timer' : 'Iniciar timer'"
      :class="{ running: metronome.isTimerRunning }"
      @click="metronome.toggleTimer()"
    >
      <span>{{ timerLabel }}</span>
    </button>

    <div class="bpm">
      <button type="button" aria-label="Diminuir BPM" @click="metronome.incrementBpm(-1)">−</button>
      <button
        type="button"
        class="bpm-val"
        :class="{ on: metronome.isPlaying }"
        :aria-pressed="metronome.isPlaying"
        :aria-label="`Metrônomo ${metronome.bpm} BPM, ${metronome.isPlaying ? 'ligado' : 'desligado'}`"
        @click="metronome.toggle()"
      >
        <strong>{{ metronome.bpm }}</strong><small>BPM</small>
      </button>
      <button type="button" aria-label="Aumentar BPM" @click="metronome.incrementBpm(1)">+</button>
      <button type="button" class="tap" @click="metronome.tapTempo()">TAP</button>
      <button type="button" class="cfg" :aria-expanded="showSettings" aria-label="Ajustes do metrônomo e timer" @click="showSettings = !showSettings">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" /></svg>
      </button>
    </div>

    <button type="button" class="practice" @click="practice">
      {{ practicing ? '❚❚ Pausar' : '▶ Praticar este card' }}
    </button>
    <button type="button" class="complete" :disabled="playerStore.activeNode?.completed" @click="completeStage">
      {{ playerStore.activeNode?.completed ? '✓ Etapa concluída' : 'Concluir etapa' }}
    </button>

    <div v-if="showSettings" class="settings">
      <MetronomeWidget />
    </div>
  </div>
</template>

<style scoped>
.toolbar {
  display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 14px 16px; border-radius: 16px;
  background: var(--surface-0); border: 1px solid var(--line-3);
}
.ring {
  width: 64px; height: 64px; flex: none; border-radius: 999px; border: 0; padding: 5px; display: flex;
}
.ring span {
  flex: 1; border-radius: 999px; background: var(--surface-0); color: var(--text); display: flex; align-items: center; justify-content: center;
  font-family: var(--font-display); font-weight: 700; font-size: 14px;
}
.ring.running span { color: var(--accent); }
.bpm { display: flex; align-items: center; gap: 6px; padding-right: 12px; border-right: 1px solid var(--line-3); }
.bpm button { width: 40px; height: 40px; border-radius: 8px; background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text); }
.bpm .bpm-val { width: auto; min-width: 60px; display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1.1; background: transparent; border-color: transparent; height: 44px; }
.bpm-val strong { font-family: var(--font-display); font-size: 18px; }
.bpm-val small { font-size: 11px; color: var(--text-muted); }
.bpm-val.on { border-color: var(--accent); }
.bpm-val.on strong { color: var(--accent); }
.bpm .tap { width: auto; padding: 0 12px; background: var(--text); border: 0; color: var(--surface-0); font-weight: 700; }
.bpm .cfg { color: var(--text-soft); display: flex; align-items: center; justify-content: center; }
.practice { flex: 1; min-width: 160px; height: 48px; border-radius: 12px; border: 0; background: var(--accent); color: var(--surface-0); font-weight: 700; font-size: 15px; }
.complete { height: 48px; padding: 0 16px; border-radius: 12px; background: transparent; border: 2px solid var(--accent); color: var(--accent); font-weight: 700; font-size: 14px; }
.complete:disabled { border-color: var(--ok); color: var(--ok); cursor: default; }
.settings { flex-basis: 100%; }
@media (max-width: 640px) {
  .bpm { border-right: 0; padding-right: 0; flex: 1; justify-content: flex-end; }
  .complete { flex: 1; }
}
</style>
