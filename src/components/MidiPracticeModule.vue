<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import type { Exercise, MidiExerciseConfig } from '@/types'
import { useRoutineStore } from '@/stores/routine'
import { useMidiInput, type MidiStatus } from '@/composables/useMidiInput'
import { useSoundInstrument } from '@/composables/useSoundInstrument'
import { usePitchTracker } from '@/composables/usePitchTracker'
import { expectedNotes, pressMidi, startMidi, type MidiProgress } from '@/lib/midiExercise'
import { FALLBACK_MSG, MIC_MUTE_MS, inputMode, micAccepts } from '@/lib/midiPractice'
import { isBlackKey, midiToNote, noteFrequency, noteToMidi, type NoteName } from '@/lib/notes'
import PianoKeyboard from '@/components/PianoKeyboard.vue'

const props = defineProps<{ nodeId: string; exercise: Exercise }>()
const routineStore = useRoutineStore()

const cfg = computed<MidiExerciseConfig>(() => props.exercise.midi ?? { mode: 'free', steps: [] })
const isFree = computed(() => cfg.value.mode === 'free')
const progress = ref<MidiProgress>(startMidi(cfg.value))
const expected = computed(() => expectedNotes(cfg.value, progress.value))

/** Faixa do piano: só a extensão do exercício (arredondada para teclas brancas, mín. uma oitava); toque livre usa C3–C6. */
const KB_LOW = 48
const KB_HIGH = 84
const keyRange = computed(() => {
  const all = cfg.value.steps.flat().map(noteToMidi)
  if (isFree.value || !all.length) return { low: KB_LOW, high: KB_HIGH }
  let low = Math.max(KB_LOW, Math.min(...all))
  let high = Math.min(KB_HIGH, Math.max(...all))
  while (low > KB_LOW && isBlackKey(midiToNote(low))) low--
  while (high < KB_HIGH && isBlackKey(midiToNote(high))) high++
  if (high - low < 12) high = Math.min(KB_HIGH, low + 12)
  while (high < KB_HIGH && isBlackKey(midiToNote(high))) high++
  if (high - low < 12) low = Math.max(KB_LOW, high - 12)
  return { low, high }
})

const MODE_LABEL: Record<MidiExerciseConfig['mode'], string> = {
  sequence: 'Toque as notas em ordem',
  chord: 'Toque as notas do acorde juntas',
  free: 'Toque livre',
}

// ============ TIMERS ============
let unmounted = false
const timers = new Set<ReturnType<typeof setTimeout>>()
function later(fn: () => void, ms: number) {
  const t = setTimeout(() => { timers.delete(t); if (!unmounted) fn() }, ms)
  timers.add(t)
}

// ============ SOM ============
const instrument = useSoundInstrument()
const audioError = ref(false)
/** Até quando o microfone ignora notas (o app acabou de tocar algo). */
let micMutedUntil = 0
function muteMic(ms = MIC_MUTE_MS) {
  micMutedUntil = Math.max(micMutedUntil, Date.now() + ms)
}
onMounted(async () => {
  try { await instrument.setKind('piano') } catch { audioError.value = true }
})

// ============ TECLAS ============
const screenHeld = ref<Set<number>>(new Set())
const deviceHeld = ref<Set<number>>(new Set())
const wrong = ref<number[]>([])

/** Notas seguradas em qualquer entrada (tela, teclado MIDI). */
function allHeld(): Set<number> {
  return new Set([...screenHeld.value, ...deviceHeld.value])
}

function check(midi: number) {
  if (isFree.value) return
  const wasDone = progress.value.done
  progress.value = pressMidi(cfg.value, progress.value, allHeld(), midi)
  if (progress.value.last === 'miss') {
    wrong.value = [midi]
    later(() => { wrong.value = [] }, 400)
  }
  if (!wasDone && progress.value.done) routineStore.toggleExercise(props.nodeId, props.exercise.id, true)
}

