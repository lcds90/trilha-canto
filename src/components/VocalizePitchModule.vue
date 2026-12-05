<script setup lang="ts">
import { computed, onUnmounted } from 'vue'
import { useAudioSynthesizer } from '@/composables/useAudioSynthesizer'
import { usePitchTracker } from '@/composables/usePitchTracker'
import { usePlayerStore } from '@/stores/player'
import { useRoutineStore } from '@/stores/routine'
import type { BaritoneNoteName } from '@/types'

const playerStore = usePlayerStore()
const routineStore = useRoutineStore()

// 1. Sintetizador de Referência Tone.js (Tessitura Barítono G2 - E4)
const {
  notes: baritoneNotes,
  targetNote,
  targetNoteInfo,
  targetFrequency,
  isSynthPlaying,
  isArpeggioPlaying,
  isDroneActive,
  activeArpeggioStepIndex,
  arpeggioSequence,
  setTargetNote,
  stepTargetNote,
  playReferenceNote,
  playBaritoneArpeggio,
  toggleSustainedDrone,
  stopAllAudio,
} = useAudioSynthesizer('C3')

// 2. Rastreador de Afinação Web Audio API + Pitchfinder (YIN)
const {
  isListening,
  permissionError,
  detectedFrequency,
  detectedNoteName,
  centsOff,
  clampedCents,
  rmsVolume,
  volumeThreshold,
  isAboveNoiseGate,
  accuracyStatus,
  directionHint,
  feedbackMessage,
  feedbackColor,
  inTuneStreakPercent,
  toggleListening,
  stopListening,
  setVolumeThreshold,
  resetStreak,
} = usePitchTracker({
  targetFrequency,
  initialVolumeThreshold: 0.015,
})

// Presets rápidos da tessitura de Barítono (G2 a E4)
const quickBaritonePresets: BaritoneNoteName[] = ['G2', 'A2', 'C3', 'E3', 'G3', 'A3', 'C4', 'E4']

// Posição percentual do ponteiro no medidor (-50 cents = 0%, 0 cents = 50%, +50 cents = 100%)
const gaugePointerPercent = computed<number>(() => {
  return ((clampedCents.value + 50) / 100) * 100
})

// Nível de volume RMS normalizado (0 a 100%) para barra visual do Noise Gate
const rmsLevelPercent = computed<number>(() => {
  return Math.min(100, Math.round((rmsVolume.value / 0.12) * 100))
})

const thresholdMarkerPercent = computed<number>(() => {
  return Math.min(100, Math.round((volumeThreshold.value / 0.12) * 100))
})

function handleSelectPreset(note: BaritoneNoteName): void {
  setTargetNote(note)
  resetStreak()
  void playReferenceNote(note, '1n')
}

function handleTranspose(semitones: number): void {
  stepTargetNote(semitones)
  resetStreak()
  void playReferenceNote(targetNote.value, '0.8n')
}

function handleMarkVocalizeCompleted(): void {
  if (playerStore.activeNode && playerStore.activeExercise) {
    routineStore.toggleExercise(playerStore.activeNode.id, playerStore.activeExercise.id, true)
  }
}

// Garante limpeza completa de microfone e áudio ao desmontar o componente
onUnmounted(() => {
  stopListening()
  stopAllAudio()
})
</script>

