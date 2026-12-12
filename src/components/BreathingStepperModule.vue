<script setup lang="ts">
import { ref, computed, watch, onUnmounted } from 'vue'
import { usePlayerStore } from '@/stores/player'
import { useRoutineStore } from '@/stores/routine'
import { useVoiceCoach } from '@/composables/useVoiceCoach'
import YouTubePlayer from '@/components/YouTubePlayer.vue'
import type { BreathingStepConfig } from '@/types'

const playerStore = usePlayerStore()
const routineStore = useRoutineStore()
const voiceCoach = useVoiceCoach()

const DEFAULT_STEPS: BreathingStepConfig[] = [
  {
    id: 'step-inhale',
    stepNumber: 1,
    title: 'Inspiração Costodiafragmática',
    subtitle: 'Expansão 360° das costelas inferiores',
    phase: 'inhale',
    durationSeconds: 5,
    instructionHtml:
      '<p>Inspire silenciosamente pelo nariz e boca entreaberta, direcionando o ar para a <strong>base das costelas e região lombar</strong>. Mantenha ombros e peito relaxados.</p>',
    tip: 'Sinta as costelas flutuantes abrirem lateralmente sem rigidez cervical.',
  },
  {
    id: 'step-hold',
    stepNumber: 2,
    title: 'Isometria e Sustentação',
    subtitle: 'Suspensão aberta (sem fechar a glote)',
    phase: 'hold',
    durationSeconds: 4,
    instructionHtml:
      '<p>Sustente a abertura intercostal mantendo a sensação de inspiração ativa (<em>appoggio</em>). <strong>Não tranque a garganta</strong>: a laringe deve permanecer livre e baixa.</p>',
    tip: 'Imagine que ainda está inspirando muito lentamente para manter as costelas abertas.',
  },
  {
    id: 'step-staccato',
    stepNumber: 3,
    title: "Expiração em Staccato ('s' / 'f' / 'x')",
    subtitle: 'Acionamento rítmico do suporte abdominal',
    phase: 'staccato',
    durationSeconds: 8,
    staccatoConsonant: 's',
    staccatoBpm: 90,
    instructionHtml:
      "<p>Emita pulsos curtos, precisos e articulados com a consoante selecionada (<strong>'s'</strong>, <strong>'f'</strong> ou <strong>'x'</strong>). A cada pulso, observe um leve recolhimento epigástrico/infraumbilical.</p>",
    tip: 'Acompanhe o pulso visual no anel circular para cada ataque em staccato.',
  },
  {
    id: 'step-exhale',
    stepNumber: 4,
    title: 'Expiração Contínua e Controle',
    subtitle: 'Fluxo de ar constante até o final do ciclo',
    phase: 'exhale',
    durationSeconds: 10,
    instructionHtml:
      '<p>Solte o ar em fluxo contínuo e homogêneo (em <em>"sss"</em> longo ou contando os tempos em voz projetada), resistindo ao colapso rápido do tórax.</p>',
    tip: 'Mantenha a pressão subglótica estável do primeiro ao último segundo.',
  },
]

const steps = ref<BreathingStepConfig[]>(structuredClone(DEFAULT_STEPS))
const currentStepIndex = ref<number>(0)
const completedStepIds = ref<Set<string>>(new Set())

// Temporizador circular de alta precisão
const isTimerRunning = ref<boolean>(false)
const elapsedMs = ref<number>(0)
const cycleCount = ref<number>(1)
const totalTargetCycles = ref<number>(3)
const autoAdvanceSteps = ref<boolean>(true)
const showEmbeddedReference = ref<boolean>(false)
const staccatoPulseActive = ref<boolean>(false)

let rafTimerId: number | null = null
let lastFrameTimestamp: number | null = null
let lastStaccatoBeatIndex = -1

const activeStep = computed<BreathingStepConfig>(() => {
  return steps.value[currentStepIndex.value] ?? steps.value[0]!
})

const totalDurationMs = computed<number>(() => activeStep.value.durationSeconds * 1000)

const remainingSeconds = computed<number>(() => {
  const rem = Math.max(0, (totalDurationMs.value - elapsedMs.value) / 1000)
  return Math.ceil(rem)
})

const remainingFormatted = computed<string>(() => {
  const secs = remainingSeconds.value
  const mins = Math.floor(secs / 60)
  const remSecs = secs % 60
  return `${mins.toString().padStart(2, '0')}:${remSecs.toString().padStart(2, '0')}`
})

