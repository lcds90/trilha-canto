<script setup lang="ts">
/**
 * Timer guiado de respiração de um card (extraído do antigo guia passo a passo).
 * Anel circular por fase, pulso visual no staccato e contagem de ciclos.
 */
import { computed, onUnmounted, ref, watch } from 'vue'
import { useVoiceCoach } from '@/composables/useVoiceCoach'
import type { BreathTimerConfig } from '@/types'

const props = defineProps<{ config: BreathTimerConfig }>()
const emit = defineEmits<{
  (e: 'finished'): void
  (e: 'update', patch: Partial<BreathTimerConfig>): void
}>()

const voiceCoach = useVoiceCoach()

const PHASE: Record<BreathTimerConfig['phase'], { label: string; color: string }> = {
  inhale: { label: '🌬️ Inspiração', color: '#3b82f6' },
  hold: { label: '🛡️ Isometria', color: '#eab308' },
  staccato: { label: '⚡ Staccato', color: '#8b5cf6' },
  exhale: { label: '🌊 Expiração contínua', color: '#22c55e' },
}

const running = ref(false)
const elapsedMs = ref(0)
const cycle = ref(1)
const pulse = ref(false)
let raf: number | null = null
let last: number | null = null
let lastBeat = -1
let pulseTimeout: number | null = null

const totalMs = computed(() => props.config.seconds * 1000)
const cycles = computed(() => Math.max(1, props.config.cycles || 1))
const color = computed(() => PHASE[props.config.phase].color)
const label = computed(() =>
  props.config.phase === 'staccato'
    ? `${PHASE.staccato.label} ('${(props.config.consonant ?? 's').toUpperCase()}')`
    : PHASE[props.config.phase].label,
)
const remaining = computed(() => {
  const s = Math.ceil(Math.max(0, totalMs.value - elapsedMs.value) / 1000)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
})

const R = 56
const C = 2 * Math.PI * R
const offset = computed(() => C * (1 - Math.min(1, elapsedMs.value / Math.max(1, totalMs.value))))

function tick(ts: number) {
  if (!running.value) return
  if (last === null) last = ts
  elapsedMs.value = Math.min(totalMs.value, elapsedMs.value + (ts - last))
  last = ts

  if (props.config.phase === 'staccato') {
    const beat = Math.floor(elapsedMs.value / (60000 / (props.config.bpm ?? 90)))
    if (beat !== lastBeat) {
      lastBeat = beat
      pulse.value = true
      if (pulseTimeout !== null) clearTimeout(pulseTimeout)
      pulseTimeout = window.setTimeout(() => (pulse.value = false), 140)
    }
  }

  if (elapsedMs.value >= totalMs.value) return cycleDone()
  raf = requestAnimationFrame(tick)
}

function start() {
  if (running.value) return
  if (elapsedMs.value >= totalMs.value) elapsedMs.value = 0
  running.value = true
  last = null
  lastBeat = -1
  voiceCoach.speak('Iniciando')
  raf = requestAnimationFrame(tick)
}

function pause() {
  running.value = false
  last = null
  pulse.value = false
  if (raf !== null) cancelAnimationFrame(raf)
  raf = null
}

function reset() {
  pause()
  elapsedMs.value = 0
  cycle.value = 1
}

function cycleDone() {
  pause()
  if (cycle.value < cycles.value) {
    cycle.value++
    elapsedMs.value = 0
    window.setTimeout(start, 450)
  } else {
    voiceCoach.speak('Finalizado')
    emit('finished')
  }
}

function adjust(delta: number) {
  const seconds = Math.max(2, Math.min(600, props.config.seconds + delta))
  if (elapsedMs.value > seconds * 1000) elapsedMs.value = 0
  emit('update', { seconds })
}

// Trocar de card/config reinicia o timer
watch(() => [props.config.phase, props.config.cycles], reset)

defineExpose({ start, pause, reset })

