<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { usePitchTracker } from '@/composables/usePitchTracker'
import { useInstrument, type InstrumentKind } from '@/composables/useInstrument'
import { useMidiInput } from '@/composables/useMidiInput'
import { useTunerTarget } from '@/composables/useTunerTarget'
import { VOICE_PARTS, voiceRange, type NoteName } from '@/lib/notes'
import { loadTunerPrefs, saveTunerPrefs, type NotePickerMode } from '@/lib/tunerPrefs'
import VoicePartPicker from '@/components/tuner/VoicePartPicker.vue'
import PianoKeyboard from '@/components/tuner/PianoKeyboard.vue'

const router = useRouter()

// ============ PREFERÊNCIAS ============
const prefs = ref(loadTunerPrefs())
watch(prefs, p => saveTunerPrefs(p), { deep: true })

const voice = computed(() => VOICE_PARTS.find(v => v.id === prefs.value.voice)!)
const gridNotes = computed(() => voiceRange(prefs.value.voice))
const keyboardNotes = computed(() => voiceRange(prefs.value.voice, 3))

// ============ ALVO E INSTRUMENTO ============
const { target, targetFrequency, press } = useTunerTarget(gridNotes.value[Math.floor(gridNotes.value.length / 2)]!)
// Ao trocar de naipe, o alvo vai para o meio da nova faixa
watch(() => prefs.value.voice, () => press(gridNotes.value[Math.floor(gridNotes.value.length / 2)]!))

const instrument = useInstrument()
const pianoError = ref(false)

async function applyInstrument(k: InstrumentKind) {
  pianoError.value = false
  try {
    await instrument.setKind(k)
  } catch {
    // Sem rede e sem cache: volta ao sintetizador
    pianoError.value = true
    prefs.value.instrument = 'synth'
  }
}
watch(() => prefs.value.instrument, k => { if (k !== instrument.kind.value) applyInstrument(k) }, { immediate: true })

function onNoteOn(n: NoteName) {
  press(n)
  void instrument.noteOn(n)
}
function onNoteOff(n: NoteName) {
  instrument.noteOff(n)
}
function tapGrid(n: NoteName) {
  press(n)
  void instrument.playNote(n)
}

// ============ MIDI ============
const midi = useMidiInput({ onNoteOn, onNoteOff })
const midiLabel = computed(() => {
  switch (midi.status.value) {
    case 'unsupported': return 'Seu navegador não suporta MIDI (use Chrome ou Edge)'
    case 'denied': return 'Acesso ao MIDI negado'
    case 'no-devices': return 'Nenhum teclado MIDI encontrado'
    case 'connected': return midi.deviceNames.value.join(', ')
    default: return ''
  }
})

// ============ AFINADOR ============
const {
  isListening, permissionError, detectedFrequency, detectedNoteName, centsOff, clampedCents,
  isAboveNoiseGate, accuracyStatus, feedbackColor, inTuneStreakPercent, toggleListening, stopListening,
} = usePitchTracker({ targetFrequency })
const pointer = computed(() => clampedCents.value + 50)

function setPicker(m: NotePickerMode) { prefs.value.picker = m }

onUnmounted(() => {
  instrument.releaseAll()
  instrument.dispose()
  stopListening()
  midi.disconnect()
})
</script>

<template>
  <main class="tuner-fs">
    <header class="top">
      <button type="button" class="back" aria-label="Voltar às lições" @click="router.push('/')">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
      </button>
      <h1>Afinador</h1>
    </header>

    <VoicePartPicker v-model="prefs.voice" />

    <!-- Medidor -->
    <section class="meter" :class="accuracyStatus">
      <div class="readouts">
        <div class="ro">
          <span class="lbl">Alvo</span>
          <strong>{{ target }}</strong>
          <small>{{ targetFrequency.toFixed(2) }} Hz</small>
        </div>
        <div class="ro center" :style="{ borderColor: feedbackColor }">
          <span class="cents" :style="{ color: feedbackColor }">{{ centsOff !== null ? `${centsOff > 0 ? '+' : ''}${centsOff}` : '—' }}</span>
          <small>cents</small>
        </div>
        <div class="ro">
          <span class="lbl">Sua voz</span>
          <strong :style="{ color: detectedNoteName ? feedbackColor : 'var(--text-dim)' }">{{ detectedNoteName ?? '—' }}</strong>
          <small>{{ detectedFrequency !== null ? `${detectedFrequency.toFixed(1)} Hz` : '--- Hz' }}</small>
        </div>
      </div>
      <div class="gauge">
        <div class="zone"></div>
        <div class="mid"></div>
        <div v-if="isListening && isAboveNoiseGate && centsOff !== null" class="ptr" :style="{ left: `${pointer}%`, background: feedbackColor }"></div>
      </div>
      <div class="hold"><div class="hold-fill" :style="{ width: `${inTuneStreakPercent}%` }"></div></div>
      <div class="mic-row">
        <button type="button" class="mic" :class="{ on: isListening }" @click="toggleListening">
          {{ isListening ? 'Parar microfone' : 'Ativar microfone' }}
        </button>
        <span class="hint">Use fone de ouvido para o afinador ouvir só a sua voz</span>
      </div>
      <p v-if="permissionError" class="err">{{ permissionError }}</p>
    </section>

    <!-- Controles de som e modo -->
    <section class="controls">
      <div class="seg" role="radiogroup" aria-label="Modo de escolha das notas">
        <button type="button" role="radio" :aria-checked="prefs.picker === 'grade'" :class="{ on: prefs.picker === 'grade' }" @click="setPicker('grade')">Notas</button>
        <button type="button" role="radio" :aria-checked="prefs.picker === 'teclado'" :class="{ on: prefs.picker === 'teclado' }" @click="setPicker('teclado')">Teclado</button>
      </div>
      <div class="seg" role="radiogroup" aria-label="Som">
        <button type="button" role="radio" :aria-checked="prefs.instrument === 'synth'" :class="{ on: prefs.instrument === 'synth' }" @click="prefs.instrument = 'synth'">Sintetizador</button>
        <button type="button" role="radio" :aria-checked="prefs.instrument === 'piano'" :class="{ on: prefs.instrument === 'piano' }" @click="prefs.instrument = 'piano'">Piano</button>
      </div>
      <span v-if="instrument.loading.value" class="status">Carregando piano…</span>
      <span v-else-if="pianoError" class="status err">Piano indisponível offline</span>
      <div class="midi">
        <button v-if="midi.supported && midi.status.value !== 'connected'" type="button" @click="midi.connect">Conectar MIDI</button>
        <span v-if="midiLabel" class="status" :class="{ ok: midi.status.value === 'connected' }">{{ midiLabel }}</span>
      </div>
    </section>

    <section class="picker">
      <p class="range">Faixa {{ voice.label }}: {{ voice.low }}–{{ voice.high }}</p>
      <PianoKeyboard
        v-if="prefs.picker === 'teclado'"
        :notes="keyboardNotes"
        :target="target"
        :held="instrument.held.value"
        @note-on="onNoteOn"
        @note-off="onNoteOff"
      />
      <div v-else class="grid">
        <button v-for="n in gridNotes" :key="n" type="button" :class="{ on: n === target, sharp: n.includes('#') }" @click="tapGrid(n)">{{ n }}</button>
      </div>
    </section>
  </main>
