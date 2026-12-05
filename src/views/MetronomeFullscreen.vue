<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useMetronomeStore } from '@/stores/metronome'
import type { MetronomeSoundType } from '@/types'

const router = useRouter()
// Store global: o metrônomo continua tocando ao entrar/sair desta tela
const metronome = useMetronomeStore()

const METERS = [2, 3, 4, 6]
const SOUNDS: { label: string; value: MetronomeSoundType }[] = [
  { label: 'Madeira', value: 'woodblock' },
  { label: 'Digital', value: 'beep' },
  { label: 'Baqueta', value: 'stick' },
  { label: 'Cowbell', value: 'cowbell' },
  { label: 'Pop', value: 'pop' },
]
function presetLabel(sec: number): string {
  if (sec === 0) return 'Livre'
  return sec < 60 ? `${sec}s` : `${sec / 60}m`
}
/** Sem botão próprio de timer: Tocar/Pausar também liga e pausa o timer (mesmo sem sincronia ativada). */
function togglePlay() {
  metronome.toggle()
  if (metronome.syncWithMetronome || metronome.timerDuration === 0) return
  if (metronome.isPlaying !== metronome.isTimerRunning) metronome.toggleTimer()
}
function pickSound(v: MetronomeSoundType) {
  metronome.setSoundType(v)
  metronome.previewSound(v)
}
</script>

<template>
  <main class="metro-fs" :class="{ live: metronome.isPlaying }">
    <header class="top">
      <button type="button" class="back" aria-label="Voltar às lições" @click="router.push('/')">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
      </button>
      <h1>Metrônomo</h1>
    </header>

    <!-- Momento autoral: cada batida acende o pulso do compasso e dá um toque no número -->
    <section class="hero">
      <div class="beats" aria-hidden="true">
        <span
          v-for="b in metronome.beatsPerMeasure"
          :key="metronome.isPlaying && metronome.currentBeat === b ? `${b}-${metronome.beatTick}` : b"
          class="dot"
          :class="{ on: metronome.isPlaying && metronome.currentBeat === b, first: b === 1 }"
        ></span>
      </div>
      <div class="bpm-row">
        <button type="button" class="step" aria-label="Diminuir BPM" @click="metronome.incrementBpm(-1)">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14" /></svg>
        </button>
        <div class="bpm">
          <strong :key="metronome.bpm" class="bpm-num">{{ metronome.bpm }}</strong>
          <small>BPM · {{ metronome.tempoMarking }}</small>
          <div class="timer-chip" :class="{ running: metronome.isTimerRunning }">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2M10 2h4" /></svg>
            <span class="timer-read" :aria-label="`Tempo restante ${metronome.timerRemainingFormatted}`">{{ metronome.timerDuration === 0 ? '∞' : metronome.timerRemainingFormatted }}</span>
            <button type="button" class="timer-reset" aria-label="Reiniciar timer" title="Reiniciar timer" @click="metronome.resetTimer()">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>
            </button>
          </div>
        </div>
        <button type="button" class="step" aria-label="Aumentar BPM" @click="metronome.incrementBpm(1)">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        </button>
      </div>
      <div class="main-actions">
        <button type="button" class="play" :aria-pressed="metronome.isPlaying" @click="togglePlay()">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path v-if="metronome.isPlaying" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
            <path v-else d="M8 5v14l11-7z" />
          </svg>
          {{ metronome.isPlaying ? 'Pausar' : 'Tocar' }}
        </button>
        <button type="button" class="tap" @click="metronome.tapTempo()">TAP</button>
      </div>
      <!-- Volume vertical na lateral do palco -->
      <label class="vol">
        <b>{{ metronome.volume }}%</b>
        <input type="range" min="0" max="100" :value="metronome.volume" aria-label="Volume do metrônomo" aria-orientation="vertical" @input="e => metronome.setVolume(Number((e.target as HTMLInputElement).value))" />
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z" /><path v-if="metronome.volume > 0" d="M16.5 8.5a5 5 0 0 1 0 7" /></svg>
      </label>
    </section>

    <!-- Ajustes no mesmo idioma visual da tela: seleção neutra, amarelo só no que está vivo -->
    <section class="settings">
      <div class="field">
        <span class="flabel">Compasso</span>
        <div class="seg" role="radiogroup" aria-label="Batidas por compasso">
          <button v-for="m in METERS" :key="m" type="button" role="radio" :aria-checked="metronome.beatsPerMeasure === m" :class="{ on: metronome.beatsPerMeasure === m }" @click="metronome.setBeatsPerMeasure(m)">{{ m }}/4</button>
        </div>
      </div>
      <div class="field">
        <span class="flabel">Temporizador</span>
        <div class="seg" role="radiogroup" aria-label="Duração do timer">
          <button v-for="p in metronome.timerPresets" :key="p" type="button" role="radio" :aria-checked="metronome.timerDuration === p" :class="{ on: metronome.timerDuration === p }" @click="metronome.setTimerDuration(p)">{{ presetLabel(p) }}</button>
        </div>
      </div>
      <div class="field full">
        <span class="flabel">Som</span>
        <div class="seg wrap" role="radiogroup" aria-label="Som do clique">
          <button v-for="o in SOUNDS" :key="o.value" type="button" role="radio" :aria-checked="metronome.soundType === o.value" :class="{ on: metronome.soundType === o.value }" @click="pickSound(o.value)">{{ o.label }}</button>
        </div>
      </div>
    </section>
  </main>