<template>
  <section class="vocalize-pitch-card" aria-label="Acompanhador de Afinação e Vocalises">
    <!-- 1. Cabeçalho do Módulo -->
    <header class="pitch-header">
      <div class="pitch-title-group">
        <span class="pitch-icon">🎯</span>
        <div>
          <h3 class="pitch-title">Acompanhador de Afinação (Barítono G2–E4)</h3>
          <p class="pitch-subtitle">
            Tone.js + Pitchfinder (YIN) • Margem de acerto: <strong>±15 cents</strong>
          </p>
        </div>
      </div>

      <!-- Botão de Microfone (Web Audio API) -->
      <button
        type="button"
        class="mic-toggle-btn"
        :class="{ listening: isListening }"
        @click="toggleListening"
      >
        <span class="mic-dot" v-if="isListening"></span>
        <span>{{ isListening ? '⏹ Parar Microfone' : '🎤 Ativar Microfone' }}</span>
      </button>
    </header>

    <!-- Alerta de Erro de Permissão de Microfone -->
    <div v-if="permissionError" class="mic-error-banner" role="alert">
      <span>⚠️ {{ permissionError }}</span>
    </div>

    <!-- 2. Seletor de Nota Alvo e Gerador Tone.js (Tessitura Barítono G2 - E4) -->
    <div class="synthesizer-panel">
      <div class="target-note-row">
        <div class="target-note-badge-box">
          <span class="target-label">NOTA ALVO</span>
          <div class="target-note-main">
            <button
              type="button"
              class="semitone-btn"
              :disabled="targetNote === 'G2'"
              @click="handleTranspose(-1)"
              title="Descer 1 semitom"
            >
              -1 st
            </button>

            <select
              class="note-select"
              :value="targetNote"
              @change="(e) => handleSelectPreset((e.target as HTMLSelectElement).value as BaritoneNoteName)"
              aria-label="Selecionar nota alvo na tessitura de Barítono"
            >
              <option v-for="item in baritoneNotes" :key="item.note" :value="item.note">
                {{ item.label }} — {{ item.frequency.toFixed(1) }} Hz
              </option>
            </select>

            <button
              type="button"
              class="semitone-btn"
              :disabled="targetNote === 'E4'"
              @click="handleTranspose(1)"
              title="Subir 1 semitom"
            >
              +1 st
            </button>
          </div>
          <span class="register-tag">{{ targetNoteInfo.registerZone }}</span>
        </div>

        <!-- Botões de Referência Sonora (Tone.js) -->
        <div class="tone-actions-group">
          <button
            type="button"
            class="tone-btn primary-tone"
            :class="{ playing: isSynthPlaying && !isArpeggioPlaying && !isDroneActive }"
            @click="playReferenceNote(targetNote, '1.2n')"
            title="Tocar a nota alvo de referência"
          >
            🔊 Tocar Nota ({{ targetNote }})
          </button>

          <button
            type="button"
            class="tone-btn"
            :class="{ playing: isDroneActive }"
            @click="toggleSustainedDrone(targetNote)"
            title="Sustentar nota contínua (Drone) para praticar afinação"
          >
            {{ isDroneActive ? '⏹ Parar Drone' : '🎹 Sustentar Nota' }}
          </button>

          <button
            type="button"
            class="tone-btn arpeggio-btn"
            :class="{ playing: isArpeggioPlaying }"
            @click="playBaritoneArpeggio()"
            title="Tocar arpejo maior (1-3-5-3-1) dentro da tessitura de Barítono"
          >
            {{ isArpeggioPlaying ? '⏹ Parar Arpejo' : '🎶 Arpejo (1-3-5-3-1)' }}
          </button>
        </div>
      </div>

      <!-- Chips Rápidos de Notas (G2 a E4) -->
      <div class="presets-bar">
        <span class="presets-label">Atalhos Barítono:</span>
        <div class="preset-chips-wrap">
          <button
            v-for="preset in quickBaritonePresets"
            :key="preset"
            type="button"
            class="note-preset-chip"
            :class="{ active: targetNote === preset }"
            @click="handleSelectPreset(preset)"
          >
            {{ preset }}
          </button>
        </div>
      </div>

      <!-- Visualizador dos Graus do Arpejo quando ativo -->
      <div v-if="isArpeggioPlaying" class="arpeggio-steps-bar">
        <span class="arp-title">Sequência do Arpejo:</span>
        <span
          v-for="(arpNote, idx) in arpeggioSequence"
          :key="`${arpNote}-${idx}`"
          class="arp-step-pill"
          :class="{ current: activeArpeggioStepIndex === idx }"
        >
          {{ arpNote }}
        </span>
      </div>
    </div>

    <!-- 3. Painel Visual de Feedback de Afinação em Tempo Real -->
    <div
      class="pitch-feedback-panel"
      :class="{
        'status-in-tune': accuracyStatus === 'in-tune',
        'status-near': accuracyStatus === 'near-flat' || accuracyStatus === 'near-sharp',
        'status-out': accuracyStatus === 'flat' || accuracyStatus === 'sharp',
      }"
    >
      <!-- Comparativo Numérico: Frequência Alvo vs Frequência Cantada -->
      <div class="frequency-comparison-grid">
        <div class="freq-card">
          <span class="freq-card-label">REFERÊNCIA (TONE.JS)</span>
          <strong class="freq-card-main">{{ targetNote }}</strong>
          <span class="freq-card-hz">{{ targetFrequency.toFixed(2) }} Hz</span>
        </div>

        <!-- Indicador Direcional Central (Subir / Afinado / Descer) -->
        <div class="direction-indicator-box" :style="{ borderColor: feedbackColor }">
          <span
            class="direction-arrow"
            :style="{ color: feedbackColor }"
            v-if="directionHint === 'subir'"
          >
            ⬆️ SUBIR
          </span>
          <span
            class="direction-arrow"
            :style="{ color: feedbackColor }"
            v-else-if="directionHint === 'descer'"
          >
            ⬇️ DESCER
          </span>
          <span
            class="direction-arrow"
            :style="{ color: feedbackColor }"
            v-else-if="directionHint === 'afinado'"
          >
            ✅ AFINADO
          </span>
          <span class="direction-arrow muted" v-else>
            {{ isListening ? '🎙️ CANTE' : '⏸ PAUSADO' }}
          </span>
          <span class="cents-pill" :style="{ color: feedbackColor }">
            {{
              centsOff !== null
                ? `${centsOff > 0 ? '+' : ''}${centsOff} cents`
                : '— cents'
            }}
          </span>
        </div>

        <div class="freq-card">
          <span class="freq-card-label">SUA VOZ (YIN)</span>
          <strong class="freq-card-main" :style="{ color: detectedNoteName ? feedbackColor : '#64748b' }">
            {{ detectedNoteName ?? '—' }}
          </strong>
          <span class="freq-card-hz">
            {{ detectedFrequency !== null ? `${detectedFrequency.toFixed(1)} Hz` : '--- Hz' }}
          </span>
        </div>
      </div>

      <!-- Medidor Linear de Cents (-50c a +50c com Zona Verde ±15c) -->
      <div class="cents-gauge-container">
        <div class="cents-scale-labels">
          <span>-50c (Baixo)</span>
          <span class="in-tune-zone-label">-15c ◄ ZONA VERDE ► +15c</span>
          <span>+50c (Alto)</span>
        </div>

        <div class="cents-gauge-track">
          <!-- Faixa central de acerto (±15 cents = de 35% a 65% da barra de 100 cents) -->
          <div class="cents-green-zone" title="Margem de acerto: ±15 cents"></div>
          <!-- Linha central 0 cents -->
          <div class="cents-center-line"></div>

          <!-- Ponteiro da voz do usuário -->
          <div
            v-if="isListening && isAboveNoiseGate && centsOff !== null"
            class="cents-pointer"
            :style="{
              left: `${gaugePointerPercent}%`,
              backgroundColor: feedbackColor,
              boxShadow: `0 0 10px ${feedbackColor}`,
            }"
          ></div>
        </div>
      </div>

      <!-- Mensagem de Diagnóstico em Tempo Real -->
      <div class="feedback-status-banner" :style="{ borderColor: feedbackColor }">
        <span class="status-dot" :style="{ backgroundColor: feedbackColor }"></span>
        <span class="status-text">{{ feedbackMessage }}</span>
      </div>

      <!-- Barra de Domínio da Nota (Sustentação Afinada) -->
      <div class="mastery-row">
        <div class="mastery-header">
          <span class="mastery-label">🎯 Estabilidade dentro de ±15 cents:</span>
          <span class="mastery-val">{{ Math.round(inTuneStreakPercent) }}%</span>
        </div>
        <div class="mastery-track">
          <div class="mastery-fill" :style="{ width: `${inTuneStreakPercent}%` }"></div>
        </div>
        <button
          v-if="inTuneStreakPercent >= 100 && !playerStore.activeExercise?.completed"
          type="button"
          class="complete-vocalize-btn"
          @click="handleMarkVocalizeCompleted"
        >
          🎉 Meta atingida! Marcar Vocalize como Concluído
        </button>
      </div>
    </div>

    <!-- 4. Controle de Ruído de Fundo (Noise Gate / Threshold no AnalyserNode) -->
    <footer class="noise-gate-footer">
      <div class="noise-gate-top">
        <span class="gate-label">
          🛡️ Filtro de Ruído (Threshold RMS): <strong>{{ (volumeThreshold * 1000).toFixed(0) }}</strong>
        </span>
        <span class="gate-state-tag" :class="{ active: isAboveNoiseGate }">
          {{ isAboveNoiseGate ? '🟢 Voz Detectada' : '⚪ Ignorando Ruído de Fundo' }}
        </span>
      </div>

      <!-- Medidor de Volume de Entrada vs Linha de Corte do Threshold -->
      <div class="rms-meter-bar">
        <div class="rms-meter-fill" :class="{ active: isAboveNoiseGate }" :style="{ width: `${rmsLevelPercent}%` }"></div>
        <div
          class="rms-threshold-marker"
          :style="{ left: `${thresholdMarkerPercent}%` }"
          title="Limite mínimo de volume (Noise Gate)"
        ></div>
      </div>

      <input
        type="range"
        min="0.004"
        max="0.08"
        step="0.002"
        :value="volumeThreshold"
        @input="(e) => setVolumeThreshold(Number((e.target as HTMLInputElement).value))"
        class="threshold-slider"
        aria-label="Ajustar limite de ruído de fundo do microfone"
      />
    </footer>
  </section>
