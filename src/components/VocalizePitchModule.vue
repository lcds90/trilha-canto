<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useAudioSynthesizer } from '@/composables/useAudioSynthesizer'
import { usePitchTracker } from '@/composables/usePitchTracker'
import type { BaritoneNoteName } from '@/types'
import { useStreakStore } from '@/stores/streak'
import { ARPEGGIO_PATTERNS, CUSTOM_MAX_NOTES, CUSTOM_PATTERN_ID, buildArpeggio } from '@/lib/arpeggios'
import { VOICE_PARTS, voiceNoteInfos, type VoicePart } from '@/lib/notes'
import { loadTunerPrefs, saveTunerPrefs } from '@/lib/tunerPrefs'
import { useMicDevices } from '@/composables/useMicDevices'
import MicSelect from '@/components/tuner/MicSelect.vue'
import StreakTrackedNote from '@/components/tuner/StreakTrackedNote.vue'

// Naipe: o mesmo do afinador em tela cheia (preferência compartilhada)
const voicePart = ref<VoicePart>(loadTunerPrefs().voice)
const voiceInfo = computed(() => VOICE_PARTS.find(v => v.id === voicePart.value)!)
const baritoneNotes = computed(() => voiceNoteInfos(voicePart.value))
/** Nota inicial: primeiro Dó (ou a nota natural mais próxima) no terço grave da faixa. */
function startNote(): BaritoneNoteName {
  const list = baritoneNotes.value
  const lowThird = list.slice(0, Math.ceil(list.length / 2))
  return (lowThird.find(n => n.note.startsWith('C') && !n.note.includes('#')) ?? list.find(n => !n.note.includes('#')) ?? list[0]!).note
}

// 1. Sintetizador de Referência Tone.js (Tessitura Barítono G2 - E4)
const {
  targetNote,
  targetNoteInfo,
  targetFrequency,
  isSynthPlaying,
  isArpeggioPlaying,
  isDroneActive,
  activeArpeggioStepIndex,
  setTargetNote,
  playReferenceNote,
  playBaritoneArpeggio,
  toggleSustainedDrone,
  stopAllAudio,
} = useAudioSynthesizer(startNote(), baritoneNotes)

/** Tempo (s) sustentando no verde para encher a barra; escolha do usuário persiste entre sessões. */
const HOLD_KEY = 'trilha-canto:tuner-hold-seconds'
const HOLD_MIN = 1
const HOLD_MAX = 30
function loadHold(): number {
  const n = Number(localStorage.getItem(HOLD_KEY))
  return Number.isFinite(n) && n >= HOLD_MIN && n <= HOLD_MAX ? n : 3
}
const holdSeconds = ref<number>(loadHold())
watch(holdSeconds, v => {
  try { localStorage.setItem(HOLD_KEY, String(v)) } catch { /* armazenamento indisponível */ }
})
function setHold(v: number): void {
  if (!Number.isFinite(v)) return
  holdSeconds.value = Math.min(HOLD_MAX, Math.max(HOLD_MIN, Math.round(v)))
  resetStreak()
}

// 2. Rastreador de Afinação Web Audio API + Pitchfinder (YIN)
const mic = useMicDevices()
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
  feedbackColor,
  inTuneStreakPercent,
  toggleListening,
  stopListening,
  setVolumeThreshold,
  resetStreak,
} = usePitchTracker({
  targetFrequency,
  initialVolumeThreshold: 0.015,
  holdSeconds,
  deviceId: mic.selectedId,
})
// Com a permissão concedida, os nomes reais dos microfones ficam disponíveis
watch(isListening, on => { if (on) void mic.refresh() })

// Presets rápidos da tessitura de Barítono (G2 a E4)
/** Oitava da nota atual (G2–E4 → 2, 3 ou 4) e as notas naturais dela dentro da tessitura. */
/** Oitava exibida em "Notas" (independe do toque do arpejo; no personalizado só navega). */
const octave = ref<number>(Number(targetNote.value.slice(-1)))
const notesInOctave = (o: number) => baritoneNotes.value.filter(n => !n.note.includes('#') && n.note.endsWith(String(o)))
const octaveNotes = computed(() => notesInOctave(octave.value))
const OCTAVES = computed(() => [...new Set(baritoneNotes.value.map(n => Number(n.note.slice(-1))))])
const canOctaveDown = computed(() => octave.value > Math.min(...OCTAVES.value))
const canOctaveUp = computed(() => octave.value < Math.max(...OCTAVES.value))
/** Muda de oitava mantendo a mesma letra quando ela existe; senão vai para a nota mais próxima. */
function stepOctave(dir: -1 | 1): void {
  const list = notesInOctave(octave.value + dir)
  if (!list.length) return
  octave.value += dir
  if (soundMode.value === 'arpeggio' && isCustom.value) return
  const letter = selectedNote.value.replace(/\d$/, '').replace('#', '')
  const same = list.find(n => n.note.startsWith(letter))
  handleSelectPreset((same ?? (dir > 0 ? list[0] : list[list.length - 1])!).note)
}
const octaveTip = computed(() =>
  `Oitava ${octave.value}: ${targetNoteInfo.value.registerZone}. Cada oitava repete as mesmas notas (Dó, Ré, Mi…) mais agudas. Use as setas para subir ou descer; sua faixa de ${voiceInfo.value.label.toLowerCase()} vai de ${voiceInfo.value.low} a ${voiceInfo.value.high}.`)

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

