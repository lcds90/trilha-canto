<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { useSoundInstrument } from '@/composables/useSoundInstrument'
import { useRoutineStore } from '@/stores/routine'
import { useStreakStore } from '@/stores/streak'
import {
  ROUND_SIZE, PASS_PERCENT, intervalById, makeQuestion, nextProgress, scoreRound,
  type EarDirection, type IntervalQuestion,
} from '@/lib/intervals'
import type { Exercise } from '@/types'

const props = defineProps<{ nodeId: string; exercise: Exercise }>()

const routineStore = useRoutineStore()
const streakStore = useStreakStore()
const instrument = useSoundInstrument()

const DIRECTION_LABEL: Record<EarDirection, string> = { asc: 'Subindo', desc: 'Descendo', harmonic: 'Juntas' }

/** Direção fixa do card; 'mixed' (ou ausente) usa as direções liberadas no progresso. */
const forced = computed<EarDirection | undefined>(() => {
  const d = props.exercise.intervals?.direction
  return d && d !== 'mixed' ? d : undefined
})

type Phase = 'intro' | 'asking' | 'answered' | 'done'
const phase = ref<Phase>('intro')
const question = ref<IntervalQuestion | null>(null)
const results = ref<{ intervalId: string; hit: boolean }[]>([])
const picked = ref<string | null>(null)
const sounding = ref<'root' | 'target' | 'both' | null>(null)
const unlockedNow = ref<string | null>(null)
const audioError = ref(false)

const step = computed(() => results.value.length)
const score = computed(() => scoreRound(results.value.map(r => r.hit)))
const lastHit = computed(() => results.value[results.value.length - 1]?.hit ?? false)

let pianoTried = false
let unmounted = false
const timers = new Set<number>()
function later(fn: () => void, ms: number) {
  if (unmounted) return
  const id = window.setTimeout(() => { timers.delete(id); fn() }, ms)
  timers.add(id)
}
function clearTimers() {
  for (const id of timers) window.clearTimeout(id)
  timers.clear()
}

async function play() {
  const q = question.value
  if (!q) return
  clearTimers()
  instrument.releaseAll()
  if (!pianoTried) {
    pianoTried = true
    try { await instrument.setKind('piano') } catch { audioError.value = true /* segue no sintetizador */ }
    if (unmounted) return
  }
  if (q.direction === 'harmonic') {
    sounding.value = 'both'
    await instrument.playNote(q.root, 1.6)
    if (unmounted) return
    await instrument.playNote(q.target, 1.6)
    if (unmounted) return
    later(() => { sounding.value = null }, 1600)
    return
  }
  sounding.value = 'root'
  await instrument.playNote(q.root, 0.9)
  if (unmounted) return
  later(() => { sounding.value = 'target'; void instrument.playNote(q.target, 1.2) }, 800)
  later(() => { sounding.value = null }, 2000)
}

function nextQuestion() {
  picked.value = null
  question.value = makeQuestion(streakStore.earStats, Math.random, ['C3', 'C4'], forced.value)
  phase.value = 'asking'
  void play()
}

function start() {
  results.value = []
  unlockedNow.value = null
  nextQuestion()
}

function answer(id: string) {
  if (phase.value !== 'asking' || !question.value) return
  picked.value = id
  results.value.push({ intervalId: question.value.intervalId, hit: id === question.value.intervalId })
  phase.value = 'answered'
}

function advance() {
  if (step.value < ROUND_SIZE) return nextQuestion()
  finish()
}

function finish() {
  clearTimers()
  instrument.releaseAll()
  sounding.value = null
  phase.value = 'done'
  const before = streakStore.earStats
  const after = nextProgress(before, results.value)
  unlockedNow.value = after.unlocked.find(id => !before.unlocked.includes(id))
    ?? (after.directions.length > before.directions.length ? `dir:${after.directions[after.directions.length - 1]}` : null)
  streakStore.setEarProgress(after)
  if (score.value.passed) routineStore.toggleExercise(props.nodeId, props.exercise.id, true)
}

const unlockLabel = computed(() => {
  const u = unlockedNow.value
  if (!u) return ''
  if (u.startsWith('dir:')) return `Novo modo liberado: intervalos ${DIRECTION_LABEL[u.slice(4) as EarDirection].toLowerCase()}`
  return `Novo intervalo liberado: ${intervalById(u)?.label ?? u}`
})

function optionState(id: string): string {
  if (phase.value !== 'answered' || !question.value) return ''
  if (id === question.value.intervalId) return 'right'
  if (id === picked.value) return 'wrong'
  return 'dim'
}