const progressPercentage = computed<number>(() => {
  if (totalDurationMs.value <= 0) return 0
  return Math.min(100, Math.round((elapsedMs.value / totalDurationMs.value) * 100))
})

// Geometria SVG Circular Progress (r = 56 -> circunferência ≈ 351.86)
const CIRCLE_RADIUS = 56
const CIRCLE_CIRCUMFERENCE = 2 * Math.PI * CIRCLE_RADIUS

const strokeDashoffset = computed<number>(() => {
  const ratio = Math.min(1, Math.max(0, elapsedMs.value / Math.max(1, totalDurationMs.value)))
  return CIRCLE_CIRCUMFERENCE * (1 - ratio)
})

const phaseColor = computed<string>(() => {
  switch (activeStep.value.phase) {
    case 'inhale':
      return '#3b82f6' // Azul inspiração
    case 'hold':
      return '#eab308' // Amarelo isometria
    case 'staccato':
      return '#8b5cf6' // Roxo staccato
    case 'exhale':
      return '#22c55e' // Verde expiração controlada
    default:
      return '#22c55e'
  }
})

const phaseBadgeLabel = computed<string>(() => {
  switch (activeStep.value.phase) {
    case 'inhale':
      return '🌬️ Inspiração'
    case 'hold':
      return '🛡️ Isometria (Sustentação)'
    case 'staccato':
      return `⚡ Staccato ('${activeStep.value.staccatoConsonant?.toUpperCase() ?? 'S'}')`
    case 'exhale':
      return '🌊 Expiração Contínua'
    default:
      return ''
  }
})

// Extrai vídeo de referência do exercício ativo no Pinia (ou permite vídeo incorporado)
function extractYouTubeId(url: string): string | null {
  if (!url) return null
  if (url.includes('youtube.com/watch?v=')) {
    return url.split('v=')[1]?.split('&')[0] ?? null
  }
  if (url.includes('youtu.be/')) {
    return url.split('youtu.be/')[1]?.split('?')[0] ?? null
  }
  if (url.includes('youtube.com/embed/')) {
    return url.split('embed/')[1]?.split('?')[0] ?? null
  }
  return null
}

const activeExerciseVideoId = computed<string | null>(() => {
  const ex = playerStore.activeExercise
  if (!ex) return null
  const mediaList = ex.media || ex.videos || []
  for (const item of mediaList) {
    const id = extractYouTubeId(item.url)
    if (id) return id
  }
  if (ex.videoUrl) {
    return extractYouTubeId(ex.videoUrl)
  }
  return null
})

// Sincroniza passo sugerido quando o usuário troca de exercício na seção 'respiracao'
watch(
  () => playerStore.activeExercise?.id,
  (exId) => {
    pauseStepTimer()
    elapsedMs.value = 0
    if (!exId) return
    if (exId === 'resp-1') selectStep(0)
    else if (exId === 'resp-2') {
      steps.value[2]!.staccatoConsonant = 's'
      selectStep(2)
    } else if (exId === 'resp-3') {
      steps.value[2]!.staccatoConsonant = 'f'
      selectStep(2)
    } else if (exId === 'resp-4') {
      selectStep(3)
    }
  },
  { immediate: true }
)

function tickStepTimer(timestamp: number): void {
  if (!isTimerRunning.value) return
  if (lastFrameTimestamp === null) {
    lastFrameTimestamp = timestamp
  }
  const delta = timestamp - lastFrameTimestamp
  lastFrameTimestamp = timestamp
  elapsedMs.value = Math.min(totalDurationMs.value, elapsedMs.value + delta)

  // Pulso visual para o passo de Staccato ('s' / 'f' / 'x')
  if (activeStep.value.phase === 'staccato') {
    const bpm = activeStep.value.staccatoBpm ?? 90
    const beatIntervalMs = 60000 / bpm
    const currentBeatIdx = Math.floor(elapsedMs.value / beatIntervalMs)
    if (currentBeatIdx !== lastStaccatoBeatIndex) {
      lastStaccatoBeatIndex = currentBeatIdx
      staccatoPulseActive.value = true
      window.setTimeout(() => {
        staccatoPulseActive.value = false
      }, 140)
    }
  }

  if (elapsedMs.value >= totalDurationMs.value) {
    handleStepCompleted()
    return
  }

  rafTimerId = window.requestAnimationFrame(tickStepTimer)
}