const streakStore = useStreakStore()

/** Nota escolhida pelo usuário (o arpejo muda a nota-alvo a cada passo; esta não). */
const selectedNote = ref<BaritoneNoteName>(targetNote.value)

function handleSelectPreset(note: BaritoneNoteName): void {
  // Personalizado: tocar numa nota a adiciona à sequência
  if (soundMode.value === 'arpeggio' && arpPattern.value === CUSTOM_PATTERN_ID) {
    if (customFull.value) return
    addCustomNote(note)
    void playReferenceNote(note, '4n')
    return
  }
  if (isArpeggioPlaying.value) stopAllAudio()
  selectedNote.value = note
  setTargetNote(note)
  resetStreak()
  void playReferenceNote(note, '1n')
}

/** Um único controle de som: escolhe o modo e toca/para no botão de play. */
type SoundMode = 'note' | 'drone' | 'arpeggio'
const SOUND_MODES: { value: SoundMode; label: string }[] = [
  { value: 'note', label: 'Ouvir a nota' },
  { value: 'drone', label: 'Nota contínua' },
  { value: 'arpeggio', label: 'Arpejo' },
]
const soundMode = ref<SoundMode>('note')

/** Padrão do arpejo e sequência personalizada (persistem entre sessões). */
const PATTERN_KEY = 'trilha-canto:arp-pattern'
const CUSTOM_KEY = 'trilha-canto:arp-custom'
const PATTERN_OPTIONS = [...ARPEGGIO_PATTERNS.map(p => ({ id: p.id, label: p.label })), { id: CUSTOM_PATTERN_ID, label: 'Personalizado · monte a sua' }]
const validNotes = computed(() => new Set<string>(baritoneNotes.value.map(n => n.note)))
function loadCustom(): BaritoneNoteName[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOM_KEY) ?? '[]')
    return Array.isArray(raw) ? (raw.filter(n => validNotes.value.has(n)).slice(0, CUSTOM_MAX_NOTES) as BaritoneNoteName[]) : []
  } catch {
    return []
  }
}
const storedPattern = localStorage.getItem(PATTERN_KEY)
const arpPattern = ref<string>(PATTERN_OPTIONS.some(p => p.id === storedPattern) ? storedPattern! : 'major')
const customNotes = ref<BaritoneNoteName[]>(loadCustom())
watch(arpPattern, v => { try { localStorage.setItem(PATTERN_KEY, v) } catch { /* indisponível */ } })
watch(customNotes, v => { try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(v)) } catch { /* indisponível */ } }, { deep: true })
const isCustom = computed(() => arpPattern.value === CUSTOM_PATTERN_ID)
/** Sequência personalizada cheia: as notas ficam desativadas (sem adicionar nem tocar). */
const customFull = computed(() => isCustom.value && soundMode.value === 'arpeggio' && customNotes.value.length >= CUSTOM_MAX_NOTES)
function addCustomNote(note: BaritoneNoteName): void {
  if (customNotes.value.length < CUSTOM_MAX_NOTES) customNotes.value = [...customNotes.value, note]
}
function undoCustom(): void { customNotes.value = customNotes.value.slice(0, -1) }
function clearCustom(): void { customNotes.value = [] }

/** Sequência ativa: padrão a partir da nota escolhida, ou a personalizada. */
const arpeggioSequence = computed<BaritoneNoteName[]>(() => {
  if (isCustom.value) return customNotes.value
  const p = ARPEGGIO_PATTERNS.find(x => x.id === arpPattern.value) ?? ARPEGGIO_PATTERNS[0]!
  return buildArpeggio(selectedNote.value, p.intervals, baritoneNotes.value)
})
/** Trocar de naipe: para o som, volta a nota para a nova faixa e limpa o que ficou fora dela. */
watch(voicePart, v => {
  saveTunerPrefs({ ...loadTunerPrefs(), voice: v })
  stopAllAudio()
  const n = startNote()
  selectedNote.value = n
  setTargetNote(n)
  octave.value = Number(n.slice(-1))
  customNotes.value = customNotes.value.filter(x => validNotes.value.has(x))
  resetStreak()
})

const isSoundPlaying = computed(() => isArpeggioPlaying.value || isDroneActive.value || isSynthPlaying.value)
function playSound(): void {
  if (isSoundPlaying.value) {
    stopAllAudio()
    return
  }
  if (soundMode.value === 'note') void playReferenceNote(targetNote.value, '1.2n')
  else if (soundMode.value === 'drone') void toggleSustainedDrone(targetNote.value)
  else if (arpeggioSequence.value.length) void playBaritoneArpeggio(selectedNote.value, 700, arpeggioSequence.value)
}
// Trocar o modo com som tocando interrompe o anterior
watch([soundMode, arpPattern], () => { if (isSoundPlaying.value) stopAllAudio() })

/** Comemoração: emojis saltando quando a barra enche. */
const CELEBRATE_EMOJIS = ['🎉', '🎵', '✨', '🎤', '🌟', '🎶', '👏', '💛']
const celebrating = ref(false)
let celebrateTimer: number | null = null
/**
 * Arpejo: conta as notas da sequência cantadas na ordem. Uma nota vale quando a voz
 * fica nela por ARP_HOLD_MS (evita contar passagens rápidas entre notas).
 */