// Anel da tela final
const RING = 2 * Math.PI * 52
const ringOffset = computed(() => RING * (1 - score.value.percent / 100))

onUnmounted(() => {
  unmounted = true
  clearTimers()
  instrument.dispose()
  void streakStore.flushEarStats()
})
</script>

<template>
  <section class="ear" aria-label="Treino de intervalos" data-interval-trainer>
    <!-- Barra de 10 passos -->
    <ol class="steps" :aria-label="`Pergunta ${Math.min(step + (phase === 'asking' ? 1 : 0), ROUND_SIZE)} de ${ROUND_SIZE}`">
      <li
        v-for="i in ROUND_SIZE"
        :key="i"
        :class="{
          hit: results[i - 1]?.hit === true,
          miss: results[i - 1]?.hit === false,
          now: i === step + 1 && phase === 'asking',
        }"
      ></li>
    </ol>

    <!-- INTRO -->
    <div v-if="phase === 'intro'" class="intro">
      <div class="notes-viz idle" aria-hidden="true"><span></span><span></span></div>
      <h3>Treino de intervalos</h3>
      <p>Ouça duas notas e diga a distância entre elas. São {{ ROUND_SIZE }} perguntas; acerte {{ PASS_PERCENT }}% para concluir o card.</p>
      <p class="liberados">Liberados: {{ streakStore.earStats.unlocked.map(id => intervalById(id)?.short ?? id).join(' · ') }}</p>
      <button type="button" class="btn-primary" @click="start">Começar</button>
    </div>

    <!-- PERGUNTA -->
    <div v-else-if="phase !== 'done' && question" class="ask">
      <div class="notes-viz" :class="[question.direction, sounding ? `s-${sounding}` : '']" aria-hidden="true">
        <span class="n1"></span><span class="n2"></span>
      </div>
      <p class="dir">{{ DIRECTION_LABEL[question.direction] }}</p>
      <button type="button" class="btn-ghost replay" :disabled="!!sounding || instrument.loading.value" @click="play">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" /></svg>
        Ouvir de novo
      </button>

      <div class="options" role="group" aria-label="Qual é o intervalo?">
        <button
          v-for="id in question.options"
          :key="`${step}-${id}`"
          type="button"
          class="opt"
          :class="optionState(id)"
          :disabled="phase === 'answered'"
          @click="answer(id)"
        >
          <strong>{{ intervalById(id)?.short }}</strong>
          <small>{{ intervalById(id)?.label }}</small>
        </button>
      </div>

      <div class="feedback" aria-live="polite">
        <template v-if="phase === 'answered'">
          <span :class="lastHit ? 'ok' : 'bad'">
            {{ lastHit ? 'Acertou!' : `Era ${intervalById(question.intervalId)?.label}` }}
          </span>
          <button type="button" class="btn-primary" @click="advance">{{ step < ROUND_SIZE ? 'Próxima' : 'Ver resultado' }}</button>
        </template>
      </div>
    </div>

    <!-- RESULTADO -->
    <div v-else-if="phase === 'done'" class="done" data-interval-result>
      <svg class="ring" width="128" height="128" viewBox="0 0 128 128" aria-hidden="true">
        <circle cx="64" cy="64" r="52" class="track" />
        <circle cx="64" cy="64" r="52" class="bar" :class="{ passed: score.passed }" :stroke-dasharray="RING" :stroke-dashoffset="ringOffset" />
      </svg>
      <p class="pct" role="status">{{ score.percent }}%</p>
      <p>{{ score.correct }} de {{ ROUND_SIZE }} · {{ score.passed ? 'Card concluído!' : `Faltou pouco: precisa de ${PASS_PERCENT}%` }}</p>
      <p v-if="unlockLabel" class="unlock">{{ unlockLabel }}</p>
      <p v-if="audioError" class="muted">Piano indisponível; usando o sintetizador.</p>
      <button type="button" class="btn-primary" @click="start">Refazer</button>
    </div>
  </section>
</template>