function startStepTimer(): void {
  if (isTimerRunning.value) return
  if (elapsedMs.value >= totalDurationMs.value) {
    elapsedMs.value = 0
  }
  isTimerRunning.value = true
  lastFrameTimestamp = null
  lastStaccatoBeatIndex = -1
  voiceCoach.speak('Iniciando')
  rafTimerId = window.requestAnimationFrame(tickStepTimer)
}

function pauseStepTimer(): void {
  isTimerRunning.value = false
  lastFrameTimestamp = null
  staccatoPulseActive.value = false
  if (rafTimerId !== null) {
    window.cancelAnimationFrame(rafTimerId)
    rafTimerId = null
  }
}

function toggleStepTimer(): void {
  if (isTimerRunning.value) {
    pauseStepTimer()
  } else {
    startStepTimer()
  }
}

function resetStepTimer(): void {
  pauseStepTimer()
  elapsedMs.value = 0
  lastStaccatoBeatIndex = -1
}

function selectStep(index: number): void {
  if (index < 0 || index >= steps.value.length) return
  pauseStepTimer()
  currentStepIndex.value = index
  elapsedMs.value = 0
  lastStaccatoBeatIndex = -1
}

function adjustStepDuration(deltaSeconds: number): void {
  const nextVal = Math.max(2, Math.min(60, activeStep.value.durationSeconds + deltaSeconds))
  activeStep.value.durationSeconds = nextVal
  if (elapsedMs.value > nextVal * 1000) {
    elapsedMs.value = 0
  }
}

function setStaccatoConsonant(consonant: 's' | 'f' | 'x'): void {
  activeStep.value.staccatoConsonant = consonant
}

function handleStepCompleted(): void {
  pauseStepTimer()
  completedStepIds.value.add(activeStep.value.id)

  if (currentStepIndex.value < steps.value.length - 1) {
    if (autoAdvanceSteps.value) {
      currentStepIndex.value++
      elapsedMs.value = 0
      window.setTimeout(() => {
        startStepTimer()
      }, 450)
    }
  } else {
    // Finalizou o último passo do ciclo
    voiceCoach.speak('Finalizado')
    if (cycleCount.value < totalTargetCycles.value) {
      cycleCount.value++
      if (autoAdvanceSteps.value) {
        currentStepIndex.value = 0
        elapsedMs.value = 0
      }
    } else if (playerStore.activeNode && playerStore.activeExercise) {
      routineStore.toggleExercise(playerStore.activeNode.id, playerStore.activeExercise.id, true)
    }
  }
}

onUnmounted(() => {
  pauseStepTimer()
})
</script>