const ARP_HOLD_MS = 350
const arpHits = ref(0)
let arpHoldStart: number | null = null
const arpExpected = computed(() => arpeggioSequence.value[arpHits.value] ?? null)
watch(detectedFrequency, () => {
  if (soundMode.value !== 'arpeggio' || !isAboveNoiseGate.value || !arpExpected.value) {
    arpHoldStart = null
    return
  }
  const now = performance.now()
  if (detectedNoteName.value !== arpExpected.value) {
    arpHoldStart = null
    // Segurou outra nota: conta 1 erro da nota esperada por trecho (até trocar de nota)
    if (detectedNoteName.value !== wrongNote) { wrongNote = detectedNoteName.value; wrongStart = now; wrongCounted = false }
    else if (!wrongCounted && wrongStart !== null && now - wrongStart >= MISS_HOLD_MS) {
      streakStore.addTunerStats({ miss: arpExpected.value })
      wrongCounted = true
    }
    return
  }
  wrongNote = null
  if (arpHoldStart === null) arpHoldStart = now
  else if (now - arpHoldStart >= ARP_HOLD_MS) {
    const hitNote = arpExpected.value
    arpHits.value = Math.min(arpHits.value + 1, arpeggioSequence.value.length)
    streakStore.addTunerStats({ notes: 1, hit: hitNote }) // estatística do dia (gravada em lote)
    arpHoldStart = null
  }
})

/** Erros por nota: segurar a nota errada (arpejo) ou ficar fora do verde (nota/contínua) por MISS_HOLD_MS. */
const MISS_HOLD_MS = 1500
let wrongNote: string | null = null
let wrongStart: number | null = null
let wrongCounted = false
let offStart: number | null = null
let offCounted = false
watch(accuracyStatus, st => {
  if (soundMode.value === 'arpeggio') return
  const off = st === 'flat' || st === 'sharp' || st === 'near-flat' || st === 'near-sharp'
  if (!off) { offStart = null; offCounted = false; return }
  if (offStart === null) offStart = performance.now()
})
watch(detectedFrequency, () => {
  if (soundMode.value === 'arpeggio' || offStart === null || offCounted) return
  if (performance.now() - offStart >= MISS_HOLD_MS) {
    streakStore.addTunerStats({ miss: selectedNote.value })
    offCounted = true
  }
})
function resetArp(): void {
  arpHits.value = 0
  arpHoldStart = null
}
// Sequência nova (outra nota base, modo ou arpejo recomeçando) zera a contagem
watch([arpeggioSequence, soundMode], resetArp)
watch(isArpeggioPlaying, playing => { if (playing) resetArp() })

/** Progresso exibido na barra: tempo segurando (nota/contínua) ou notas acertadas (arpejo). */
const progressPercent = computed(() =>
  soundMode.value === 'arpeggio'
    ? (arpHits.value / Math.max(1, arpeggioSequence.value.length)) * 100
    : inTuneStreakPercent.value,
)
const progressLabel = computed(() =>
  soundMode.value === 'arpeggio'
    ? `Notas corretas: ${arpHits.value} de ${arpeggioSequence.value.length}`
    : `Segure na nota correta por ${holdSeconds.value}s`,
)

// Ao chegar a 100%: comemora e reinicia a barra para a próxima rodada
watch(progressPercent, (v, old) => {
  if (v >= 100 && old < 100) {
    // Nota/contínua: barra completa conta como acerto da nota escolhida
    streakStore.addTunerStats(soundMode.value === 'arpeggio' ? { rounds: 1 } : { rounds: 1, hit: selectedNote.value })
    celebrating.value = true
    if (celebrateTimer !== null) clearTimeout(celebrateTimer)
    celebrateTimer = window.setTimeout(() => {
      celebrating.value = false
      resetStreak()
      resetArp()
    }, 1800)
  }
})

/** Linha de contexto do card "Cante": grave/agudo quando fora, tolerância quando afinado. */
const toleranceLabel = computed(() => {
  const st = accuracyStatus.value
  if (st === 'in-tune') return 'dentro de ±15c'
  if (st === 'flat' || st === 'near-flat') return 'grave · meta ±15c'
  if (st === 'sharp' || st === 'near-sharp') return 'agudo · meta ±15c'
  return 'meta ±15c'
})

// App em segundo plano: grava agora o que falta (o lote pode não chegar a disparar)
function onVisibility(): void {
  if (document.visibilityState === 'hidden') void streakStore.flushTunerStats()
}
document.addEventListener('visibilitychange', onVisibility)

// Garante limpeza completa de microfone e áudio ao desmontar o componente
onUnmounted(() => {
  document.removeEventListener('visibilitychange', onVisibility)
  void streakStore.flushTunerStats()
  if (celebrateTimer !== null) clearTimeout(celebrateTimer)
  stopListening()
  stopAllAudio()
})
</script>

