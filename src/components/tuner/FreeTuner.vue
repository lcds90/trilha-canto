<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { usePitchTracker } from '@/composables/usePitchTracker'
import { useMicDevices } from '@/composables/useMicDevices'
import MicSelect from '@/components/tuner/MicSelect.vue'
import { useSoundInstrument, type InstrumentKind } from '@/composables/useSoundInstrument'
import { useMidiInput } from '@/composables/useMidiInput'
import { useTunerTarget } from '@/composables/useTunerTarget'
import { useComputerKeyboardPiano } from '@/composables/useComputerKeyboardPiano'
import { KEY_ROW, noteToKey } from '@/lib/computerKeyboard'
import { VOICE_PARTS, midiToNote, noteFrequency, noteToMidi, voiceRange, type NoteName } from '@/lib/notes'
import { loadTunerPrefs, saveTunerPrefs, saveTuningChoice, tuningFor, type NotePickerMode, type TunerTuning } from '@/lib/tunerPrefs'
import { GUITAR_STRINGS, nearestChromatic, nearestString } from '@/lib/guitarTuning'
import { useTrailsStore } from '@/stores/trails'
import VoicePartPicker from '@/components/tuner/VoicePartPicker.vue'
import PianoKeyboard from '@/components/tuner/PianoKeyboard.vue'

// ============ PREFERÊNCIAS ============
// Padrão ao abrir: voz no Canto, cromático nos demais; a escolha manual persiste
const trails = useTrailsStore()
const trailInstrument = computed(() => trails.activeTrail?.instrument)
const prefs = ref(loadTunerPrefs())
const tuning = ref<TunerTuning>(tuningFor(prefs.value, trailInstrument.value))
// Acompanha a troca de trilha enquanto montado
watch(trailInstrument, i => { tuning.value = tuningFor(loadTunerPrefs(), i) })
function chooseTuning(t: TunerTuning) {
  tuning.value = t
  if (trailInstrument.value) saveTuningChoice(trailInstrument.value, t)
}
const isVoice = computed(() => tuning.value === 'voz')
// Salva mesclando: o modo (livre/vocalizes) e o naipe também são gravados por outras telas
watch(prefs, p => saveTunerPrefs({ ...loadTunerPrefs(), voice: p.voice, instrument: p.instrument, picker: p.picker }), { deep: true })

const voice = computed(() => VOICE_PARTS.find(v => v.id === prefs.value.voice)!)
const gridNotes = computed(() => voiceRange(prefs.value.voice))
const keyboardNotes = computed(() => voiceRange(prefs.value.voice, 3))

// ============ ALVO E INSTRUMENTO ============
const { target, targetFrequency, press } = useTunerTarget(gridNotes.value[Math.floor(gridNotes.value.length / 2)]!)
// Ao trocar de naipe, o alvo vai para o meio da nova faixa
watch(() => prefs.value.voice, () => press(gridNotes.value[Math.floor(gridNotes.value.length / 2)]!))

const instrument = useSoundInstrument()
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

// ============ TECLADO DO COMPUTADOR ============
/** Oitava base: começa no primeiro Dó dentro da faixa do naipe. */
function startOctave(): number {
  const low = voice.value.low
  const o = Number(low.slice(-1))
  return low.startsWith('C') && !low.startsWith('C#') ? o : o + 1
}
const keyboardMode = computed(() => prefs.value.picker === 'teclado')
const { baseOctave } = useComputerKeyboardPiano(keyboardMode, { onNoteOn, onNoteOff }, startOctave())
watch(() => prefs.value.voice, () => { baseOctave.value = startOctave() })
/** Letra de cada tecla do piano na tela que o teclado do computador toca. */
const keyLabels = computed<Record<NoteName, string>>(() => {
  const out: Record<NoteName, string> = {}
  for (const n of keyboardNotes.value) {
    const k = noteToKey(n, baseOctave.value)
    if (k) out[n] = k.toUpperCase()
  }
  return out
})
const kbdSpan = computed(() => {
  const first = `C${baseOctave.value}`
  return `${first}–${midiToNote(noteToMidi(first) + KEY_ROW.length - 1)}`
})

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
const mic = useMicDevices()
const dynTarget = ref(440)
const trackerTarget = computed(() => (isVoice.value ? targetFrequency.value : dynTarget.value))
const {
  isListening, permissionError, detectedFrequency, detectedNoteName, centsOff, clampedCents,
  isAboveNoiseGate, accuracyStatus, feedbackColor, inTuneStreakPercent, toggleListening, stopListening,
} = usePitchTracker({ targetFrequency: trackerTarget, deviceId: mic.selectedId })
// Violão/cromático: o alvo acompanha a nota detectada (corda ou semitom mais próximo)
const nearest = computed(() => {
  const f = detectedFrequency.value
  if (f === null || isVoice.value) return null
  return tuning.value === 'violao' ? nearestString(f) : nearestChromatic(f)
})
watch(() => nearest.value?.note, n => { if (n) dynTarget.value = noteFrequency(n) })
const TUNINGS: { id: TunerTuning; label: string }[] = [
  { id: 'voz', label: 'Voz' }, { id: 'violao', label: 'Violão' }, { id: 'cromatico', label: 'Cromático' },
]
// Com a permissão concedida, os nomes reais dos microfones ficam disponíveis
watch(isListening, on => { if (on) void mic.refresh() })
// Ponteiro em transform (0–100% da régua), sem animar propriedade de layout
const pointer = computed(() => clampedCents.value + 50)
const inTune = computed(() => isListening.value && accuracyStatus.value === 'in-tune')