</template>

<style scoped>
.vocalize-pitch-card {
  background: var(--surface-1);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.05);
}

.pitch-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.pitch-title-group {
  display: flex;
  align-items: center;
  gap: 8px;
}

.pitch-icon {
  font-size: 1.35rem;
}

.pitch-title {
  font-size: var(--fs-body);
  font-weight: 800;
  color: var(--text);
  margin: 0;
}

.pitch-subtitle {
  font-size: var(--fs-caption);
  font-weight: 600;
  color: var(--text-muted);
  margin: 0;
}

.mic-toggle-btn {
  width: 100%;
  justify-content: center;
  min-height: 44px;
  background: var(--inverse-bg);
  color: var(--inverse-fg);
  border: 1px solid var(--inverse-bg);
  border-radius: 8px;
  padding: 6px 12px;
  font-size: var(--fs-label);
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.mic-toggle-btn:hover {
  background: var(--text-soft);
}

.mic-toggle-btn.listening {
  background: #ef4444;
  border-color: #dc2626;
  color: #ffffff;
}

.mic-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--surface-1);
  animation: micPulse 1s infinite;
}

@keyframes micPulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.4; transform: scale(1.25); }
}

.mic-error-banner {
  background: var(--danger-tint);
  border: 1px solid var(--danger-line);
  color: var(--danger);
  padding: 8px 10px;
  border-radius: 8px;
  font-size: var(--fs-caption);
  font-weight: 700;
}