<template>
  <section class="vocalize-pitch" aria-label="Acompanhador de Afinação e Vocalises">
    <!-- 0. Como funciona e ajustes (recolhido) + atalho rápido do microfone -->
    <div class="tuner-top">
    <details class="tuner-help">
      <summary>Como funciona e ajustes</summary>
      <div class="help-body">
      <h4 class="help-title">Microfone</h4>
      <p class="settings-hint">O afinador compara a sua voz com a nota de referência em tempo real. Sem o microfone ligado ele não consegue dizer se você está afinado. Use o botão "Ativar/Ligado" ao lado do título para ligar e desligar a qualquer momento.</p>
      <h4 class="help-title">Como funciona</h4>
      <ul>
        <li><strong>Microfone:</strong> fica ligado durante a prática e escuta a nota que você canta. Nada é gravado.</li>
        <li><strong>Nota que você vai cantar:</strong> escolha em "Notas"; as setas trocam a oitava. Em "Som de referência" escolha entre ouvir a nota uma vez, nota contínua ou arpejo, e toque no play. No arpejo, escolha um padrão (maior, menor, oitava, escalas…) ou "Personalizado" para montar a sua sequência tocando nas notas.</li>
        <li><strong>Referência × Sua voz:</strong> à esquerda a nota pedida, à direita a que o afinador ouviu. No meio, a seta diz se você deve <em>subir</em> ou <em>descer</em>.</li>
        <li><strong>Barra colorida:</strong> o tracinho mostra o quanto você está fora. Na faixa verde central você está afinado (até 15 cents, uma pequena fração de meio tom).</li>
        <li><strong>Barra de progresso:</strong> em "Ouvir a nota" e "Nota contínua" enche enquanto você sustenta a nota afinada; no "Arpejo" conta as notas da sequência cantadas na ordem. Ao chegar a 100% ela comemora e recomeça. É só um apoio para o vídeo: concluir o card continua sendo pelo exercício.</li>
      </ul>
      <h4 class="help-title">Ajustes do microfone</h4>
      <MicSelect v-model="mic.selectedId.value" :options="mic.options.value" class="mic-pick" />
      <div class="noise-gate-footer">
      <p class="settings-hint">Se o afinador reage a barulho do ambiente, mova para a direita. Se não percebe sua voz, mova para a esquerda: a voz precisa passar da linha branca.</p>
      <div class="noise-gate-top">
        <span class="gate-label">
          Sensibilidade a ruído: <strong>{{ (volumeThreshold * 1000).toFixed(0) }}</strong>
        </span>
        <span class="gate-state-tag" :class="{ active: isAboveNoiseGate }">
          <span class="gate-dot" aria-hidden="true"></span>{{ isAboveNoiseGate ? 'Voz detectada' : 'Silêncio / ruído ignorado' }}
        </span>
      </div>

      <!-- Medidor de Volume de Entrada vs Linha de Corte do Threshold -->
      <div class="rms-meter-bar">
        <div class="rms-meter-fill" :class="{ active: isAboveNoiseGate }" :style="{ width: `${rmsLevelPercent}%` }"></div>
        <div
          class="rms-threshold-marker"
          :style="{ left: `${thresholdMarkerPercent}%` }"
          v-tooltip="'Limite mínimo de volume (Noise Gate)'"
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
      </div>
      </div>
    </details>
    <button
      type="button"
      class="mic-quick"
      :class="{ on: isListening }"
      :aria-pressed="isListening"
      :aria-label="isListening ? 'Desligar microfone' : 'Ativar microfone'"
      @click="toggleListening"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
        <rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        <path v-if="!isListening" d="M4 4l16 16" />
      </svg>
      <span>{{ isListening ? 'Ligado' : 'Ativar' }}</span>
    </button>
    </div>

    <!-- Alerta de Erro de Permissão de Microfone -->
    <div v-if="permissionError" class="mic-error-banner" role="alert">
      <svg class="ico" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2 20h20z" /><path d="M12 10v4M12 17v.01" /></svg>
      <span>{{ permissionError }}</span>
    </div>

    <!-- Sem microfone os painéis ficam inertes: visíveis, mas sem clique nem foco -->
    <div class="guided-body" :class="{ locked: !isListening }" :inert="!isListening || undefined">
    <!-- 3. Seletor de Nota Alvo e Gerador Tone.js (Tessitura Barítono G2 - E4) -->
    <div class="synthesizer-panel">
      <p class="card-hint">Configure o exercício</p>
      <!-- Naipe: define a faixa de notas, as oitavas e os arpejos -->
      <div class="target-note-row">
        <label class="field-label" for="tuner-voice">Naipe</label>
        <select id="tuner-voice" v-model="voicePart" class="note-select">
          <option v-for="v in VOICE_PARTS" :key="v.id" :value="v.id">{{ v.label }} · {{ v.low }}–{{ v.high }}</option>
        </select>
      </div>
      <!-- Som de referência -->
      <div class="target-note-row">
        <label class="field-label" for="tuner-sound">Som de referência</label>
        <div class="sound-line">
          <select id="tuner-sound" v-model="soundMode" class="note-select">
            <option v-for="m in SOUND_MODES" :key="m.value" :value="m.value">{{ m.label }}</option>
          </select>
        </div>

        <template v-if="soundMode === 'arpeggio'">
          <label class="field-label" for="tuner-pattern">Padrão</label>
          <div class="sound-line">
            <select id="tuner-pattern" v-model="arpPattern" class="note-select">
              <option v-for="p in PATTERN_OPTIONS" :key="p.id" :value="p.id">{{ p.label }}</option>
            </select>
          </div>
          <div v-if="isCustom" class="custom-ctl">
            <span class="custom-hint">{{ customFull ? `Limite de ${CUSTOM_MAX_NOTES} notas atingido. Desfaça ou limpe para trocar.` : `Toque nas notas abaixo para montar (${customNotes.length}/${CUSTOM_MAX_NOTES}).` }}</span>
            <button type="button" class="mini-btn" :disabled="!customNotes.length" @click="undoCustom">Desfazer</button>
            <button type="button" class="mini-btn" :disabled="!customNotes.length" @click="clearCustom">Limpar</button>
          </div>
        </template>
      </div>

      <div v-if="soundMode !== 'arpeggio'" class="hold-field">
        <span class="field-label">Tempo para encher a barra</span>
        <div class="hold-row">
          <label class="hold-input">
            <input type="number" :min="HOLD_MIN" :max="HOLD_MAX" inputmode="numeric" :value="holdSeconds" aria-label="Segundos segurando no verde" @change="(e) => setHold(Number((e.target as HTMLInputElement).value))" />
            <span>segundos</span>
          </label>
        </div>
      </div>

      <!-- Notas: oitava atual (setas + tooltip) e as notas dela -->
      <div class="presets-bar">
        <div class="notes-head">
          <span class="presets-label">Notas</span>
          <div class="octave-ctl">
            <button type="button" class="oct-btn" :disabled="!canOctaveDown" aria-label="Descer uma oitava" @click="stepOctave(-1)">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
            </button>
            <span class="oct-label" tabindex="0" aria-describedby="oct-tip">
              Oitava <strong>{{ octave }}</strong>
              <span id="oct-tip" role="tooltip" class="oct-tip">{{ octaveTip }}</span>
            </span>
            <button type="button" class="oct-btn" :disabled="!canOctaveUp" aria-label="Subir uma oitava" @click="stepOctave(1)">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
            </button>
          </div>
        </div>
        <div class="preset-chips-wrap">
          <button
            v-for="n in octaveNotes"
            :key="n.note"
            type="button"
            class="note-preset-chip"
            :class="{ active: !(soundMode === 'arpeggio' && isCustom) && selectedNote === n.note }"
            :aria-pressed="!(soundMode === 'arpeggio' && isCustom) && selectedNote === n.note"
            v-tooltip="customFull ? `Limite de ${CUSTOM_MAX_NOTES} notas` : n.label"
            :disabled="customFull"
            @click="handleSelectPreset(n.note)"
          >
            {{ n.note }}
          </button>
        </div>
      </div>

      <!-- Sequência do arpejo: aparece ao escolher o modo, destaca a nota atual ao tocar -->
      <div v-if="soundMode === 'arpeggio' && arpeggioSequence.length" class="arpeggio-steps-bar" :class="{ long: arpeggioSequence.length > 9 }" aria-label="Sequência do arpejo">
        <span
          v-for="(arpNote, idx) in arpeggioSequence"
          :key="`${arpNote}-${idx}`"
          class="arp-step-pill"
          :class="{ current: activeArpeggioStepIndex === idx, hit: idx < arpHits, next: isListening && idx === arpHits }"
        >
          {{ arpNote }}
        </span>
      </div>
    </div>

    <!-- 4. Painel Visual de Feedback de Afinação em Tempo Real -->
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
          <span class="freq-card-label">Referência</span>
          <strong class="freq-card-main">{{ targetNote }}</strong>
          <span class="freq-card-hz">{{ targetFrequency.toFixed(2) }} Hz</span>
          <span class="oct-zone" v-tooltip="targetNoteInfo.registerZone">{{ targetNoteInfo.registerZone.split(' (')[0] }}</span>
        </div>

        <!-- Indicador Direcional Central (Subir / Afinado / Descer) -->
        <div class="direction-indicator-box" :style="{ borderColor: feedbackColor }">
          <span
            class="direction-arrow"
            :style="{ color: feedbackColor }"
            v-if="directionHint === 'subir'"
          >
            <svg class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" /></svg> Subir
          </span>
          <span
            class="direction-arrow"
            :style="{ color: feedbackColor }"
            v-else-if="directionHint === 'descer'"
          >
            <svg class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M19 12l-7 7-7-7" /></svg> Descer
          </span>
          <span
            class="direction-arrow"
            :style="{ color: feedbackColor }"
            v-else-if="directionHint === 'afinado'"
          >
            <svg class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5 10 17l9-10" /></svg> Afinado
          </span>
          <span class="direction-arrow muted" v-else>
            <svg v-if="accuracyStatus === 'silent'" class="ico status-wait-ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" opacity=".25" /><path d="M21 12a9 9 0 0 0-9-9" /></svg>
            <svg v-else-if="isListening" class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
            <svg v-else class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6v12M15 6v12" /></svg>
            {{ isListening ? 'Cante' : 'Pausado' }}
          </span>
          <span class="cents-pill" :style="{ color: feedbackColor }">
            {{
              centsOff !== null
                ? `${centsOff > 0 ? '+' : ''}${centsOff} cents`
                : '— cents'
            }}
          </span>
          <!-- Tolerância do verde, antes no banner de status -->
          <small class="tolerance" :class="{ ok: accuracyStatus === 'in-tune' }">{{ toleranceLabel }}</small>
          <span class="sr-only" aria-live="polite">{{ accuracyStatus === 'silent' ? 'Aguardando sua voz' : '' }}</span>
        </div>

        <div class="freq-card">
          <span class="freq-card-label">Sua voz</span>
          <strong class="freq-card-main" :style="{ color: detectedNoteName ? feedbackColor : 'var(--text-dim)' }">
            {{ detectedNoteName ?? '—' }}
          </strong>
          <span class="freq-card-hz">
            {{ detectedFrequency !== null ? `${detectedFrequency.toFixed(1)} Hz` : '--- Hz' }}
          </span>
        </div>
      </div>

      <!-- Medidor Linear de Cents (-50c a +50c com Zona Verde ±15c) -->
      <div class="cents-gauge-container">

        <div class="cents-gauge-track">
          <!-- Faixa central de acerto (±15 cents = de 35% a 65% da barra de 100 cents) -->
          <div class="cents-green-zone" v-tooltip="'Margem de acerto: ±15 cents'"></div>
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
      <!-- Barra de Domínio da Nota (Sustentação Afinada) -->
      <div class="mastery-row">
        <!-- Play do som de referência junto da meta: ouvir e segurar no mesmo lugar -->
        <div class="mastery-line">
        <div class="mastery-main">
        <div class="mastery-header">
          <span class="mastery-label">{{ progressLabel }}</span>
          <span class="mastery-val">{{ Math.round(progressPercent) }}%</span>
        </div>
        <div class="mastery-track">
          <div class="mastery-fill" :style="{ width: `${progressPercent}%` }"></div>
        </div>
        </div>
        <button
          type="button"
          class="play-btn"
          :class="{ playing: isSoundPlaying }"
          :aria-label="isSoundPlaying ? 'Parar som' : `Tocar: ${SOUND_MODES.find(m => m.value === soundMode)?.label} (${targetNote})`"
          @click="playSound"
        >
          <svg v-if="isSoundPlaying" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" /></svg>
          <svg v-else width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
        </button>
        </div>
        <div v-if="celebrating" class="celebrate" aria-hidden="true">
          <span v-for="(e, i) in CELEBRATE_EMOJIS" :key="i" :style="{ '--i': i }">{{ e }}</span>
        </div>
        <p class="sr-only" aria-live="polite">{{ celebrating ? 'Muito bem! Você segurou a nota afinada.' : '' }}</p>
      </div>
      <StreakTrackedNote class="tracked-note" />
    </div>

    </div>

  </section>