// A animação de troca só vale depois da primeira troca (não soma com a entrada da tela)
const pickerSwitched = ref(false)
function setPicker(m: NotePickerMode) {
  if (m !== prefs.value.picker) pickerSwitched.value = true
  prefs.value.picker = m
}

onUnmounted(() => {
  instrument.releaseAll()
  instrument.dispose()
  stopListening()
  midi.disconnect()
})
</script>

<template>
  <div class="free-tuner">
    <!-- Celular: tipo e naipe viram selects lado a lado; no desktop o wrapper some (display: contents) -->
    <div class="tune-row">
      <div class="seg tuning-seg" role="radiogroup" aria-label="Tipo de afinação">
        <button v-for="t in TUNINGS" :key="t.id" type="button" role="radio" :aria-checked="tuning === t.id" :class="{ on: tuning === t.id }" @click="chooseTuning(t.id)">{{ t.label }}</button>
      </div>
      <select class="tuning-select" aria-label="Tipo de afinação" :value="tuning" @change="chooseTuning(($event.target as HTMLSelectElement).value as TunerTuning)">
        <option v-for="t in TUNINGS" :key="t.id" :value="t.id">{{ t.label }}</option>
      </select>
      <VoicePartPicker v-if="isVoice" v-model="prefs.voice" />
    </div>
    <div v-if="tuning === 'violao'" class="strings" aria-label="Cordas do violão">
      <span v-for="n in GUITAR_STRINGS" :key="n" :class="{ on: nearest?.note === n, ok: nearest?.note === n && inTune }">{{ n }}</span>
    </div>

    <!-- Medidor: o momento autoral é "afinado" — leitura e ponteiro acendem e respiram enquanto você sustenta -->
    <section class="meter" :class="{ live: isListening, 'in-tune': inTune }">
      <div class="readouts">
        <div class="ro">
          <span class="lbl">{{ isVoice ? 'Alvo' : 'Nota' }}</span>
          <!-- Nota e Hz trocam juntos e só com entrada: nunca mostra nota antiga com frequência nova -->
          <div :key="isVoice ? target : nearest?.note" class="target-swap">
            <strong class="target-note">{{ isVoice ? target : (nearest?.note ?? '—') }}</strong>
            <small>{{ (isVoice ? targetFrequency : trackerTarget).toFixed(2) }} Hz</small>
          </div>
        </div>
        <div class="ro center" :style="{ '--fb': feedbackColor }">
          <span class="cents">{{ centsOff !== null ? `${centsOff > 0 ? '+' : ''}${centsOff}` : '—' }}</span>
          <small>{{ inTune ? 'afinado' : 'cents' }}</small>
        </div>
        <div class="ro">
          <span class="lbl">{{ isVoice ? 'Sua voz' : 'Detectado' }}</span>
          <strong :style="{ color: detectedNoteName ? feedbackColor : 'var(--text-dim)' }">{{ detectedNoteName ?? '—' }}</strong>
          <small>{{ detectedFrequency !== null ? `${detectedFrequency.toFixed(1)} Hz` : '--- Hz' }}</small>
        </div>
      </div>
      <div class="gauge" aria-hidden="true">
        <div class="zone"></div>
        <div class="mid"></div>
        <div class="ptr-track" :class="{ on: isListening && isAboveNoiseGate && centsOff !== null }" :style="{ transform: `translateX(${pointer}%)` }">
          <div class="ptr" :style="{ background: feedbackColor }"></div>
        </div>
      </div>
      <div class="hold" aria-hidden="true"><div class="hold-fill" :style="{ transform: `scaleX(${inTuneStreakPercent / 100})` }"></div></div>
      <div class="mic-row">
        <button type="button" class="mic" :class="{ on: isListening }" :aria-pressed="isListening" @click="toggleListening">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /><path v-if="isListening" d="M3 3l18 18" /></svg>
          {{ isListening ? 'Parar microfone' : 'Ativar microfone' }}
        </button>
        <MicSelect v-model="mic.selectedId.value" :options="mic.options.value" />
        <span class="hint">Use fone de ouvido para o afinador ouvir só a sua voz</span>
      </div>
      <p v-if="permissionError" class="err">{{ permissionError }}</p>
    </section>

    <!-- Controles de som e modo -->
    <section v-if="isVoice" class="controls">
      <div class="seg" role="radiogroup" aria-label="Modo de escolha das notas">
        <button type="button" role="radio" :aria-checked="prefs.picker === 'grade'" :class="{ on: prefs.picker === 'grade' }" @click="setPicker('grade')">Notas</button>
        <button type="button" role="radio" :aria-checked="prefs.picker === 'teclado'" :class="{ on: prefs.picker === 'teclado' }" @click="setPicker('teclado')">Teclado</button>
      </div>
      <div class="seg" role="radiogroup" aria-label="Som">
        <button type="button" role="radio" :aria-checked="prefs.instrument === 'synth'" :class="{ on: prefs.instrument === 'synth' }" @click="prefs.instrument = 'synth'">Sintetizador</button>
        <button type="button" role="radio" :aria-checked="prefs.instrument === 'piano'" :class="{ on: prefs.instrument === 'piano', loading: instrument.loading.value }" @click="prefs.instrument = 'piano'">Piano</button>
      </div>
      <span v-if="instrument.loading.value" class="status" role="status">Carregando piano…</span>
      <span v-else-if="pianoError" class="status err" role="status">Piano indisponível offline</span>
      <div class="midi">
        <button v-if="midi.supported && midi.status.value !== 'connected'" type="button" class="ghost" @click="midi.connect">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2" /><path d="M7 6v7M12 6v7M17 6v7" /></svg>
          Conectar MIDI
        </button>
        <span v-if="midiLabel" class="status" :class="{ linked: midi.status.value === 'connected' }">{{ midiLabel }}</span>
      </div>
    </section>

    <section v-if="isVoice" class="picker">
      <p class="range">Faixa {{ voice.label }}: {{ voice.low }}–{{ voice.high }}</p>
      <p v-if="keyboardMode" class="kbd-hint">
        Toque também pelo teclado do computador: <kbd>A</kbd>…<kbd>;</kbd> tocam {{ kbdSpan }} ·
        <kbd>Z</kbd> <kbd>X</kbd> descem e sobem a oitava. Neste modo, dos atalhos do app só <kbd>1</kbd> a <kbd>4</kbd> e <kbd>←</kbd> <kbd>→</kbd> seguem ativos.
      </p>
      <!-- Troca de modo só com entrada: o painel novo aparece no lugar, sem quadro vazio -->
      <PianoKeyboard
          v-if="prefs.picker === 'teclado'"
          key="kb"
          :class="{ 'mode-in': pickerSwitched }"
          :notes="keyboardNotes"
          :target="target"
          :held="instrument.held.value"
          :key-labels="keyLabels"
          @note-on="onNoteOn"
          @note-off="onNoteOff"
        />
        <div v-else key="grid" class="grid" :class="{ 'mode-in': pickerSwitched }">
          <button v-for="n in gridNotes" :key="n" type="button" :class="{ on: n === target, sharp: n.includes('#') }" :aria-pressed="n === target" @click="tapGrid(n)">{{ n }}</button>
        </div>
    </section>
  </div>