/* ============ Painel do Sintetizador (Tone.js) ============ */
.synthesizer-panel {
  background: var(--surface-0);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.target-note-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.target-note-badge-box {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
}

.target-label {
  font-size: var(--fs-caption);
  font-weight: 800;
  color: var(--text-muted);
  letter-spacing: 0.4px;
}

.target-note-main {
  display: flex;
  align-items: center;
  gap: 4px;
}

.semitone-btn {
  flex-shrink: 0;
  min-width: 44px;
  min-height: 44px;
  background: var(--surface-1);
  border: 1px solid var(--line-2);
  border-radius: 6px;
  padding: 4px 7px;
  font-size: var(--fs-caption);
  font-weight: 800;
  color: var(--text-soft);
  cursor: pointer;
}

.semitone-btn:hover:not(:disabled) {
  background: var(--surface-2);
}

.semitone-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.note-select {
  flex: 1;
  min-width: 0;
  min-height: 44px;
  background: var(--surface-1);
  border: 1px solid var(--inverse-bg);
  border-radius: 6px;
  padding: 4px 8px;
  font-size: 16px;
  font-weight: 800;
  color: var(--text);
  cursor: pointer;
}

.register-tag {
  font-size: var(--fs-caption);
  font-weight: 700;
  color: var(--text-soft);
}

.tone-actions-group {
  display: grid;
  grid-template-columns: 1fr;
  gap: 6px;
  width: 100%;
}

.tone-btn {
  min-height: 44px;
  background: var(--surface-1);
  border: 1px solid var(--line-2);
  border-radius: 8px;
  padding: 6px 10px;
  font-size: var(--fs-caption);
  font-weight: 800;
  color: var(--text);
  cursor: pointer;
  transition: all 0.15s ease;
}

.tone-btn:hover {
  background: var(--surface-2);
}

.tone-btn.primary-tone {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--on-accent);
}