<style scoped>
.ear {
  display: flex; flex-direction: column; gap: 16px; padding: 20px;
  border-radius: 16px; background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.08); backdrop-filter: blur(12px);
  min-height: 320px;
}
.btn-primary { height: 44px; padding: 0 24px; border-radius: 10px; background: var(--accent, #ffe500); border: 0; color: var(--on-accent, #080816); font-weight: 700; cursor: pointer; }
.btn-ghost { display: inline-flex; gap: 8px; align-items: center; height: 40px; padding: 0 16px; border-radius: 10px; background: transparent; border: 1px solid var(--line-strong, rgba(255,255,255,.2)); color: var(--text-soft, inherit); font-weight: 600; cursor: pointer; }
.btn-ghost:disabled { opacity: 0.5; cursor: default; }
.steps { display: grid; grid-template-columns: repeat(10, 1fr); gap: 6px; list-style: none; margin: 0; padding: 0; }
.steps li { height: 6px; border-radius: 3px; background: rgba(255, 255, 255, 0.12); transition: background 0.3s, transform 0.3s; }
.steps li.now { background: #ffe500; animation: pulse 1.2s ease-in-out infinite; }
.steps li.hit { background: #22c55e; }
.steps li.miss { background: #ef4444; }

.intro, .ask, .done { display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center; }
.intro h3 { margin: 0; }
.intro p { margin: 0; max-width: 42ch; opacity: 0.85; }
.liberados { font-size: 0.85rem; opacity: 0.7; }
.dir { margin: 0; font-size: 0.8rem; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.7; }

/* Duas "notas" que acendem quando soam; a altura mostra a direção */
.notes-viz { position: relative; display: flex; gap: 28px; align-items: center; height: 72px; }
.notes-viz span {
  width: 28px; height: 28px; border-radius: 50%;
  background: rgba(255, 255, 255, 0.14); transition: transform 0.25s, background 0.25s, box-shadow 0.25s;
}
.notes-viz.asc .n2 { transform: translateY(-18px); }
.notes-viz.desc .n2 { transform: translateY(18px); }
.notes-viz.harmonic { flex-direction: column; gap: 6px; }
.notes-viz.s-root .n1, .notes-viz.s-target .n2, .notes-viz.s-both span {
  background: #ffe500; box-shadow: 0 0 0 6px rgba(255, 229, 0, 0.18), 0 0 24px rgba(255, 229, 0, 0.5);
}
.notes-viz.idle span { animation: bob 2s ease-in-out infinite; }
.notes-viz.idle span:last-child { animation-delay: 0.5s; }

.options { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 10px; width: 100%; max-width: 520px; }
.opt {
  display: flex; flex-direction: column; gap: 2px; padding: 12px 8px; border-radius: 12px; cursor: pointer;
  background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.12); color: inherit; font: inherit;
  transition: transform 0.15s, background 0.2s, border-color 0.2s, opacity 0.2s;
}
.opt:hover:not(:disabled) { transform: translateY(-2px); border-color: #ffe500; }
.opt:focus-visible { outline: 2px solid #ffe500; outline-offset: 2px; }
.opt strong { font-size: 1.1rem; }
.opt small { font-size: 0.72rem; opacity: 0.7; }
.opt:disabled { cursor: default; }
.opt.right { background: rgba(34, 197, 94, 0.22); border-color: #22c55e; animation: pop 0.4s ease-out; }
.opt.wrong { background: rgba(239, 68, 68, 0.18); border-color: #ef4444; animation: shake 0.4s ease-in-out; }
.opt.dim { opacity: 0.45; }

.feedback { min-height: 44px; display: flex; gap: 12px; align-items: center; }
.ok { color: #22c55e; font-weight: 600; }
.bad { color: #f87171; font-weight: 600; }

.ring { transform: rotate(-90deg); }
.ring circle { fill: none; stroke-width: 10; }
.ring .track { stroke: rgba(255, 255, 255, 0.1); }
.ring .bar { stroke: #ffe500; stroke-linecap: round; transition: stroke-dashoffset 1s ease-out; }
.ring .bar.passed { stroke: #22c55e; }
.pct { margin: -84px 0 40px; font-size: 1.8rem; font-weight: 700; }
.done p { margin: 0; }
.unlock { color: #8b5cf6; font-weight: 600; animation: pop 0.5s ease-out; }
.muted { opacity: 0.6; font-size: 0.8rem; }

@keyframes pulse { 50% { opacity: 0.5; } }
@keyframes bob { 50% { transform: translateY(-6px); } }
@keyframes pop { 0% { transform: scale(0.92); } 60% { transform: scale(1.06); } 100% { transform: scale(1); } }
@keyframes shake { 20%, 60% { transform: translateX(-6px); } 40%, 80% { transform: translateX(6px); } }

@media (prefers-reduced-motion: reduce) {
  .ear *, .ear *::before { animation: none !important; transition: none !important; }
}
</style>