</template>

<style scoped>
.free-tuner { display: flex; flex-direction: column; gap: 14px; }
.tune-row { display: contents; }
.tuning-select { display: none; }

/* ---- Medidor ---- */
.meter { padding: 14px; border-radius: 16px; background: var(--surface-0); border: 1px solid var(--line-3); display: flex; flex-direction: column; gap: 12px; transition: border-color .3s; }
.meter.in-tune { border-color: color-mix(in srgb, var(--ok) 45%, var(--line-3)); }
.readouts { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; }
.ro { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 10px 4px; border-radius: 14px; background: var(--surface-1); border: 1px solid var(--line-2); }
.ro .lbl { font-size: var(--fs-caption); color: var(--text-muted); }
.ro strong, .cents { font-family: var(--font-display); font-weight: 700; font-variant-numeric: tabular-nums; font-size: var(--fs-display-sm); color: var(--text-strong); line-height: 1.1; }
.ro small { font-size: var(--fs-caption); color: var(--text-dim); font-variant-numeric: tabular-nums; }
.ro.center { border-color: color-mix(in srgb, var(--fb) 55%, var(--line-2)); justify-content: center; transition: border-color .2s, box-shadow .32s cubic-bezier(.16, 1, .3, 1); }
.ro.center .cents { color: var(--fb); transition: color .2s; }
.in-tune .ro.center { box-shadow: inset 0 0 0 1px var(--ok); background: var(--ok-tint); }
.in-tune .ro.center small { color: var(--ok-ink); }