</template>

<style scoped>
.metro-fs {
  display: flex; flex-direction: column; gap: 16px; padding: 12px 14px 24px; max-width: 760px; width: 100%; margin: 0 auto; min-height: 0; overflow-y: auto;
  animation: view-in .32s cubic-bezier(.16, 1, .3, 1);
}
@keyframes view-in { from { opacity: 0; transform: translateY(8px); } }
.top { display: flex; align-items: center; gap: 10px; }
.top h1 { margin: 0; font-family: var(--font-display); font-size: var(--fs-title-lg); font-weight: 700; color: var(--text-strong); }
.back { width: 44px; height: 44px; border-radius: 12px; border: 1px solid var(--line-2); background: var(--surface-1); color: var(--text); display: grid; place-items: center; cursor: pointer; transition: background .15s, transform .1s; }
.back:hover { background: var(--surface-2); }

.hero { display: flex; flex-direction: column; align-items: center; gap: 20px; padding: 24px 14px; border-radius: 16px; background: var(--surface-0); border: 1px solid var(--line-3); transition: border-color .32s; }
.live .hero { border-color: var(--line-strong); }
.beats { display: flex; gap: 12px; flex-wrap: wrap; justify-content: center; min-height: 22px; align-items: center; }
.dot { width: 14px; height: 14px; border-radius: 999px; background: var(--surface-2); border: 1px solid var(--line-2); }
.dot.first { width: 18px; height: 18px; border-color: var(--line-strong); }
/* Glow = vivo: só a batida atual acende, e some sozinha */
.dot.on { background: var(--accent); border-color: var(--accent); animation: beat .28s cubic-bezier(.16, 1, .3, 1); box-shadow: 0 0 14px color-mix(in srgb, var(--accent) 70%, transparent); }
@keyframes beat { from { transform: scale(1.35); box-shadow: 0 0 22px var(--accent); } }