</template>

<style scoped>
/* Sem moldura própria: o PanelFrame já é o card */
.vocalize-pitch {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
}

/* ============ Topo: ajuda + atalho do microfone ============ */
.tuner-top { position: relative; }
.mic-pick { margin-bottom: 10px; }
.tuner-help > summary { padding-right: 116px; }
.mic-quick {
  position: absolute; top: 6px; right: 6px; height: 32px; padding: 0 10px; display: inline-flex; align-items: center; gap: 6px;
  border-radius: 999px; border: 1px solid var(--line-2); background: var(--surface-1); color: var(--text-soft);
  font-size: var(--fs-caption); font-weight: 800; cursor: pointer; transition: background-color .15s ease, border-color .15s ease, color .15s ease;
}
.mic-quick:hover { border-color: var(--line-strong); color: var(--text); }
/* Ligado = estado ao vivo da prática (amarelo) */
.mic-quick.on { background: var(--accent-tint); border-color: var(--accent-line); color: var(--accent-ink); }
.card-hint { margin: 0; font-size: var(--fs-caption); line-height: 1.4; color: var(--text-muted); }

/* Controles de nota ficam visíveis, mas apagados até o microfone ligar */
.guided-body { display: flex; flex-direction: column; gap: 12px; min-width: 0; transition: opacity .2s ease; }
.guided-body.locked { opacity: .55; }