.gauge { position: relative; height: 14px; border-radius: 999px; background: var(--surface-2); overflow: hidden; }
.zone { position: absolute; left: 35%; width: 30%; inset-block: 0; background: var(--ok-tint); transition: background .3s; }
.in-tune .zone { background: color-mix(in srgb, var(--ok) 30%, var(--ok-tint)); animation: zone-breathe 1.4s ease-in-out infinite; }
/* Sustentando afinado, a zona verde respira (cor, sem brilho): o verde só significa "afinado" */
@keyframes zone-breathe { 50% { background: color-mix(in srgb, var(--ok) 45%, var(--ok-tint)); } }
.mid { position: absolute; left: 50%; inset-block: 0; width: 2px; margin-left: -1px; background: var(--ok); opacity: .7; }
.ptr-track { position: absolute; inset: 0; opacity: 0; transition: transform .09s linear, opacity .2s; will-change: transform; }
.ptr-track.on { opacity: 1; }
.ptr { position: absolute; left: 0; inset-block: 0; width: 6px; margin-left: -3px; border-radius: 3px; transition: background .2s; }
.hold { height: 6px; border-radius: 999px; background: var(--surface-2); overflow: hidden; }
.hold-fill { height: 100%; background: var(--ok); transform-origin: left; transition: transform .12s linear; }

.mic-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
/* Microfone desligado = ação principal (amarelo cheio); ligado = estado mostrado pelo medidor, botão neutro */
.mic {
  display: inline-flex; align-items: center; gap: 8px; min-height: 48px; padding: 0 18px; border-radius: 12px; border: 0;
  background: var(--accent); color: var(--on-accent); font: inherit; font-weight: 700; cursor: pointer; transition: background .2s, color .2s, transform .1s;
}
.mic.on { background: var(--surface-2); color: var(--text); border: 1px solid var(--line-2); }
.hint { font-size: var(--fs-caption); color: var(--text-muted); }
.err { color: var(--danger); font-size: var(--fs-caption); margin: 0; }