<template>
  <section class="breathing-stepper-card" aria-label="Módulo Guiado de Respiração e Apoio">
    <!-- Cabeçalho do Módulo -->
    <header class="module-header">
      <div class="module-title-group">
        <span class="module-icon">🫁</span>
        <div>
          <h3 class="module-title">Guia Step-by-Step: Respiração & Apoio</h3>
          <p class="module-subtitle">
            Ciclo {{ cycleCount }} de {{ totalTargetCycles }} •
            {{ completedStepIds.size }}/{{ steps.length }} passos concluídos
          </p>
        </div>
      </div>

      <div class="cycle-controls">
        <button
          type="button"
          class="cycle-chip"
          :class="{ active: autoAdvanceSteps }"
          @click="autoAdvanceSteps = !autoAdvanceSteps"
          v-tooltip="'Avançar automaticamente entre Inspiração → Isometria → Staccato → Expiração'"
        >
          {{ autoAdvanceSteps ? '🔄 Fluxo Contínuo' : '⏸ Passo Individual' }}
        </button>
      </div>
    </header>

    <!-- Barra de Steps (Stepper Horizontal Didático) -->
    <nav class="stepper-nav" aria-label="Passos do exercício de respiração">
      <button
        v-for="(step, idx) in steps"
        :key="step.id"
        type="button"
        class="step-item"
        :class="{
          'is-active': idx === currentStepIndex,
          'is-completed': completedStepIds.has(step.id),
        }"
        @click="selectStep(idx)"
      >
        <span class="step-circle">
          <template v-if="completedStepIds.has(step.id) && idx !== currentStepIndex">✓</template>
          <template v-else>{{ step.stepNumber }}</template>
        </span>
        <span class="step-label">{{ step.title.split(' ')[0] }}</span>
      </button>
    </nav>

    <!-- Painel Principal do Passo Ativo: Circular Progress + Instruções -->
    <div class="step-body-grid">
      <!-- Temporizador Circular (Circular Progress) -->
      <div class="circular-progress-column">
        <div
          class="circular-progress-wrapper"
          :class="{
            'is-running': isTimerRunning,
            'phase-inhale': activeStep.phase === 'inhale' && isTimerRunning,
            'phase-hold': activeStep.phase === 'hold' && isTimerRunning,
            'phase-staccato': staccatoPulseActive,
            'phase-exhale': activeStep.phase === 'exhale' && isTimerRunning,
          }"
        >
          <svg class="circular-svg" viewBox="0 0 132 132">
            <!-- Trilha de fundo -->
            <circle
              class="circular-track"
              cx="66"
              cy="66"
              :r="CIRCLE_RADIUS"
              fill="none"
              stroke-width="9"
            />
            <!-- Anel de progresso dinâmico -->
            <circle
              class="circular-fill"
              cx="66"
              cy="66"
              :r="CIRCLE_RADIUS"
              fill="none"
              stroke-width="9"
              stroke-linecap="round"
              :stroke="phaseColor"
              :stroke-dasharray="CIRCLE_CIRCUMFERENCE"
              :stroke-dashoffset="strokeDashoffset"
            />
          </svg>

          <!-- Conteúdo Central do Circular Progress -->
          <div class="circular-center-content">
            <span class="circular-time">{{ remainingFormatted }}</span>
            <span class="circular-percent">{{ progressPercentage }}%</span>
            <span v-if="activeStep.phase === 'staccato'" class="staccato-cue" :class="{ pulse: staccatoPulseActive }">
              {{ activeStep.staccatoConsonant?.toUpperCase() }}!
            </span>
          </div>
        </div>

        <!-- Ajuste rápido de segundos do passo -->
        <div class="duration-steppers">
          <button type="button" class="mini-step-btn" @click="adjustStepDuration(-1)" v-tooltip="'-1 segundo'">
            -1s
          </button>
          <span class="duration-tag">{{ activeStep.durationSeconds }}s</span>
          <button type="button" class="mini-step-btn" @click="adjustStepDuration(1)" v-tooltip="'+1 segundo'">
            +1s
          </button>
        </div>
      </div>

      <!-- Conteúdo Didático do Passo -->
      <div class="step-details-column">
        <div class="step-phase-row">
          <span class="phase-badge" :style="{ borderColor: phaseColor, color: phaseColor }">
            {{ phaseBadgeLabel }}
          </span>
          <span class="step-index-tag">Passo {{ activeStep.stepNumber }}/{{ steps.length }}</span>
        </div>

        <h4 class="step-heading">{{ activeStep.title }}</h4>
        <p class="step-subheading">{{ activeStep.subtitle }}</p>

        <!-- Seletor de consoante para o passo de Staccato -->
        <div v-if="activeStep.phase === 'staccato'" class="staccato-selector">
          <span class="staccato-label">Articulação:</span>
          <button
            v-for="cons in (['s', 'f', 'x'] as const)"
            :key="cons"
            type="button"
            class="consonant-chip"
            :class="{ active: activeStep.staccatoConsonant === cons }"
            @click="setStaccatoConsonant(cons)"
          >
            '{{ cons.toUpperCase() }}' staccato
          </button>
        </div>

        <!-- Instrução rica do passo -->
        <div class="step-instruction-box" v-html="activeStep.instructionHtml"></div>

        <!-- Dica técnica -->
        <div class="step-tip-banner">
          <span class="tip-emoji">💡</span>
          <span>{{ activeStep.tip }}</span>
        </div>
      </div>
    </div>

    <!-- Notas Textuais Personalizadas + Vídeo de Referência Incorporado -->
    <div v-if="playerStore.activeExercise?.notes || activeExerciseVideoId" class="reference-integration-box">
      <div class="reference-header-row">
        <span class="ref-section-label">📚 Material de Apoio e Vídeo de Referência</span>
        <button
          v-if="activeExerciseVideoId"
          type="button"
          class="toggle-video-btn"
          @click="showEmbeddedReference = !showEmbeddedReference"
        >
          {{ showEmbeddedReference ? '🔼 Ocultar Vídeo' : '🎬 Ver Vídeo de Referência' }}
        </button>
      </div>

      <div v-if="playerStore.activeExercise?.notes" class="exercise-custom-notes" v-html="playerStore.activeExercise.notes"></div>

      <div v-if="activeExerciseVideoId && showEmbeddedReference" class="embedded-video-frame">
        <YouTubePlayer :videoId="activeExerciseVideoId" :autoplay="false" />
      </div>
    </div>

    <!-- Rodapé de Controles do Stepper -->
    <footer class="stepper-footer">
      <button
        type="button"
        class="step-nav-btn"
        :disabled="currentStepIndex === 0"
        @click="selectStep(currentStepIndex - 1)"
      >
        ◀ Anterior
      </button>

      <div class="timer-main-actions">
        <button
          type="button"
          class="timer-play-btn"
          :class="{ running: isTimerRunning }"
          @click="toggleStepTimer"
        >
          {{ isTimerRunning ? '⏸ Pausar Passo' : '▶ Iniciar Passo' }}
        </button>
        <button
          type="button"
          class="timer-reset-btn"
          :disabled="elapsedMs === 0 && !isTimerRunning"
          @click="resetStepTimer"
          v-tooltip="'Reiniciar passo atual'"
        >
          ↺
        </button>
      </div>

      <button
        type="button"
        class="step-nav-btn primary-next"
        @click="currentStepIndex < steps.length - 1 ? selectStep(currentStepIndex + 1) : handleStepCompleted()"
      >
        {{ currentStepIndex < steps.length - 1 ? 'Próximo ▶' : '✓ Concluir Ciclo' }}
      </button>
    </footer>
  </section>
