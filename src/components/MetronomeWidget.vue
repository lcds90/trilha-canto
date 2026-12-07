<script setup lang="ts">
import { computed, ref } from 'vue'
import { useMetronomeStore } from '@/stores/metronome'
import type { MetronomeSoundType } from '@/types'

/**
 * Ajustes do metrônomo e do temporizador, abertos pelo botão de ajustes da barra de prática.
 * Só reúne o que a barra não mostra: BPM, TAP, tempo restante e iniciar/pausar ficam na barra.
 */
const metronomeStore = useMetronomeStore()
const previousVolume = ref(80)

const soundOptions: { label: string; value: MetronomeSoundType }[] = [
  { label: 'Madeira', value: 'woodblock' },
  { label: 'Digital', value: 'beep' },
  { label: 'Baqueta', value: 'stick' },
  { label: 'Cowbell', value: 'cowbell' },
  { label: 'Pop', value: 'pop' },
]
const meterPresets = [1, 2, 3, 4, 6]
const DURATION_VALUES = [15, 30, 45, 60, 90, 120, 150, 180, 240, 300, 420, 600, 900]

function durationLabel(sec: number) {
  if (sec === 0) return 'Livre (sem fim)'
  const m = Math.floor(sec / 60)
  const r = sec % 60
  if (!m) return `${r}s`
  return r ? `${m} min ${r}s` : `${m} min`
}

// Inclui o valor atual quando ele não está na lista (ex.: vindo da Cadência do card)
const durationOptions = computed(() => {
  const vals = new Set([...DURATION_VALUES, metronomeStore.timerDuration])
  return [...vals].filter(v => v > 0).sort((a, b) => a - b).concat(0)
})

function onSelect(e: Event, apply: (v: string) => void) {
  apply((e.target as HTMLSelectElement).value)
}

function toggleMute() {
  if (metronomeStore.volume > 0) {
    previousVolume.value = metronomeStore.volume
    metronomeStore.setVolume(0)
  } else {
    metronomeStore.setVolume(previousVolume.value || 80)
  }
}
</script>

<template>
  <section class="mset" aria-label="Ajustes do metrônomo e temporizador">
    <!-- Duração do temporizador -->
    <div class="row">
      <label class="lbl" for="mset-dur">Duração</label>
      <div class="ctl inline">
        <select
          id="mset-dur"
          class="sel"
          :value="metronomeStore.timerDuration"
          @change="onSelect($event, v => metronomeStore.setTimerDuration(Number(v)))"
        >
          <option v-for="v in durationOptions" :key="v" :value="v">{{ durationLabel(v) }}</option>
        </select>
        <button
          type="button"
          class="icon"
          aria-label="Reiniciar o temporizador"
          v-tooltip="'Reiniciar o temporizador'"
          :disabled="metronomeStore.timerRemaining === metronomeStore.timerDuration && !metronomeStore.isTimerRunning"
          @click="metronomeStore.resetTimer()"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>
        </button>
      </div>
    </div>

    <!-- Andamento fino (a barra só tem ±1) -->
    <div class="row">
      <label class="lbl" for="mset-bpm">Andamento</label>
      <div class="ctl inline">
        <input
          id="mset-bpm"
          type="range"
          min="30"
          max="260"
          :value="metronomeStore.bpm"
          class="slider"
          @input="e => metronomeStore.setBpm(Number((e.target as HTMLInputElement).value))"
        />
        <span class="hint">{{ metronomeStore.tempoMarking }}</span>
      </div>
    </div>

    <div class="row">
      <label class="lbl" for="mset-meter">Compasso</label>
      <div class="ctl inline">
        <select
          id="mset-meter"
          class="sel"
          :value="metronomeStore.beatsPerMeasure"
          @change="onSelect($event, v => metronomeStore.setBeatsPerMeasure(Number(v)))"
        >
          <option v-for="p in meterPresets" :key="p" :value="p">{{ p === 1 ? '1/1 (sem acento)' : `${p}/4` }}</option>
        </select>
      </div>
    </div>

    <div class="row">
      <label class="lbl" for="mset-sound">Som</label>
      <div class="ctl inline">
        <select
          id="mset-sound"
          class="sel"
          :value="metronomeStore.soundType"
          @change="onSelect($event, v => metronomeStore.setSoundType(v as MetronomeSoundType))"
        >
          <option v-for="snd in soundOptions" :key="snd.value" :value="snd.value">{{ snd.label }}</option>
        </select>
      </div>
    </div>

    <div class="row">
      <label class="lbl" for="mset-vol">Volume</label>
      <div class="ctl inline">
        <button type="button" class="icon" :aria-label="metronomeStore.volume === 0 ? 'Ativar som' : 'Silenciar'" @click="toggleMute">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M11 5 6 9H2v6h4l5 4z" />
            <path v-if="metronomeStore.volume === 0" d="m22 9-6 6M16 9l6 6" />
            <path v-else d="M15.5 8.5a5 5 0 0 1 0 7" />
          </svg>
        </button>
        <input
          id="mset-vol"
          type="range"
          min="0"
          max="100"
          :value="metronomeStore.volume"
          class="slider"
          @input="e => metronomeStore.setVolume(Number((e.target as HTMLInputElement).value))"
        />
        <span class="hint num">{{ metronomeStore.volume }}%</span>
      </div>
    </div>

    <!-- Comportamento: o que liga o som do metrônomo -->
    <label class="switch-row">
      <span>
        <strong>Tocar o metrônomo com o temporizador</strong>
        <small>{{ metronomeStore.syncWithMetronome ? 'Ao iniciar o tempo, as batidas tocam junto.' : 'O tempo corre em silêncio; ligue as batidas pelo BPM.' }}</small>
      </span>
      <input
        type="checkbox"
        role="switch"
        class="switch"
        :checked="metronomeStore.syncWithMetronome"
        @change="metronomeStore.setSyncWithMetronome(($event.target as HTMLInputElement).checked)"
      />
    </label>
  </section>
