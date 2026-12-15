<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useMetronomeStore } from '@/stores/metronome'
import { usePlayerStore } from '@/stores/player'
import { useRoutineStore } from '@/stores/routine'
import { usePractice } from '@/composables/usePractice'
import MetronomeWidget from '@/components/MetronomeWidget.vue'
import { CADENCE_TOOLTIP } from '@/lib/cadence'

/**
 * section: 'all' = barra completa (mobile / edição); no desktop a barra se divide em
 * 'head' (cabeçalho do card + Praticar, fixo no palco) e 'meters' (timer, Cadência e BPM, painel reordenável).
 */
const props = withDefaults(defineProps<{ section?: 'all' | 'head' | 'meters' }>(), { section: 'all' })
const showHead = computed(() => props.section !== 'meters')
const showMeters = computed(() => props.section !== 'head')

const emit = defineEmits<{ (e: 'practice', ev: MouseEvent): void }>()

const metronome = useMetronomeStore()
const playerStore = usePlayerStore()
const routineStore = useRoutineStore()

const showSettings = ref(false)

// Na edição o CardForm logo abaixo já mostra nome e Instrução
const card = computed(() => (playerStore.editingCardId ? undefined : playerStore.activeExercise))

const { hasVideo, practicing, timerLabel, togglePractice } = usePractice()

// Metrônomo solto do vídeo: o anel mostra e controla o temporizador configurado, não o tempo do vídeo
const ringFollowsVideo = computed(() => hasVideo.value && metronome.syncWithVideo)
const ringPracticing = computed(() => (ringFollowsVideo.value || !hasVideo.value ? practicing.value : metronome.isTimerRunning))
const ringLabel = computed(() => {
  if (ringFollowsVideo.value || !hasVideo.value) return timerLabel.value
  return metronome.timerDuration === 0 ? '∞' : metronome.timerRemainingFormatted
})
function ringClick(ev: MouseEvent) {
  if (ringFollowsVideo.value || !hasVideo.value) return practice(ev)
  metronome.toggleTimer()
}

// Sem sincronizar com o vídeo, abre os ajustes do metrônomo e temporizador automaticamente
watch(() => metronome.syncWithVideo, sync => (showSettings.value = !sync), { immediate: true })
const ringStyle = computed(() => ({
  background: `conic-gradient(var(--accent) ${metronome.timerProgress * 3.6}deg, var(--line-2) 0)`,
}))

function practice(ev: MouseEvent) {
  togglePractice()
  emit('practice', ev)
}

// Pulso visual a cada batida (essencial no modo só visual da Cadência)
const pulse = ref(false)
let pulseTimeout: number | null = null
watch(() => metronome.beatTick, () => {
  pulse.value = true
  if (pulseTimeout !== null) clearTimeout(pulseTimeout)
  pulseTimeout = window.setTimeout(() => (pulse.value = false), 140)
})

onUnmounted(() => {
  if (pulseTimeout !== null) clearTimeout(pulseTimeout)
})

const canSaveCadence = computed(() => !!playerStore.editingCardId && playerStore.editingCardId === playerStore.activeExercise?.id)
function saveCadence() {
  const node = playerStore.activeNode
  const card = playerStore.activeExercise
  if (node && card) routineStore.updateExercise(node.id, card.id, { cadence: metronome.currentAsCadence() })
}
</script>