onUnmounted(() => {
  pause()
  if (pulseTimeout !== null) clearTimeout(pulseTimeout)
})
</script>

<template>
  <section class="breath" aria-label="Timer guiado de respiração">
    <div class="ring" :class="{ running, pulse }">
      <svg viewBox="0 0 132 132" aria-hidden="true">
        <circle cx="66" cy="66" :r="R" fill="none" stroke-width="9" class="track" />
        <circle
          cx="66" cy="66" :r="R" fill="none" stroke-width="9" stroke-linecap="round"
          :stroke="color" :stroke-dasharray="C" :stroke-dashoffset="offset" class="fill"
        />
      </svg>
      <div class="center">
        <span class="time">{{ remaining }}</span>
        <span v-if="config.phase === 'staccato'" class="cue" :class="{ on: pulse }">{{ (config.consonant ?? 's').toUpperCase() }}!</span>
        <span class="cyc">ciclo {{ cycle }}/{{ cycles }}</span>
      </div>
    </div>

    <div class="side">
      <span class="badge" :style="{ borderColor: color, color }">{{ label }}</span>

      <div v-if="config.phase === 'staccato'" class="chips" role="group" aria-label="Consoante do staccato">
        <button
          v-for="c in (['s', 'f', 'x'] as const)" :key="c" type="button"
          :class="{ on: (config.consonant ?? 's') === c }" :aria-pressed="(config.consonant ?? 's') === c"
          @click="emit('update', { consonant: c })"
        >'{{ c.toUpperCase() }}'</button>
      </div>

      <div class="dur">
        <button type="button" aria-label="Menos 1 segundo" @click="adjust(-1)">−1s</button>
        <span>{{ config.seconds }}s × {{ cycles }}</span>
        <button type="button" aria-label="Mais 1 segundo" @click="adjust(1)">+1s</button>
      </div>

      <div class="ctrl">
        <button type="button" class="primary" @click="running ? pause() : start()">{{ running ? '❚❚ Pausar' : '▶ Iniciar' }}</button>
        <button type="button" class="ghost" @click="reset">Reiniciar</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.breath { display: flex; align-items: center; gap: 22px; padding: 18px; border-radius: 16px; background: var(--surface-1); border: 1px solid var(--line-2); }
.ring { position: relative; width: 150px; height: 150px; flex: none; transition: transform 0.15s; }
.ring.pulse { transform: scale(1.04); }
.ring svg { width: 100%; height: 100%; transform: rotate(-90deg); }
.track { stroke: var(--line); }
.fill { transition: stroke 0.3s; }
.center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; }
.time { font-family: var(--font-display); font-size: 28px; font-weight: 700; color: #fff; }
.cyc { font-size: 12px; color: var(--text-muted); }
.cue { font-weight: 800; color: #8b5cf6; opacity: 0.4; }
.cue.on { opacity: 1; }
.side { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.badge { align-self: flex-start; padding: 4px 10px; border-radius: 999px; border: 1px solid; font-size: 13px; font-weight: 600; }
.chips, .dur, .ctrl { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.chips button, .dur button { height: 34px; padding: 0 10px; border-radius: 8px; background: var(--surface-0); border: 1px solid var(--line-2); color: var(--text-soft); font-size: 13px; }
.chips button.on { background: #8b5cf6; border-color: #8b5cf6; color: #fff; }
.dur span { min-width: 70px; text-align: center; color: var(--accent); font-family: var(--font-display); }
.primary { height: 40px; padding: 0 18px; border-radius: 10px; background: var(--accent); border: 0; color: var(--surface-0); font-weight: 700; }
.ghost { height: 40px; padding: 0 14px; border-radius: 10px; background: transparent; border: 1px solid #383E63; color: var(--text-soft); }
@media (max-width: 640px) {
  .breath { flex-direction: column; align-items: stretch; }
  .ring { align-self: center; }
}
</style>