.tone-btn.playing {
  background: var(--purple);
  border-color: var(--purple);
  color: var(--text-strong);
}

.presets-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  border-top: 1px dashed var(--line);
  padding-top: 8px;
}

.presets-label {
  font-size: var(--fs-caption);
  font-weight: 700;
  color: var(--text-muted);
}

.preset-chips-wrap {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.note-preset-chip {
  min-width: 40px;
  min-height: 36px;
  background: var(--surface-1);
  border: 1px solid var(--line-2);
  border-radius: 5px;
  padding: 2px 7px;
  font-size: var(--fs-caption);
  font-weight: 800;
  color: var(--text-soft);
  cursor: pointer;
}

.note-preset-chip.active {
  background: var(--inverse-bg);
  border-color: var(--inverse-bg);
  color: var(--inverse-fg);
}

.arpeggio-steps-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  background: var(--purple-tint);
  border-radius: 6px;
  padding: 5px 8px;
}

.arp-title {
  font-size: var(--fs-caption);
  font-weight: 800;
  color: var(--purple-soft);
}

.arp-step-pill {
  font-size: var(--fs-caption);
  font-weight: 800;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--surface-1);
  color: var(--purple-soft);
  border: 1px solid var(--purple-soft);
}

.arp-step-pill.current {
  background: #7c3aed;
  color: #ffffff;
  border-color: var(--purple);
  transform: scale(1.08);
}

/* ============ Painel de Feedback de Afinação ============ */
.pitch-feedback-panel {
  background: var(--surface-0);
  border: 2px solid var(--line);
  border-radius: 10px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  transition: border-color 0.2s ease, background 0.2s ease;
}

.pitch-feedback-panel.status-in-tune {
  border-color: var(--ok);
  background: var(--ok-tint);
}

.pitch-feedback-panel.status-near {
  border-color: #eab308;
  background: var(--accent-tint);
}

.pitch-feedback-panel.status-out {
  border-color: #ef4444;
  background: var(--danger-tint);
}

.frequency-comparison-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-areas: 'ref voice' 'dir dir';
  gap: 8px;
  align-items: center;
}

.freq-card {
  background: var(--surface-1);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 8px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.freq-card-label {
  font-size: var(--fs-caption);
  font-weight: 800;
  color: var(--text-muted);
}

.freq-card-main {
  font-size: var(--fs-title-lg);
  font-weight: 900;
  color: var(--text);
  line-height: 1.15;
}

.freq-card-hz {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: var(--fs-caption);
  font-weight: 700;
  color: var(--text-soft);
}

.frequency-comparison-grid > .freq-card:first-child { grid-area: ref; }
.frequency-comparison-grid > .freq-card:last-child { grid-area: voice; }

.direction-indicator-box {
  grid-area: dir;
  background: var(--surface-1);
  border: 2px solid var(--line-2);
  border-radius: 10px;
  padding: 6px 10px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 0;
}

.direction-arrow {
  font-size: var(--fs-label);
  font-weight: 900;
  letter-spacing: 0.3px;
}

.direction-arrow.muted {
  color: var(--text-dim);
}

.cents-pill {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: var(--fs-caption);
  font-weight: 800;
}

/* ============ Medidor Linear de Cents ============ */
.cents-gauge-container {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.cents-scale-labels {
  display: flex;
  justify-content: space-between;
  gap: 4px;
  flex-wrap: wrap;
  font-size: var(--fs-caption);
  font-weight: 700;
  color: var(--text-muted);
}

.in-tune-zone-label {
  color: var(--ok-ink);
  font-weight: 800;
}

.cents-gauge-track {
  position: relative;
  height: 16px;
  background: linear-gradient(
    90deg,
    rgba(239, 68, 68, 0.25) 0%,
    rgba(234, 179, 8, 0.28) 25%,
    rgba(34, 197, 94, 0.2) 35%,
    rgba(34, 197, 94, 0.2) 65%,
    rgba(234, 179, 8, 0.28) 75%,
    rgba(239, 68, 68, 0.25) 100%
  );
  border: 1px solid var(--line-2);
  border-radius: 999px;
  overflow: hidden;
}

/* Zona Verde de ±15 cents (35% a 65% da escala de -50 a +50) */
.cents-green-zone {
  position: absolute;
  left: 35%;
  width: 30%;
  top: 0;
  bottom: 0;
  background: rgba(34, 197, 94, 0.35);
  border-left: 1.5px dashed var(--ok-ink);
  border-right: 1.5px dashed var(--ok-ink);
}

.cents-center-line {
  position: absolute;
  left: 50%;
  top: 0;
  bottom: 0;
  width: 2px;
  background: var(--inverse-bg);
  transform: translateX(-50%);
}

.cents-pointer {
  position: absolute;
  top: 1px;
  bottom: 1px;
  width: 12px;
  border-radius: 999px;
  border: 2px solid var(--surface-1);
  transform: translateX(-50%);
  transition: left 0.06s linear, background-color 0.15s ease;
}

.feedback-status-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  background: var(--surface-1);
  border: 1px solid var(--line-2);
  border-radius: 8px;
  padding: 7px 10px;
}

.status-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}