<template>
  <div class="toolbar" :class="[`section-${section}`, { expanded: showSettings }]">
    <div v-if="card && showHead" class="card-head">
      <div class="card-head-text">
        <h2>{{ card.name }}</h2>
        <p v-if="card.instruction" :key="card.instruction" class="instruction" :class="{ done: playerStore.activeNode?.completed }"><span class="ins-label">Instrução:</span> {{ card.instruction }}</p>
      </div>
      <button type="button" class="btn-ghost" @click="playerStore.editingCardId = card.id">Editar</button>
    </div>
    <template v-if="showMeters">
    <button
      type="button"
      class="ring"
      :style="ringStyle"
      :aria-label="ringPracticing ? 'Pausar prática' : 'Praticar este exercício'"
      :class="{ running: ringPracticing, pulse }"
      @click="ringClick"
    >
      <span>{{ ringLabel }}</span>
    </button>

    <div v-if="metronome.cadenceActive" class="cadence">
      <span class="badge" tabindex="0" aria-describedby="cadence-tip">
        Cadência <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.01" stroke-linecap="round" /></svg>
        <span id="cadence-tip" role="tooltip" class="tip-pop">{{ CADENCE_TOOLTIP }}</span>
      </span>
      <small class="rep">rep. {{ metronome.currentRepetition }}/{{ metronome.timerRepetitions }}</small>
      <small v-if="metronome.visualOnly" class="rep">só visual</small>
    </div>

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
        <strong :key="metronome.bpm" class="bpm-num">{{ metronome.bpm }}</strong><small>BPM</small>
      </button>
      <button type="button" aria-label="Aumentar BPM" @click="metronome.incrementBpm(1)">+</button>
      <button type="button" class="tap" @click="metronome.tapTempo()">TAP</button>
      <button
        type="button"
        class="vsync"
        :class="{ on: metronome.syncWithVideo }"
        :aria-pressed="metronome.syncWithVideo"
        aria-label="Sincronizar metrônomo com o vídeo"
        v-tooltip="metronome.syncWithVideo ? 'Sincronizado com o vídeo: inicia e pausa junto' : 'Independente do vídeo'"
        @click="metronome.setSyncWithVideo(!metronome.syncWithVideo)"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="5" width="15" height="14" rx="2" /><path d="M17 10l5-3v10l-5-3z" /><path v-if="!metronome.syncWithVideo" d="M2 2l20 20" /></svg>
      </button>
      <button type="button" class="cfg" :aria-expanded="showSettings" aria-label="Ajustes do metrônomo e timer" @click="showSettings = !showSettings">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" /></svg>
      </button>
    </div>

    </template>

    <span v-if="section === 'all'" class="row-break" aria-hidden="true"></span>
    <button v-if="showHead" type="button" class="practice" :class="{ again: card?.completed && !practicing }" @click="practice">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path v-if="practicing" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
        <path v-else d="M8 5v14l11-7z" />
      </svg>
      {{ practicing ? 'Pausar' : card?.completed ? 'Praticar novamente' : 'Praticar' }}
    </button>

    <template v-if="showMeters">
    <button v-if="canSaveCadence" type="button" class="save-cadence" @click="saveCadence">Salvar como cadência do card</button>

    <div v-if="showSettings" class="settings">
      <MetronomeWidget />
    </div>
    </template>
  </div>
</template>