</template>

<style scoped>
.breathing-stepper-card {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.05);
}

.module-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.module-title-group {
  display: flex;
  align-items: center;
  gap: 8px;
}

.module-icon {
  font-size: 1.35rem;
}

.module-title {
  font-size: var(--fs-body);
  font-weight: 800;
  color: #0f172a;
  margin: 0;
}

.module-subtitle {
  font-size: var(--fs-caption);
  font-weight: 600;
  color: #64748b;
  margin: 0;
}

.cycle-chip {
  background: #f1f5f9;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  padding: 4px 8px;
  font-size: var(--fs-caption);
  font-weight: 700;
  color: #475569;
  cursor: pointer;
  transition: all 0.15s ease;
}

.cycle-chip.active {
  background: #eff6ff;
  border-color: #93c5fd;
  color: #1d4ed8;
}

/* ============ Stepper Navigation ============ */
.stepper-nav {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
  background: #f8fafc;
  padding: 8px;
  border-radius: 10px;
  border: 1px solid #e2e8f0;
}

.step-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 8px;
  padding: 6px 4px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.step-item:hover {
  background: #ffffff;
  border-color: #cbd5e1;
}

.step-item.is-active {
  background: #ffffff;
  border-color: #0f172a;
  box-shadow: 0 1px 4px rgba(15, 23, 42, 0.08);
}

.step-circle {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #e2e8f0;
  color: #475569;
  font-size: var(--fs-caption);
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;
}

.step-item.is-active .step-circle {
  background: #ffe500;
  color: #000000;
  border: 1px solid #000000;
}

.step-item.is-completed .step-circle {
  background: var(--ok);
  color: #ffffff;
}