/* ============ Seções recolhíveis ============ */
.tuner-help { border: 1px solid var(--line); border-radius: 10px; background: var(--surface-0); }
.tuner-help > summary { cursor: pointer; padding: 10px 12px; font-size: var(--fs-label); font-weight: 700; color: var(--text-soft); min-height: 44px; display: flex; align-items: center; box-sizing: border-box; }
.tuner-help[open] > summary { color: var(--text); }
.help-body { padding: 0 12px 12px; display: flex; flex-direction: column; gap: 8px; }
.help-title { margin: 6px 0 0; font-size: var(--fs-caption); letter-spacing: .06em; text-transform: uppercase; color: var(--text-dim, var(--text-muted)); }
.help-body ul { margin: 0; padding-left: 18px; display: grid; gap: 8px; font-size: var(--fs-label); line-height: 1.45; color: var(--text-soft); }
.help-body strong { color: var(--text); }
.help-body .noise-gate-footer { border: 0; background: transparent; padding: 0; }
.settings-hint { margin: 0 0 4px; font-size: var(--fs-caption); line-height: 1.4; color: var(--text-muted); }
.hold-row { display: flex; align-items: center; justify-content: flex-start; gap: 6px; }
.hold-input { display: inline-flex; align-items: center; gap: 6px; color: var(--text-soft); font-size: var(--fs-label); }
.hold-input input { width: 64px; min-height: 40px; text-align: center; border-radius: 6px; border: 1px solid var(--line-2); background: var(--surface-1); color: var(--text); font-weight: 800; font-size: var(--fs-lead); }