<style scoped>
/* Painel de timer/BPM: a moldura vem do PanelFrame */
.toolbar.section-meters { padding: 0; border: 0; border-radius: 0; background: transparent; justify-content: center; gap: 10px; }
.section-meters .bpm { margin: 0; padding-left: 0; border-left: 0; flex-wrap: wrap; justify-content: center; }
.section-meters .ring { margin: 0; }
.toolbar {
  display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 14px 16px; border-radius: 16px;
  background: var(--surface-0); border: 1px solid var(--line-3);
}
.ring {
  width: 96px; height: 96px; flex: none; border-radius: 999px; border: 0; padding: 5px; display: flex;
}
.ring span {
  flex: 1; border-radius: 999px; background: var(--surface-0); color: var(--text); display: flex; align-items: center; justify-content: center;
  font-family: var(--font-display); font-weight: 700; font-size: var(--fs-readout); letter-spacing: -0.02em; font-variant-numeric: tabular-nums;
}
.ring.running span { color: var(--accent-ink); }
.bpm { display: flex; align-items: center; gap: 6px; padding-left: 16px; margin-left: 4px; border-left: 1px solid var(--line-3); }
.row-break { flex-basis: 100%; height: 0; }
/* Leituras (timer + Cadência + BPM) centralizadas como um grupo */
.ring { margin-left: auto; }
.bpm { margin-right: auto; }
.bpm button { width: 40px; height: 40px; border-radius: 8px; background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text); }
.bpm .bpm-val { width: auto; min-width: 72px; display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1; background: transparent; border-color: transparent; height: 56px; }
.bpm-val strong { font-family: var(--font-display); font-weight: 700; font-size: var(--fs-display-sm); letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
.bpm-val small { font-size: var(--fs-caption); color: var(--text-muted); }
.bpm-val.on { border-color: var(--accent); }
.bpm-val.on strong { color: var(--accent-ink); }
.bpm .tap { width: auto; padding: 0 12px; background: var(--inverse-bg); border: 0; color: var(--inverse-fg); font-weight: 700; }
.bpm .vsync { color: var(--text-soft); display: flex; align-items: center; justify-content: center; }
.bpm .vsync.on { color: var(--accent); border-color: var(--accent); }
.bpm .cfg { color: var(--text-soft); display: flex; align-items: center; justify-content: center; }
.practice { flex: 1; min-width: 160px; height: 48px; border-radius: 12px; border: 0; background: var(--accent); color: var(--on-accent); font-weight: 700; font-size: var(--fs-lead); display: inline-flex; align-items: center; justify-content: center; gap: 8px; }
.practice:hover { filter: brightness(1.06); }
/* Card já concluído: verde em vez de amarelo, mesmo peso visual */
.practice.again { background: var(--ok-tint); color: var(--ok-ink); box-shadow: 0 0 0 1px var(--ok) inset; }
.settings { flex-basis: 100%; }
/* No mobile, Praticar vive na barra fixa inferior do StageView */
@media (max-width: 900px) { .practice { display: none; } }
/* Cabeçalho do card (mobile-first) */
.card-head { flex-basis: 100%; display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.card-head-text { min-width: 0; }
.card-head h2 { margin: 0; overflow-wrap: anywhere; font-family: var(--font-display); font-size: var(--fs-lead); line-height: 1.25; color: var(--text-strong); }
.card-head .btn-ghost { flex: none; height: 40px; padding: 0 12px; border-radius: 8px; background: transparent; border: 1px solid var(--line-strong); color: var(--text-soft); font-size: var(--fs-label); }
.instruction { margin: 4px 0 0; overflow-wrap: anywhere; font-family: var(--font-display); color: var(--accent-ink); font-weight: 700; font-size: var(--fs-title); line-height: 1.3; animation: instr-in .18s ease-out; }
.instruction.done { color: var(--ok-ink); }
.instruction .ins-label { display: block; margin-bottom: 2px; font-size: var(--fs-caption); letter-spacing: .08em; text-transform: uppercase; color: var(--text-dim); }
@keyframes instr-in { from { opacity: 0; transform: translateY(-4px); } }
@media (min-width: 641px) {
  .card-head h2 { font-size: var(--fs-title); }
  .instruction { font-size: 22px; line-height: 1.25; }
  .instruction .ins-label { display: inline; margin: 0 6px 0 0; font-size: var(--fs-label); }
}

.ring { transition: box-shadow .32s cubic-bezier(0.16, 1, 0.3, 1); }
.ring span { transition: color .2s ease-out; }
/* Ao vivo: o anel acende (glow = sinal de "ao vivo") */
.ring.running { box-shadow: 0 0 0 1px rgba(250, 204, 21, .35), 0 6px 28px rgba(250, 204, 21, .22); }
.ring.pulse { box-shadow: 0 0 0 4px rgba(250, 204, 21, .35), 0 6px 28px rgba(250, 204, 21, .3); transition: box-shadow 60ms; }
/* Leitura do BPM reage a cada mudança */
.bpm-num { display: inline-block; animation: bpm-tick .16s cubic-bezier(0.16, 1, 0.3, 1); }
@keyframes bpm-tick { from { opacity: .5; transform: scale(.9); } }
/* Retorno de toque nas ações principais */
.practice { transition: transform .1s ease-out, filter .15s ease-out, border-color .15s ease-out; }
.practice:active { transform: scale(.98); }
@media (prefers-reduced-motion: reduce) {
  .bpm-num { animation-name: bpm-fade; }
  @keyframes bpm-fade { from { opacity: .5; } }
  .practice:active { transform: none; }
  .instruction { animation: none; }
}
.cadence { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; }
.cadence .badge { position: relative; padding: 4px 10px; border-radius: 999px; border: 1px solid var(--line-2); background: var(--surface-2); color: var(--text-soft); font-weight: 700; font-size: var(--fs-label); cursor: help; display: inline-flex; align-items: center; gap: 5px; }
.cadence .tip-pop { display: none; position: absolute; top: calc(100% + 8px); left: 0; z-index: 20; width: 260px; padding: 10px 12px; border-radius: 10px; background: var(--surface-1); backdrop-filter: blur(8px); border: 1px solid var(--line-2); color: var(--text); font-weight: 400; font-size: var(--fs-label); line-height: 1.4; }
.cadence .badge:hover .tip-pop, .cadence .badge:focus .tip-pop { display: block; }
.cadence .rep { font-family: var(--font-display); font-weight: 700; font-size: var(--fs-lead); color: var(--text); font-variant-numeric: tabular-nums; }
.save-cadence { height: 40px; padding: 0 12px; border-radius: 10px; background: transparent; border: 1px dashed var(--line-strong); color: var(--text-soft); font-size: var(--fs-label); }
@media (max-width: 640px) {
  .toolbar { gap: 10px; padding: 12px; }
  .ring { width: 80px; height: 80px; }
  .ring span { font-size: var(--fs-title-lg); }
  .bpm-val strong { font-size: var(--fs-readout); }
  .bpm { flex-basis: 100%; margin-left: 0; padding-left: 0; border-left: 0; justify-content: center; gap: 6px; }
  .cadence { margin-right: auto; }
  .row-break { display: none; }
  .bpm button { width: 34px; height: 36px; }
  .bpm .bpm-val { min-width: 48px; }
  .bpm .tap { padding: 0 8px; }
  .practice { flex: 1 1 auto; }
  .save-cadence { flex-basis: 100%; }
  /* Tooltip ancorado na barra inteira para não passar da borda da tela */
  .toolbar.toolbar { position: relative; }
  .cadence .badge { position: static; }
  .cadence .tip-pop { left: 12px; right: 12px; width: auto; }
}
</style>