</template>

<style scoped>
.mset { display: flex; flex-direction: column; gap: 10px; padding: 14px 2px 2px; border-top: 1px solid var(--line-3); }
.row { display: grid; grid-template-columns: 84px 1fr; align-items: start; gap: 10px; }
.lbl { padding-top: 9px; font-size: var(--fs-label); font-weight: 600; color: var(--text-muted); }
.ctl { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.ctl.inline { flex-direction: row; align-items: center; min-height: 32px; }

button { font: inherit; cursor: pointer; }
button:disabled { opacity: .4; cursor: default; }
button:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }


.icon { width: 32px; min-height: 32px; padding: 0; display: inline-flex; align-items: center; justify-content: center; border-radius: 999px; border: 1px solid var(--line-2); background: var(--surface-1); color: var(--text-soft); flex: none; }

.sel {
  flex: 1; min-width: 0; max-width: 220px; min-height: 36px; padding: 0 10px; border-radius: 10px;
  border: 1px solid var(--line-2); background: var(--surface-1); color: var(--text);
  font: inherit; font-size: var(--fs-label); font-weight: 600; cursor: pointer; color-scheme: dark;
}
.sel:hover { background: var(--surface-2); }
.slider { flex: 1; min-width: 0; accent-color: var(--text); height: 24px; }
.hint { font-size: var(--fs-label); color: var(--text-muted); white-space: nowrap; }
.hint.num { min-width: 40px; text-align: right; font-variant-numeric: tabular-nums; }

.switch-row {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding-top: 12px; border-top: 1px solid var(--line-3); cursor: pointer;
}
.switch-row strong { display: block; font-size: var(--fs-body); color: var(--text); font-weight: 600; }
.switch-row small { display: block; margin-top: 2px; font-size: var(--fs-caption); color: var(--text-muted); }
.switch {
  appearance: none; flex: none; width: 44px; height: 26px; border-radius: 999px; margin: 0;
  background: var(--line-2); position: relative; cursor: pointer; transition: background .15s ease-out;
}
.switch::after {
  content: ''; position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 999px;
  background: var(--text-soft); transition: transform .15s ease-out;
}
.switch:checked { background: var(--text); }
.switch:checked::after { transform: translateX(18px); background: var(--surface-0); }
@media (prefers-reduced-motion: reduce) { .switch, .switch::after { transition: none; } }

@media (max-width: 420px) {
  .row { grid-template-columns: 1fr; gap: 4px; }
  .lbl { padding-top: 0; }
}
</style>