</template>

<style scoped>
.tuner-fs { display: flex; flex-direction: column; gap: 14px; padding: 12px 14px 24px; max-width: 960px; width: 100%; margin: 0 auto; min-height: 0; overflow-y: auto; }
.top { display: flex; align-items: center; gap: 10px; }
.top h1 { margin: 0; font-family: var(--font-display); font-size: var(--fs-title-lg); color: var(--text-strong); }
.back { width: 40px; height: 40px; border-radius: 12px; border: 1px solid var(--line-2); background: var(--surface-1); color: var(--text); display: grid; place-items: center; cursor: pointer; }

.meter { padding: 14px; border-radius: 16px; background: var(--surface-0); border: 1px solid var(--line-3); display: flex; flex-direction: column; gap: 12px; }
.readouts { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; }
.ro { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 10px 4px; border-radius: 12px; background: var(--surface-1); border: 1px solid var(--line-2); }
.ro .lbl { font-size: var(--fs-caption); color: var(--text-muted); }
.ro strong { font-size: var(--fs-display-sm); color: var(--text-strong); font-family: var(--font-display); }
.ro small { font-size: var(--fs-caption); color: var(--text-dim); }
.ro.center { border-width: 2px; justify-content: center; }
.cents { font-size: var(--fs-display-sm); font-weight: 700; }
.gauge { position: relative; height: 14px; border-radius: 999px; background: var(--surface-2); overflow: hidden; }
.zone { position: absolute; left: 35%; width: 30%; top: 0; bottom: 0; background: var(--ok-tint); }
.mid { position: absolute; left: 50%; top: 0; bottom: 0; width: 2px; background: var(--ok); }
.ptr { position: absolute; top: 0; bottom: 0; width: 6px; margin-left: -3px; border-radius: 3px; transition: left .08s linear; }
.hold { height: 6px; border-radius: 999px; background: var(--surface-2); overflow: hidden; }
.hold-fill { height: 100%; background: var(--ok); transition: width .1s linear; }
.mic-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.mic { padding: 10px 16px; border-radius: 12px; border: 1px solid var(--accent-line); background: var(--accent-tint); color: var(--accent); font: inherit; font-weight: 600; cursor: pointer; }
.mic.on { background: var(--accent); color: var(--on-accent); }
.hint { font-size: var(--fs-caption); color: var(--text-muted); }
.err { color: var(--danger); font-size: var(--fs-caption); margin: 0; }

.controls { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.seg { display: inline-flex; border: 1px solid var(--line-2); border-radius: 12px; overflow: hidden; }
.seg button { padding: 8px 14px; background: var(--surface-1); border: 0; color: var(--text-soft); font: inherit; cursor: pointer; }
.seg button.on { background: var(--accent-tint); color: var(--accent); }
.midi { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.midi button { padding: 8px 14px; border-radius: 12px; border: 1px solid var(--line-2); background: var(--surface-1); color: var(--text); font: inherit; cursor: pointer; }
.status { font-size: var(--fs-caption); color: var(--text-muted); }
.status.ok { color: var(--ok); }
.status.err { color: var(--danger); }

.picker { display: flex; flex-direction: column; gap: 8px; }
.range { margin: 0; font-size: var(--fs-caption); color: var(--text-muted); }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(52px, 1fr)); gap: 6px; }
.grid button { padding: 10px 0; border-radius: 10px; border: 1px solid var(--line-2); background: var(--surface-1); color: var(--text); font: inherit; font-weight: 600; cursor: pointer; }
.grid button.sharp { background: var(--surface-0); color: var(--text-soft); }
.grid button.on { border-color: var(--accent); color: var(--accent); background: var(--accent-tint); }

@media (min-width: 720px) {
  .tuner-fs { padding: 20px 24px 32px; gap: 18px; }
  .ro strong, .cents { font-size: var(--fs-display); }
  .gauge { height: 18px; }
}
</style>