/* Cordas do violão: a mais próxima fica amarela; afinada, verde */
.strings { display: flex; gap: 8px; flex-wrap: wrap; }
.strings span { min-width: 52px; padding: 10px 12px; text-align: center; border-radius: 10px; border: 1px solid var(--line-2); background: var(--surface-1); font-family: var(--font-display); font-weight: 700; color: var(--text-muted); transition: color .2s, border-color .2s; }
.strings span.on { color: #ffe500; border-color: #ffe500; }
.strings span.ok { color: #22c55e; border-color: #22c55e; }

/* ---- Controles (seleção neutra: amarelo fica para alvo e ação principal) ---- */
.controls { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.seg { display: inline-flex; padding: 3px; gap: 2px; border: 1px solid var(--line-2); border-radius: 999px; background: var(--surface-1); }
.seg button { min-height: 40px; padding: 0 14px; border-radius: 999px; background: transparent; border: 0; color: var(--text-muted); font: inherit; cursor: pointer; transition: background .2s, color .2s, transform .1s; }
.seg button:hover { color: var(--text); }
.seg button.on { background: var(--surface-2); color: var(--text-strong); box-shadow: inset 0 0 0 1px var(--line-strong); }
.seg button.loading { animation: soft-pulse 1s ease-in-out infinite; }
@keyframes soft-pulse { 50% { opacity: .55; } }
.midi { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.ghost { display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 14px; border-radius: 12px; border: 1px solid var(--line-2); background: var(--surface-1); color: var(--text); font: inherit; cursor: pointer; transition: background .15s, transform .1s; }
.ghost:hover { background: var(--surface-2); }
.status { font-size: var(--fs-caption); color: var(--text-muted); }
.status.linked { color: var(--text-soft); display: inline-flex; align-items: center; gap: 6px; }
.status.linked::before { content: ''; width: 8px; height: 8px; border-radius: 999px; background: var(--text-soft); }
.status.err { color: var(--danger); }

/* ---- Seleção de nota ---- */
.picker { display: flex; flex-direction: column; gap: 8px; }
.range { margin: 0; font-size: var(--fs-caption); color: var(--text-muted); }
.kbd-hint { margin: 0; font-size: var(--fs-caption); color: var(--text-soft); line-height: 1.7; }
.kbd-hint kbd { display: inline-grid; place-items: center; min-width: 22px; height: 22px; padding: 0 5px; border-radius: 6px; background: var(--surface-2); border: 1px solid var(--line-2); font-family: var(--font-display); font-weight: 700; font-size: 12px; color: var(--text); }
/* Sem teclado físico (toque), a dica não se aplica */
@media (pointer: coarse) { .kbd-hint { display: none; } }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(56px, 1fr)); gap: 6px; }
.grid button {
  min-height: 44px; border-radius: 10px; border: 1px solid var(--line-2); background: var(--surface-1); color: var(--text);
  font-family: var(--font-display); font-weight: 700; font-variant-numeric: tabular-nums; cursor: pointer; transition: background .15s, border-color .2s, color .2s, transform .1s;
}
.grid button:hover { background: var(--surface-2); }
.grid button.sharp { background: var(--surface-0); color: var(--text-soft); }
/* Nota-alvo = "agora": mesmo tratamento do card selecionado */
.grid button.on { border-color: var(--accent); color: var(--text-strong); background: var(--accent-tint); }

/* Feedback de toque */
.mic:active, .seg button:active, .ghost:active, .grid button:active { transform: scale(.98); }

/* Trocas só com entrada (sem fase de saída, nada pisca) */
.target-swap { display: flex; flex-direction: column; align-items: center; gap: 2px; animation: swap-in .16s cubic-bezier(.16, 1, .3, 1); }
@keyframes swap-in { from { opacity: .4; transform: scale(.94); } }
.mode-in { animation: mode-in .18s cubic-bezier(.16, 1, .3, 1); }
@keyframes mode-in { from { opacity: .3; transform: translateY(4px); } }

@media (min-width: 720px) {
  .free-tuner { gap: 18px; }
  .ro strong, .cents { font-size: var(--fs-display); }
  .gauge { height: 18px; }
}

@media (max-width: 719px) {
  .tune-row { display: flex; gap: 8px; }
  .tuning-seg { display: none; }
  .tune-row .tuning-select { flex: 0 0 37%; }
  .tune-row .tuning-select:last-child { flex: 1; }
  .tuning-select, .tune-row :deep(.voice-select) {
    display: block; flex: 1 1 0; min-width: 0; min-height: 44px; padding: 0 12px; border-radius: 12px;
    border: 1px solid var(--line-2); background: var(--surface-1); color: var(--text); font: inherit; font-size: 16px; cursor: pointer;
  }
  /* Microfone: ação em largura total e o seletor embaixo, com o rótulo por cima */
  .mic-row { flex-direction: column; align-items: stretch; }
  .mic { justify-content: center; }
  .hint { text-align: center; }
}

/* Movimento reduzido: sem deslocamento/escala; cor, opacidade e brilho estático confirmam o estado */
@media (prefers-reduced-motion: reduce) {
  .in-tune .zone, .seg button.loading { animation: none; }
  .ptr-track { transition: opacity .2s; }
  .target-swap { animation-name: swap-fade; }
  .mode-in { animation-name: swap-fade; }
  @keyframes swap-fade { from { opacity: .4; } }
  .mic:active, .seg button:active, .ghost:active, .grid button:active { transform: none; }
}
</style>