/* Comemoração: emojis saltam acima da barra */
.mastery-row { position: relative; }
.tracked-note { margin-top: 10px; }
.celebrate { position: absolute; left: 0; right: 0; bottom: 100%; height: 0; display: flex; justify-content: space-around; pointer-events: none; }
.celebrate span { font-size: var(--fs-title-lg); animation: emoji-jump 1.6s cubic-bezier(0.34, 1.56, 0.64, 1) both; animation-delay: calc(var(--i) * 60ms); }
@keyframes emoji-jump {
  0% { opacity: 0; transform: translateY(20px) scale(.6); }
  25% { opacity: 1; transform: translateY(-34px) scale(1.15) rotate(-8deg); }
  45% { transform: translateY(-6px) scale(1) rotate(6deg); }
  65% { transform: translateY(-20px) rotate(-4deg); }
  85% { opacity: 1; transform: translateY(-2px); }
  100% { opacity: 0; transform: translateY(-10px); }
}
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
@media (prefers-reduced-motion: reduce) {
  .guided-body { transition: none; }
  .celebrate span { animation: emoji-fade 1.6s ease both; animation-delay: 0s; }
  @keyframes emoji-fade { 0%, 100% { opacity: 0; } 20%, 80% { opacity: 1; } }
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







.note-select {
  flex: 1;
  min-width: 0;
  width: 100%;
  text-overflow: ellipsis;
  min-height: 44px;
  background: var(--surface-1);
  border: 1px solid var(--inverse-bg);
  border-radius: 6px;
  padding: 4px 8px;
  font-size: var(--fs-lead);
  font-weight: 800;
  color: var(--text);
  cursor: pointer;
}

.register-tag {
  align-self: flex-start;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--info-tint);
  font-size: var(--fs-caption);
  font-weight: 700;
  color: var(--info);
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
  border-radius: 6px;
  padding: 2px 8px;
  font-size: var(--fs-caption);
  font-weight: 800;
  color: var(--text-soft);
  cursor: pointer;
}

.note-preset-chip.active {
  background: var(--accent-tint);
  border-color: var(--accent-line);
  color: var(--accent-ink);
}

.arpeggio-steps-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  background: var(--accent-tint);
  border: 1px solid var(--accent-line);
  border-radius: 6px;
  padding: 5px 8px;
}


.arp-step-pill {
  font-size: var(--fs-caption);
  font-weight: 800;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--surface-1);
  color: var(--text-soft);
  border: 1px solid var(--line-2);
}

.arp-step-pill.current {
  background: var(--accent);
  color: var(--on-accent);
  border-color: var(--accent);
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
  border-color: var(--info);
  background: var(--info-tint);
}

.pitch-feedback-panel.status-out {
  border-color: color-mix(in srgb, var(--info) 45%, var(--line));
}

.frequency-comparison-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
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
  font-family: var(--font-display);
  font-variant-numeric: tabular-nums;
  font-size: var(--fs-readout);
  font-weight: 700;
  color: var(--text);
  line-height: 1.15;
}

.freq-card-hz {
  font-family: var(--font-display);
  font-variant-numeric: tabular-nums;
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
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: var(--font-display);
  font-size: var(--fs-lead);
  font-weight: 700;
}

.direction-arrow.muted {
  color: var(--text-dim);
}

.cents-pill {
  font-family: var(--font-display);
  font-variant-numeric: tabular-nums;
  font-size: var(--fs-caption);
  font-weight: 800;
}

/* ============ Medidor Linear de Cents ============ */
.cents-gauge-container {
  display: flex;
  flex-direction: column;
  gap: 4px;
}



.cents-gauge-track {
  position: relative;
  height: 16px;
  /* Fora do verde: ciano de orientação que se intensifica para as pontas (mais longe = mais forte) */
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--info) 30%, var(--surface-1)) 0%,
    var(--surface-1) 35%,
    var(--surface-1) 65%,
    color-mix(in srgb, var(--info) 30%, var(--surface-1)) 100%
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
  background: color-mix(in srgb, var(--ok) 32%, var(--surface-1));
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
  font-family: var(--font-display);
  font-variant-numeric: tabular-nums;
  font-size: var(--fs-lead);
  color: var(--ok-ink);
  font-weight: 700;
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
  background: var(--ok);
  transition: width 0.15s ease;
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
  background: var(--text-strong);
}

.threshold-slider {
  width: 100%;
  height: 24px;
  accent-color: var(--text);
  cursor: pointer;
}

