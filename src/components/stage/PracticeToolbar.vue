<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useMetronomeStore } from '@/stores/metronome'
import { usePlayerStore } from '@/stores/player'
import { useRoutineStore } from '@/stores/routine'
import { usePractice } from '@/composables/usePractice'
import { useUndo } from '@/composables/useUndo'
import MetronomeWidget from '@/components/MetronomeWidget.vue'
import { CADENCE_TOOLTIP } from '@/lib/cadence'

const emit = defineEmits<{ (e: 'practice', ev: MouseEvent): void }>()

const metronome = useMetronomeStore()
const playerStore = usePlayerStore()
const routineStore = useRoutineStore()

const showSettings = ref(false)

// Na edição o CardForm logo abaixo já mostra nome e Instrução
const card = computed(() => (playerStore.editingCardId ? undefined : playerStore.activeExercise))

const { practicing, timerLabel, togglePractice } = usePractice()
const { offerUndo } = useUndo()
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

function completeStage() {
  const node = playerStore.activeNode
  if (!node) return
  const nodeId = node.id
  const wasDone = node.exercises.filter(e => e.completed).map(e => e.id)
  const index = playerStore.activeNodeIndex
  routineStore.completeNode(nodeId)
  if (!playerStore.isLastNode) setTimeout(() => playerStore.nextNode(), 700)
  offerUndo(`${node.title} concluída`, () => {
    routineStore.restoreCompletion(nodeId, wasDone)
    if (index !== null && index !== undefined) playerStore.goTo(index)
  })
}
</script>

<template>
  <div class="toolbar" :class="{ expanded: showSettings }">
    <div v-if="card" class="card-head">
      <div class="card-head-text">
        <h2>{{ card.name }}</h2>
        <p v-if="card.instruction" :key="card.instruction" class="instruction"><span class="ins-label">Instrução:</span> {{ card.instruction }}</p>
      </div>
      <button type="button" class="btn-ghost" @click="playerStore.editingCardId = card.id">Editar</button>
    </div>
    <button
      type="button"
      class="ring"
      :style="ringStyle"
      :aria-label="practicing ? 'Pausar prática' : 'Praticar este exercício'"
      :class="{ running: practicing, pulse }"
      @click="practice"
    >
      <span>{{ timerLabel }}</span>
    </button>

    <div v-if="metronome.cadenceActive" class="cadence">
      <span class="badge" tabindex="0" aria-describedby="cadence-tip">
        Cadência <span aria-hidden="true">ⓘ</span>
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
        <strong>{{ metronome.bpm }}</strong><small>BPM</small>
      </button>
      <button type="button" aria-label="Aumentar BPM" @click="metronome.incrementBpm(1)">+</button>
      <button type="button" class="tap" @click="metronome.tapTempo()">TAP</button>
      <button type="button" class="cfg" :aria-expanded="showSettings" aria-label="Ajustes do metrônomo e timer" @click="showSettings = !showSettings">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" /></svg>
      </button>
    </div>

    <button type="button" class="practice" @click="practice">
      {{ practicing ? '❚❚ Pausar' : '▶ Praticar' }}
    </button>
    <button type="button" class="complete" :disabled="playerStore.activeNode?.completed" @click="completeStage">
      {{ playerStore.activeNode?.completed ? '✓ Etapa concluída' : 'Concluir etapa' }}
    </button>

    <button v-if="canSaveCadence" type="button" class="save-cadence" @click="saveCadence">Salvar como cadência do card</button>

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
/* No mobile, Praticar vive na barra fixa inferior do StageView */
@media (max-width: 900px) { .practice { display: none; } .complete { flex: 1; } }
/* Cabeçalho do card (mobile-first) */
.card-head { flex-basis: 100%; display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.card-head-text { min-width: 0; }
.card-head h2 { margin: 0; overflow-wrap: anywhere; font-family: var(--font-display); font-size: 16px; line-height: 1.25; color: #fff; }
.card-head .btn-ghost { flex: none; height: 40px; padding: 0 12px; border-radius: 8px; background: transparent; border: 1px solid #383E63; color: var(--text-soft); font-size: 13px; }
.instruction { margin: 4px 0 0; overflow-wrap: anywhere; font-family: var(--font-display); color: var(--accent); font-weight: 700; font-size: 18px; line-height: 1.3; animation: instr-in .18s ease-out; }
.instruction .ins-label { display: block; margin-bottom: 2px; font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--text-dim); }
@keyframes instr-in { from { opacity: 0; transform: translateY(-4px); } }
@media (min-width: 641px) {
  .card-head h2 { font-size: 18px; }
  .instruction { font-size: 22px; line-height: 1.25; }
  .instruction .ins-label { display: inline; margin: 0 6px 0 0; font-size: 13px; }
}
/* Painel aberto: solta o sticky do pai para a barra alta não tampar o conteúdo */
.toolbar.expanded { position: static; }

.ring.pulse { box-shadow: 0 0 0 4px rgba(255, 229, 0, 0.35); transition: box-shadow 60ms; }
.cadence { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; }
.cadence .badge { position: relative; padding: 4px 10px; border-radius: 999px; border: 1px solid var(--accent); color: var(--accent); font-weight: 700; font-size: 13px; cursor: help; }
.cadence .tip-pop { display: none; position: absolute; top: calc(100% + 8px); left: 0; z-index: 20; width: 260px; padding: 10px 12px; border-radius: 10px; background: rgba(8, 8, 22, 0.95); backdrop-filter: blur(8px); border: 1px solid var(--line-2); color: var(--text); font-weight: 400; font-size: 13px; line-height: 1.4; }
.cadence .badge:hover .tip-pop, .cadence .badge:focus .tip-pop { display: block; }
.cadence .rep { font-size: 11px; color: var(--text-muted); }
.save-cadence { height: 40px; padding: 0 12px; border-radius: 10px; background: transparent; border: 1px dashed var(--accent); color: var(--accent); font-size: 13px; }
@media (max-width: 640px) {
  .toolbar { gap: 10px; padding: 12px; }
  .ring { width: 56px; height: 56px; }
  .bpm { border-right: 0; padding-right: 0; flex: 1; justify-content: flex-end; gap: 4px; }
  .bpm button { width: 34px; height: 36px; }
  .bpm .bpm-val { min-width: 48px; }
  .bpm .tap { padding: 0 8px; }
  .practice { flex: 1 1 auto; }
  .complete { flex: 0 0 auto; }
  .save-cadence { flex-basis: 100%; }
  /* Tooltip ancorado na barra inteira para não passar da borda da tela */
  .toolbar.toolbar { position: relative; }
  .cadence .badge { position: static; }
  .cadence .tip-pop { left: 12px; right: 12px; width: auto; }
}
</style>