function press(midi: number, source: 'screen' | 'device') {
  const target = source === 'screen' ? screenHeld : deviceHeld
  target.value = new Set(target.value).add(midi)
  muteMic()
  void instrument.noteOn(midiToNote(midi))
  check(midi)
}
function release(midi: number, source: 'screen' | 'device') {
  const target = source === 'screen' ? screenHeld : deviceHeld
  const next = new Set(target.value)
  next.delete(midi)
  target.value = next
  if (!allHeld().has(midi)) instrument.noteOff(midiToNote(midi))
}

// ============ MIDI ============
const midi = useMidiInput({
  onNoteOn: (n: NoteName) => press(noteToMidi(n), 'device'),
  onNoteOff: (n: NoteName) => release(noteToMidi(n), 'device'),
})
const mode = computed(() => inputMode(midi.supported, midi.status.value))
const MIDI_STATUS_LABEL: Record<MidiStatus, string> = {
  idle: '',
  connected: 'Teclado MIDI conectado',
  'no-devices': 'Nenhum teclado MIDI encontrado. Conecte um ou use o piano na tela.',
  denied: 'Acesso ao MIDI negado. Use o piano na tela ou o microfone.',
  unsupported: FALLBACK_MSG,
}
const midiMessage = computed(() => MIDI_STATUS_LABEL[midi.status.value])
/** No modo MIDI, o piano na tela também mostra as teclas seguradas no teclado. */
const keyboardHeld = computed(() => [...screenHeld.value, ...(mode.value === 'midi' ? deviceHeld.value : [])])

// ============ MICROFONE (sequência e livre) ============
const micAllowed = computed(() => cfg.value.mode !== 'chord')
const micTarget = computed(() => noteFrequency(midiToNote(expected.value[0] ?? 60)))
const pitch = usePitchTracker({ targetFrequency: micTarget })
/** Uma nota detectada vira um toque quando fica estável; repetir exige a nota mudar ou silenciar. */
const MIC_STABLE_MS = 180
let micCandidate: string | null = null
let micLast: string | null = null
watch(pitch.detectedNoteName, n => {
  micCandidate = n
  if (!n) { micLast = null; return }
  if (n === micLast) return
  later(() => {
    if (micCandidate !== n || n === micLast) return
    if (!micAccepts(Date.now(), micMutedUntil, playing.value)) return
    micLast = n
    const m = noteToMidi(n)
    check(m)
  }, MIC_STABLE_MS)
})
async function toggleMic() {
  if (pitch.isListening.value) pitch.stopListening()
  else await pitch.startListening()
}

// ============ EXEMPLO ============
const playing = ref(false)
async function playExample() {
  if (playing.value || isFree.value) return
  playing.value = true
  const steps = cfg.value.steps
  const STEP_MS = cfg.value.mode === 'chord' ? 1400 : 700
  for (let i = 0; i < steps.length; i++) {
    const notes = steps[i]!
    later(() => {
      muteMic(STEP_MS + MIC_MUTE_MS)
      for (const n of notes) void instrument.playNote(n, STEP_MS / 1000)
    }, i * STEP_MS)
  }
  later(() => { playing.value = false; muteMic() }, steps.length * STEP_MS)
}

function restart() {
  progress.value = startMidi(cfg.value)
  wrong.value = []
}

const stepLabel = computed(() => (cfg.value.steps[progress.value.step] ?? []).join(' '))

onUnmounted(() => {
  unmounted = true
  for (const t of timers) clearTimeout(t)
  timers.clear()
  pitch.stopListening()
  instrument.dispose()
  midi.disconnect()
})
</script>