.step-label {
  font-size: var(--fs-caption);
  font-weight: 700;
  color: #475569;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}

.step-item.is-active .step-label {
  color: #0f172a;
  font-weight: 800;
}

/* ============ Step Body & Circular Progress ============ */
.step-body-grid {
  display: grid;
  grid-template-columns: 140px 1fr;
  gap: 14px;
  align-items: center;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 12px;
}

@media (max-width: 480px) {
  .step-body-grid {
    grid-template-columns: 1fr;
    justify-items: center;
  }
}

.circular-progress-column {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.circular-progress-wrapper {
  position: relative;
  width: 128px;
  height: 128px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.35s ease;
}

.circular-progress-wrapper.phase-inhale {
  transform: scale(1.04);
}

.circular-progress-wrapper.phase-staccato {
  transform: scale(1.07);
}

.circular-svg {
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
}

.circular-track {
  stroke: #e2e8f0;
}

.circular-fill {
  transition: stroke-dashoffset 0.08s linear, stroke 0.25s ease;
}

.circular-center-content {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

.circular-time {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: var(--fs-title-lg);
  font-weight: 800;
  color: #0f172a;
  line-height: 1.1;
}

.circular-percent {
  font-size: var(--fs-caption);
  font-weight: 700;
  color: #64748b;
}

.staccato-cue {
  margin-top: 2px;
  font-size: var(--fs-caption);
  font-weight: 900;
  color: #7c3aed;
  background: #ede9fe;
  padding: 1px 6px;
  border-radius: 999px;
  transition: transform 0.1s ease, background 0.1s ease;
}

.staccato-cue.pulse {
  transform: scale(1.25);
  background: var(--purple);
  color: #ffffff;
}

.duration-steppers {
  display: flex;
  align-items: center;
  gap: 6px;
}

.mini-step-btn {
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 5px;
  padding: 2px 6px;
  font-size: var(--fs-caption);
  font-weight: 700;
  color: #334155;
  cursor: pointer;
}

.mini-step-btn:hover {
  background: #f1f5f9;
}

.duration-tag {
  font-size: var(--fs-caption);
  font-weight: 800;
  color: #0f172a;
  min-width: 28px;
  text-align: center;
}

/* ============ Detalhes Didáticos ============ */
.step-details-column {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  width: 100%;
}

.step-phase-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.phase-badge {
  font-size: var(--fs-caption);
  font-weight: 800;
  border: 1px solid;
  background: #ffffff;
  padding: 2px 8px;
  border-radius: 999px;
}

.step-index-tag {
  font-size: var(--fs-caption);
  font-weight: 700;
  color: #64748b;
}

.step-heading {
  font-size: var(--fs-lead);
  font-weight: 800;
  color: #0f172a;
  margin: 0;
}

.step-subheading {
  font-size: var(--fs-caption);
  font-weight: 600;
  color: #475569;
  margin: 0;
}

.staccato-selector {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 2px;
}

.staccato-label {
  font-size: var(--fs-caption);
  font-weight: 700;
  color: #475569;
}

.consonant-chip {
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  padding: 2px 8px;
  font-size: var(--fs-caption);
  font-weight: 800;
  color: #334155;
  cursor: pointer;
}

.consonant-chip.active {
  background: #7c3aed;
  border-color: #6d28d9;
  color: #ffffff;
}

.step-instruction-box {
  font-size: var(--fs-label);
  line-height: 1.45;
  color: #1e293b;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 8px 10px;
}

.step-instruction-box :deep(p) {
  margin: 0;
}

.step-tip-banner {
  display: flex;
  align-items: center;
  gap: 6px;
  background: #fffbeb;
  border: 1px solid #fde68a;
  border-radius: 6px;
  padding: 6px 8px;
  font-size: var(--fs-caption);
  font-weight: 600;
  color: #92400e;
}

/* ============ Referência e Vídeo Incorporado ============ */
.reference-integration-box {
  background: #f8fafc;
  border: 1px dashed #cbd5e1;
  border-radius: 8px;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.reference-header-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.ref-section-label {
  font-size: var(--fs-caption);
  font-weight: 800;
  color: #334155;
}

.toggle-video-btn {
  background: #0f172a;
  color: #ffffff;
  border: none;
  border-radius: 6px;
  padding: 4px 8px;
  font-size: var(--fs-caption);
  font-weight: 700;
  cursor: pointer;
}

.exercise-custom-notes {
  font-size: var(--fs-label);
  color: #334155;
  line-height: 1.4;
}

.embedded-video-frame {
  width: 100%;
  aspect-ratio: 16 / 9;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid #cbd5e1;
}

/* ============ Footer Controls ============ */
.stepper-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.step-nav-btn {
  background: #f8fafc;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  padding: 6px 10px;
  font-size: var(--fs-caption);
  font-weight: 700;
  color: #334155;
  cursor: pointer;
  transition: all 0.15s ease;
}

.step-nav-btn:hover:not(:disabled) {
  background: #e2e8f0;
  color: #0f172a;
}

.step-nav-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.step-nav-btn.primary-next {
  background: #0f172a;
  border-color: #0f172a;
  color: #ffffff;
}

.step-nav-btn.primary-next:hover {
  background: #334155;
}

.timer-main-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.timer-play-btn {
  background: #ffe500;
  border: 1px solid #d4b300;
  color: #000000;
  border-radius: 8px;
  padding: 6px 12px;
  font-size: var(--fs-label);
  font-weight: 800;
  cursor: pointer;
  transition: all 0.15s ease;
}

.timer-play-btn.running {
  background: #ef4444;
  border-color: #dc2626;
  color: #ffffff;
}

.timer-reset-btn {
  background: #f1f5f9;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  padding: 6px 8px;
  font-size: var(--fs-label);
  font-weight: 700;
  color: #475569;
  cursor: pointer;
}

.timer-reset-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
</style>
