<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useMetronomeStore } from '@/stores/metronome'
import MetronomeWidget from '@/components/MetronomeWidget.vue'

const router = useRouter()
// Store global: o metrônomo continua tocando ao entrar/sair desta tela
const metronome = useMetronomeStore()
</script>

<template>
  <main class="metro-fs">
    <header class="top">
      <button type="button" class="back" aria-label="Voltar às lições" @click="router.push('/')">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
      </button>
      <h1>Metrônomo</h1>
    </header>

    <section class="hero">
      <div class="beats" aria-hidden="true">
        <span
          v-for="b in metronome.beatsPerMeasure"
          :key="b"
          class="dot"
          :class="{ on: metronome.isPlaying && metronome.currentBeat === b, accent: b === 1 }"
        ></span>
      </div>
      <div class="bpm-row">
        <button type="button" class="step" aria-label="Diminuir BPM" @click="metronome.incrementBpm(-1)">−</button>
        <div class="bpm">
          <strong>{{ metronome.bpm }}</strong>
          <small>BPM · {{ metronome.tempoMarking }}</small>
        </div>
        <button type="button" class="step" aria-label="Aumentar BPM" @click="metronome.incrementBpm(1)">+</button>
      </div>
      <div class="main-actions">
        <button type="button" class="play" :class="{ on: metronome.isPlaying }" @click="metronome.toggle()">
          {{ metronome.isPlaying ? 'Pausar' : 'Tocar' }}
        </button>
        <button type="button" class="tap" @click="metronome.tapTempo()">TAP</button>
      </div>
    </section>

    <!-- Ajustes completos (compasso, som, volume, timer) reaproveitados do widget -->
    <section class="settings">
      <MetronomeWidget />
    </section>
  </main>
</template>

<style scoped>
.metro-fs { display: flex; flex-direction: column; gap: 16px; padding: 12px 14px 24px; max-width: 760px; width: 100%; margin: 0 auto; min-height: 0; overflow-y: auto; }
.top { display: flex; align-items: center; gap: 10px; }
.top h1 { margin: 0; font-family: var(--font-display); font-size: var(--fs-title-lg); color: var(--text-strong); }
.back { width: 40px; height: 40px; border-radius: 12px; border: 1px solid var(--line-2); background: var(--surface-1); color: var(--text); display: grid; place-items: center; cursor: pointer; }

.hero { display: flex; flex-direction: column; align-items: center; gap: 18px; padding: 20px 14px; border-radius: 16px; background: var(--surface-0); border: 1px solid var(--line-3); }
.beats { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }
.dot { width: 16px; height: 16px; border-radius: 999px; background: var(--surface-2); border: 1px solid var(--line-2); transition: background .06s; }
.dot.accent { border-color: var(--accent-line); }
.dot.on { background: var(--accent); box-shadow: 0 0 12px var(--accent); }
.bpm-row { display: flex; align-items: center; gap: 18px; }
.bpm { display: flex; flex-direction: column; align-items: center; min-width: 140px; }
.bpm strong { font-family: var(--font-display); font-size: 72px; line-height: 1; color: var(--text-strong); font-variant-numeric: tabular-nums; }
.bpm small { color: var(--text-muted); font-size: var(--fs-caption); }
.step { width: 56px; height: 56px; border-radius: 999px; border: 1px solid var(--line-2); background: var(--surface-1); color: var(--text); font-size: 26px; cursor: pointer; }
.main-actions { display: flex; gap: 10px; }
.play { min-width: 140px; padding: 14px 24px; border-radius: 14px; border: 0; background: var(--accent); color: var(--on-accent); font: inherit; font-weight: 700; cursor: pointer; }
.play.on { background: var(--surface-2); color: var(--accent); border: 1px solid var(--accent-line); }
.tap { padding: 14px 20px; border-radius: 14px; border: 1px solid var(--line-2); background: var(--surface-1); color: var(--text); font: inherit; font-weight: 700; cursor: pointer; }
.settings { padding: 14px; border-radius: 16px; background: var(--surface-0); border: 1px solid var(--line-3); }

@media (min-width: 720px) {
  .metro-fs { padding: 20px 24px 32px; }
  .bpm strong { font-size: 112px; }
  .dot { width: 22px; height: 22px; }
}
</style>