.status-text {
  font-size: var(--fs-label);
  font-weight: 800;
  color: var(--text);
}

/* ============ Estabilidade / Domínio ============ */
.mastery-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.mastery-header {
  display: flex;
  justify-content: space-between;
  font-size: var(--fs-caption);
  font-weight: 700;
  color: var(--text-soft);
}

.mastery-val {
  color: var(--ok-ink);
  font-weight: 800;
}

.mastery-track {
  width: 100%;
  height: 6px;
  background: var(--line-2);
  border-radius: 999px;
  overflow: hidden;
}

.mastery-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--ok), #16a34a);
  transition: width 0.15s ease;
}

.complete-vocalize-btn {
  min-height: 44px;
  margin-top: 4px;
  background: var(--ok);
  color: #ffffff;
  border: none;
  border-radius: 8px;
  padding: 6px 10px;
  font-size: var(--fs-caption);
  font-weight: 800;
  cursor: pointer;
}

/* ============ Noise Gate Footer ============ */
.noise-gate-footer {
  background: var(--surface-0);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.noise-gate-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  font-size: var(--fs-caption);
  color: var(--text-soft);
}

.gate-state-tag {
  font-size: var(--fs-caption);
  font-weight: 700;
  color: var(--text-muted);
}

.gate-state-tag.active {
  color: var(--ok-ink);
}

.rms-meter-bar {
  position: relative;
  height: 6px;
  background: var(--line-2);
  border-radius: 999px;
  overflow: hidden;
}

.rms-meter-fill {
  height: 100%;
  background: var(--text-dim);
  transition: width 0.06s linear;
}

.rms-meter-fill.active {
  background: var(--ok);
}

.rms-threshold-marker {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  background: #ef4444;
}

.threshold-slider {
  width: 100%;
  height: 24px;
  accent-color: var(--text);
  cursor: pointer;
}

/* ============ Telas maiores ============ */
@media (min-width: 640px) {
  .vocalize-pitch-card { padding: 16px; }
  .mic-toggle-btn { width: auto; min-height: 36px; }
  .target-note-badge-box { width: auto; }
  .semitone-btn { min-width: 0; min-height: 32px; }
  .note-select { flex: 0 1 auto; min-height: 32px; font-size: var(--fs-label); }
  .tone-actions-group { display: flex; flex-wrap: wrap; width: auto; }
  .tone-btn { min-height: 36px; }
  .note-preset-chip { min-width: 0; min-height: 28px; }
  .frequency-comparison-grid {
    grid-template-columns: 1fr auto 1fr;
    grid-template-areas: 'ref dir voice';
  }
  .direction-indicator-box { min-width: 104px; }
  .complete-vocalize-btn { min-height: 36px; }
}
</style>