.bpm-row { display: flex; align-items: center; gap: 18px; }
.bpm { display: flex; flex-direction: column; align-items: center; min-width: 150px; }
.bpm-num { font-family: var(--font-display); font-weight: 700; font-size: 76px; line-height: 1; color: var(--text-strong); font-variant-numeric: tabular-nums; letter-spacing: -0.02em; animation: bpm-tick .16s cubic-bezier(.16, 1, .3, 1); transition: color .32s; }
@keyframes bpm-tick { from { opacity: .5; transform: scale(.94); } }
.bpm small { color: var(--text-muted); font-size: var(--fs-caption); }
.step { width: 56px; height: 56px; border-radius: 999px; border: 1px solid var(--line-2); background: var(--surface-1); color: var(--text); display: grid; place-items: center; cursor: pointer; transition: background .15s, transform .1s; }
.step:hover { background: var(--surface-2); }
.main-actions { display: flex; gap: 10px; }
/* Ação principal sempre amarela cheia; o estado aparece no ícone, no número e nos pulsos */
.play { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-width: 150px; min-height: 52px; padding: 0 24px; border-radius: 14px; border: 0; background: var(--accent); color: var(--on-accent); font: inherit; font-weight: 700; cursor: pointer; transition: transform .1s; }
/* TAP: o único botão invertido do sistema */
.tap { min-height: 52px; padding: 0 22px; border-radius: 14px; border: 0; background: var(--inverse-bg); color: var(--inverse-fg); font-family: var(--font-display); font-weight: 700; letter-spacing: .04em; cursor: pointer; transition: opacity .15s, transform .1s; }
.tap:hover { opacity: .9; }
.back:active, .step:active, .play:active, .tap:active { transform: scale(.98); }
.settings { display: grid; gap: 16px; padding: 16px; border-radius: 16px; background: var(--surface-0); border: 1px solid var(--line-3); }
.field { display: flex; flex-direction: column; gap: 8px; }
.flabel { font-size: var(--fs-caption); color: var(--text-muted); display: flex; justify-content: space-between; }
.flabel b { font-family: var(--font-display); color: var(--text-soft); font-variant-numeric: tabular-nums; }
.seg { display: inline-flex; align-self: flex-start; padding: 3px; gap: 2px; border: 1px solid var(--line-2); border-radius: 999px; background: var(--surface-1); }
.seg.wrap { flex-wrap: wrap; border-radius: 18px; }
.seg button { min-height: 40px; padding: 0 14px; border-radius: 999px; background: transparent; border: 0; color: var(--text-muted); font: inherit; font-variant-numeric: tabular-nums; cursor: pointer; transition: background .2s, color .2s, transform .1s; }
.seg button:hover { color: var(--text); }
.seg button.on { background: var(--surface-2); color: var(--text-strong); box-shadow: inset 0 0 0 1px var(--line-strong); }
input[type=range] { width: 100%; accent-color: var(--text-soft); min-height: 32px; }
/* Timer junto do BPM: corre com o Tocar; amarelo só enquanto vivo */
.timer-chip { display: inline-flex; align-items: center; gap: 6px; margin-top: 10px; padding: 0 2px 0 10px; border-radius: 999px; border: 1px solid var(--line-2); background: var(--surface-1); color: var(--text-muted); transition: color .32s, border-color .32s; }
.timer-chip.running { color: var(--accent-ink, var(--accent)); border-color: var(--line-strong); }
.timer-read { font-family: var(--font-display); font-weight: 700; font-size: var(--fs-title, 20px); font-variant-numeric: tabular-nums; color: var(--text-strong); min-width: 4ch; text-align: center; transition: color .32s; }
.timer-chip.running .timer-read { color: var(--accent); }
.timer-reset { width: 40px; height: 40px; border-radius: 999px; border: 0; background: transparent; color: var(--text-muted); display: grid; place-items: center; cursor: pointer; transition: background .15s, color .15s; }
.timer-reset:hover { background: var(--surface-2); color: var(--text); }

/* Volume vertical */
.hero { position: relative; }
.vol { position: absolute; right: 14px; top: 50%; transform: translateY(-50%); display: flex; flex-direction: column; align-items: center; gap: 8px; color: var(--text-muted); }
.vol b { font-family: var(--font-display); font-size: var(--fs-caption); color: var(--text-soft); font-variant-numeric: tabular-nums; }
.vol input[type=range] { writing-mode: vertical-lr; direction: rtl; width: 32px; height: 150px; min-height: 0; margin: 0; cursor: pointer; }
/* Celular: abre espaço para o volume vertical sem encostar no "+" */
@media (max-width: 719px) {
  .hero { padding-inline: 52px; }
  .bpm-row { gap: 10px; }
  .bpm { min-width: 108px; }
  .step { width: 48px; height: 48px; }
  .seg button { padding: 0 11px; }
}
.seg button:active, .timer-reset:active { transform: scale(.98); }
/* Compasso + Temporizador dividem a primeira linha; Som e Temporizador ocupam a largura toda */
@media (min-width: 720px) {
  .settings { grid-template-columns: 1fr 1fr; align-items: start; }
  .full { grid-column: 1 / -1; }
  /* Segmentos preenchem a coluna: sem sobra vazia à direita */
  .seg { align-self: stretch; display: flex; }
  .seg button { flex: 1; }
}

@media (min-width: 720px) {
  .metro-fs { padding: 20px 24px 32px; }
  .bpm-num { font-size: 112px; }
  .dot { width: 18px; height: 18px; }
  .dot.first { width: 22px; height: 22px; }
}

@media (prefers-reduced-motion: reduce) {
  .metro-fs { animation-name: view-fade; }
  @keyframes view-fade { from { opacity: 0; } }
  .dot.on { animation: none; }
  .bpm-num { animation-name: bpm-fade; }
  @keyframes bpm-fade { from { opacity: .5; } }
  .back:active, .step:active, .play:active, .tap:active, .seg button:active, .timer-reset:active { transform: none; }
}
</style>