<template>
  <section class="midi" aria-label="Prática no teclado">
    <header class="top">
      <p class="mode">{{ MODE_LABEL[cfg.mode] }}</p>
      <ol v-if="!isFree" class="steps" aria-hidden="true">
        <li
          v-for="(_, i) in cfg.steps"
          :key="i"
          :class="{ hit: i < progress.step, now: i === progress.step && !progress.done }"
        ></li>
      </ol>
    </header>

    <div v-if="!isFree" class="status" aria-live="polite">
      <template v-if="progress.done">
        <span class="ok">Card concluído!</span>
        <button type="button" class="btn-ghost" @click="restart">Recomeçar</button>
      </template>
      <template v-else>
        <span class="next">Agora: <strong>{{ stepLabel }}</strong></span>
        <span v-if="progress.last === 'hit'" class="ok">Acertou!</span>
        <span v-else-if="progress.last === 'miss'" class="bad">Tente de novo</span>
      </template>
    </div>

    <PianoKeyboard
      :held="keyboardHeld"
      :expected="expected"
      :wrong="wrong"
      :low="keyRange.low"
      :high="keyRange.high"
      @press="press($event, 'screen')"
      @release="release($event, 'screen')"
    />

    <div class="actions">
      <button v-if="!isFree" type="button" class="btn-ghost" :disabled="playing || instrument.loading.value" @click="playExample">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5zM15.5 8.5a5 5 0 0 1 0 7" /></svg>
        Ouvir exemplo
      </button>
      <button v-if="midi.supported && mode !== 'midi'" type="button" class="btn-ghost" @click="midi.connect">Conectar teclado MIDI</button>
      <button v-if="micAllowed" type="button" class="btn-ghost" :aria-pressed="pitch.isListening.value" :class="{ on: pitch.isListening.value }" @click="toggleMic">
        {{ pitch.isListening.value ? 'Parar microfone' : 'Usar microfone' }}
      </button>
    </div>

    <p v-if="pitch.isListening.value" class="muted">Ouvindo: {{ pitch.detectedNoteName.value ?? '—' }}</p>
    <p v-if="midiMessage" class="muted" :class="{ okline: mode === 'midi' }">
      {{ midiMessage }}<template v-if="mode === 'midi' && midi.deviceNames.value.length"> · {{ midi.deviceNames.value.join(', ') }}</template>
    </p>
    <p v-if="pitch.permissionError.value" class="muted bad">{{ pitch.permissionError.value }}</p>
    <p v-if="audioError" class="muted">Piano indisponível; usando o sintetizador.</p>
  </section>
</template>

<style scoped>
.midi {
  display: flex; flex-direction: column; gap: 12px; padding: 14px;
  border-radius: 16px; background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.08);
}
.top { display: flex; flex-direction: column; gap: 8px; }
.mode { margin: 0; font-size: 0.8rem; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.75; }
.steps { display: flex; gap: 4px; list-style: none; margin: 0; padding: 0; }
.steps li { flex: 1; height: 6px; border-radius: 3px; background: rgba(255, 255, 255, 0.12); transition: background 0.3s; }
.steps li.now { background: var(--accent); }
.steps li.hit { background: var(--ok); }
.status { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; min-height: 40px; }
.next strong { color: var(--accent-ink); font-family: var(--font-display); font-size: var(--fs-readout); font-weight: 700; font-variant-numeric: tabular-nums; }
.ok { color: var(--ok-ink); font-size: var(--fs-title); font-weight: 600; }
.bad { color: var(--text-soft); font-size: var(--fs-title); font-weight: 600; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; }
.btn-ghost { display: inline-flex; gap: 8px; align-items: center; min-height: 44px; padding: 0 14px; border-radius: 10px; background: transparent; border: 1px solid var(--line-strong, rgba(255,255,255,.2)); color: var(--text-soft, inherit); font-weight: 600; cursor: pointer; }
.btn-ghost.on { background: var(--surface-2); border-color: var(--text-muted); color: var(--text-strong); }
.btn-ghost:disabled { opacity: 0.5; cursor: default; }
.btn-ghost:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.muted { margin: 0; opacity: 0.7; font-size: 0.8rem; }
.okline { color: #22c55e; opacity: 1; }
@media (min-width: 720px) {
  .midi { padding: 20px; gap: 16px; }
}
</style>