/* ============ Telas maiores ============ */
@media (min-width: 640px) {
  .note-preset-chip { min-width: 40px; min-height: 40px; }

  
}
/* ============ Acabamento ============ */
.guided-body.locked { cursor: not-allowed; user-select: none; }
/* Notas rápidas numa única linha, dividindo a largura igualmente */
.presets-bar { flex-direction: column; align-items: stretch; border-top: 0; padding-top: 0; }
.target-note-row + .presets-bar { border-top: 1px dashed var(--line); padding-top: 8px; }
.preset-chips-wrap { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 4px; }
.preset-chips-wrap .note-preset-chip { min-width: 0; padding: 2px 0; }
.ico { flex: none; }
.mic-error-banner { justify-content: flex-start; }
.gate-state-tag { display: inline-flex; align-items: center; gap: 6px; }
.gate-dot { width: 8px; height: 8px; border-radius: 999px; background: var(--text-dim); }
.gate-state-tag.active .gate-dot { background: var(--ok); }
/* Foco visível em todo controle do afinador */
.vocalize-pitch :is(button, select, input, summary):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.mic-quick { height: 28px; min-height: 0; top: 8px; right: 8px; padding: 0 8px; gap: 4px; }
.mic-quick svg { width: 14px; height: 14px; }
.tuner-help > summary { padding-right: 96px; }
.note-preset-chip:hover:not(.active) { border-color: var(--line-strong); color: var(--text); }
/* ============ Painel de som: nota + modo + play ============ */
.target-note-row { display: flex; flex-direction: column; align-items: stretch; gap: 6px; }
.field-label { font-size: var(--fs-caption); font-weight: 700; color: var(--text-muted); }
.field-label + .note-line, .field-label + .sound-line { margin-bottom: 4px; }
.note-line, .sound-line { display: flex; align-items: center; gap: 8px; min-width: 0; }
.note-line .note-select, .sound-line .note-select { flex: 1 1 auto; min-width: 0; min-height: 44px; font-size: var(--fs-lead); }
.note-line .register-tag { flex: none; align-self: center; white-space: nowrap; }
.play-btn {
  flex: none; width: 48px; height: 44px; display: inline-flex; align-items: center; justify-content: center;
  border-radius: 8px; border: 0; background: var(--accent); color: var(--on-accent); cursor: pointer;
  transition: filter .15s ease, transform .1s ease-out;
}
.play-btn:hover { filter: brightness(1.06); }
.play-btn:active { transform: scale(.96); }
.play-btn.playing { box-shadow: 0 2px 16px rgba(250, 204, 21, .28); }

/* ============ Leituras: três cards do mesmo tamanho ============ */
.frequency-comparison-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); grid-template-areas: 'ref dir voice'; align-items: stretch; }
.frequency-comparison-grid > * { min-height: 92px; box-sizing: border-box; }
.direction-indicator-box { border-width: 1px; border-radius: 8px; padding: 8px; gap: 2px; }
.direction-arrow { font-size: var(--fs-label); }
.status-wait-ico { animation: wait-spin 1s linear infinite; }
.tolerance { font-size: var(--fs-caption); color: var(--text-dim); font-variant-numeric: tabular-nums; }
.tolerance.ok { color: var(--ok-ink); font-weight: 700; }
@keyframes wait-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .status-wait-ico { animation: none; } .play-btn:active { transform: none; } }
.notes-head { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
.octave-ctl { display: inline-flex; align-items: center; gap: 2px; }
.oct-btn { width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; border-radius: 8px; border: 1px solid var(--line-2); background: var(--surface-1); color: var(--text-soft); cursor: pointer; }
.oct-btn:hover:not(:disabled) { border-color: var(--line-strong); color: var(--text); }
.oct-btn:disabled { opacity: .35; cursor: not-allowed; }
.oct-label { position: relative; padding: 0 8px; font-size: var(--fs-caption); color: var(--text-muted); cursor: help; white-space: nowrap; }
.oct-label strong { font-family: var(--font-display); font-size: var(--fs-lead); color: var(--text); font-variant-numeric: tabular-nums; }
.oct-zone { margin-top: 2px; font-size: var(--fs-caption); color: var(--info); font-weight: 700; }
.oct-tip {
  display: none; position: absolute; left: 0; top: calc(100% + 8px); z-index: 20; width: 240px; max-width: 70vw; white-space: normal;
  padding: 10px 12px; border-radius: 10px; background: var(--surface-1); border: 1px solid var(--line-2);
  color: var(--text); font-size: var(--fs-label); line-height: 1.4;
}
.oct-label:hover .oct-tip, .oct-label:focus .oct-tip { display: block; }
.mastery-line { display: flex; align-items: center; gap: 12px; }
.mastery-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.hold-field { display: flex; flex-direction: column; gap: 6px; }
.arp-step-pill.hit { background: var(--ok-tint); border-color: var(--ok); color: var(--ok-ink); }
.arp-step-pill.next:not(.current) { border-color: var(--text-soft); color: var(--text); }
.custom-ctl { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.custom-hint { flex: 1 1 100%; font-size: var(--fs-caption); color: var(--text-muted); }
.mini-btn { min-height: 32px; padding: 0 10px; border-radius: 8px; border: 1px solid var(--line-2); background: var(--surface-1); color: var(--text-soft); font-size: var(--fs-caption); font-weight: 700; cursor: pointer; }
.mini-btn:hover:not(:disabled) { border-color: var(--line-strong); color: var(--text); }
.mini-btn:disabled { opacity: .4; cursor: not-allowed; }
.note-preset-chip:disabled { opacity: .4; cursor: not-allowed; }
/* Sequência do arpejo numa linha só (até 8 notas dividem a largura) */
.arpeggio-steps-bar { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 4px; }
.arpeggio-steps-bar .arp-step-pill { min-width: 0; padding: 2px 0; text-align: center; }
/* Sequências maiores (escala completa) voltam a quebrar linha */
.arpeggio-steps-bar.long { display: flex; flex-wrap: wrap; }
.arpeggio-steps-bar.long .arp-step-pill { padding: 2px 7px; }
</style>
