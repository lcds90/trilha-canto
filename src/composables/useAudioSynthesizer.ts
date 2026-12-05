import { ref, computed, onUnmounted, type Ref, type ComputedRef } from 'vue'
import * as Tone from 'tone'
import type { BaritoneNoteInfo, BaritoneNoteName } from '@/types'

/**
 * Tessitura de Barítono focada entre G2 (98.00 Hz) e E4 (329.63 Hz).
 * Cada nota inclui o código MIDI, a frequência exata (A4 = 440 Hz) e a região vocal.
 */
export const BARITONE_NOTES: readonly BaritoneNoteInfo[] = [
  { note: 'G2', midi: 43, frequency: 98.0, label: 'G2 (Sol 2)', registerZone: 'Grave (Peito)' },
  { note: 'G#2', midi: 44, frequency: 103.83, label: 'G#2 (Sol# 2)', registerZone: 'Grave (Peito)' },
  { note: 'A2', midi: 45, frequency: 110.0, label: 'A2 (Lá 2)', registerZone: 'Grave (Peito)' },
  { note: 'A#2', midi: 46, frequency: 116.54, label: 'A#2 (Lá# 2)', registerZone: 'Grave (Peito)' },
  { note: 'B2', midi: 47, frequency: 123.47, label: 'B2 (Si 2)', registerZone: 'Grave (Peito)' },
  { note: 'C3', midi: 48, frequency: 130.81, label: 'C3 (Dó 3)', registerZone: 'Médio (Misto/Conforto)' },
  { note: 'C#3', midi: 49, frequency: 138.59, label: 'C#3 (Dó# 3)', registerZone: 'Médio (Misto/Conforto)' },
  { note: 'D3', midi: 50, frequency: 146.83, label: 'D3 (Ré 3)', registerZone: 'Médio (Misto/Conforto)' },
  { note: 'D#3', midi: 51, frequency: 155.56, label: 'D#3 (Ré# 3)', registerZone: 'Médio (Misto/Conforto)' },
  { note: 'E3', midi: 52, frequency: 164.81, label: 'E3 (Mi 3)', registerZone: 'Médio (Misto/Conforto)' },
  { note: 'F3', midi: 53, frequency: 174.61, label: 'F3 (Fá 3)', registerZone: 'Médio (Misto/Conforto)' },
  { note: 'F#3', midi: 54, frequency: 185.0, label: 'F#3 (Fá# 3)', registerZone: 'Médio (Misto/Conforto)' },
  { note: 'G3', midi: 55, frequency: 196.0, label: 'G3 (Sol 3)', registerZone: 'Médio (Misto/Conforto)' },
  { note: 'G#3', midi: 56, frequency: 207.65, label: 'G#3 (Sol# 3)', registerZone: 'Médio (Misto/Conforto)' },
  { note: 'A3', midi: 57, frequency: 220.0, label: 'A3 (Lá 3)', registerZone: 'Médio (Misto/Conforto)' },
  { note: 'A#3', midi: 58, frequency: 233.08, label: 'A#3 (Lá# 3)', registerZone: 'Agudo / Passaggio (Barítono)' },
  { note: 'B3', midi: 59, frequency: 246.94, label: 'B3 (Si 3)', registerZone: 'Agudo / Passaggio (Barítono)' },
  { note: 'C4', midi: 60, frequency: 261.63, label: 'C4 (Dó 4 - Central)', registerZone: 'Agudo / Passaggio (Barítono)' },
  { note: 'C#4', midi: 61, frequency: 277.18, label: 'C#4 (Dó# 4)', registerZone: 'Agudo / Passaggio (Barítono)' },
  { note: 'D4', midi: 62, frequency: 293.66, label: 'D4 (Ré 4)', registerZone: 'Agudo / Passaggio (Barítono)' },
  { note: 'D#4', midi: 63, frequency: 311.13, label: 'D#4 (Ré# 4)', registerZone: 'Agudo / Passaggio (Barítono)' },
  { note: 'E4', midi: 64, frequency: 329.63, label: 'E4 (Mi 4)', registerZone: 'Agudo / Passaggio (Barítono)' },
] as const

export interface UseAudioSynthesizerReturn {
  notes: readonly BaritoneNoteInfo[]
  targetNote: Ref<BaritoneNoteName>
  targetNoteInfo: ComputedRef<BaritoneNoteInfo>
  targetFrequency: ComputedRef<number>
  isSynthPlaying: Ref<boolean>
  isArpeggioPlaying: Ref<boolean>
  isDroneActive: Ref<boolean>
  activeArpeggioStepIndex: Ref<number | null>
  arpeggioSequence: ComputedRef<BaritoneNoteName[]>
  synthVolumeDb: Ref<number>
  setTargetNote: (note: BaritoneNoteName) => void
  stepTargetNote: (semitones: number) => void
  playReferenceNote: (note?: BaritoneNoteName, duration?: Tone.Unit.Time) => Promise<void>
  playBaritoneArpeggio: (rootNote?: BaritoneNoteName, noteDurationMs?: number, sequence?: BaritoneNoteName[]) => Promise<void>
  toggleSustainedDrone: (note?: BaritoneNoteName) => Promise<void>
  stopAllAudio: () => void
  setVolumeDb: (db: number) => void
}

/**
 * @param initialNote nota inicial
 * @param noteList faixa de notas do naipe (reativa); padrão = tessitura de Barítono
 */
export function useAudioSynthesizer(
  initialNote: BaritoneNoteName = 'C3',
  noteList?: Ref<readonly BaritoneNoteInfo[]> | ComputedRef<readonly BaritoneNoteInfo[]>,
): UseAudioSynthesizerReturn {
  const list = (): readonly BaritoneNoteInfo[] => noteList?.value ?? BARITONE_NOTES
  const targetNote = ref<BaritoneNoteName>(initialNote)
  const isSynthPlaying = ref<boolean>(false)
  const isArpeggioPlaying = ref<boolean>(false)
  const isDroneActive = ref<boolean>(false)
  const activeArpeggioStepIndex = ref<number | null>(null)
  const synthVolumeDb = ref<number>(-6)

  let polySynth: Tone.PolySynth<Tone.Synth> | null = null
  let droneSynth: Tone.Synth | null = null
  const scheduledTimers: number[] = []

  const targetNoteInfo = computed<BaritoneNoteInfo>(() => {
    const found = list().find((n) => n.note === targetNote.value)
    return found ?? (list()[Math.floor(list().length / 3)] ?? list()[5]!) // Fallback C3
  })

  const targetFrequency = computed<number>(() => {
    // Utiliza Tone.Frequency para precisão matemática e garante fallback seguro
    try {
      const toneFreq = Tone.Frequency(targetNote.value).toFrequency()
      return Number(toneFreq.toFixed(2))
    } catch {
      return targetNoteInfo.value.frequency
    }
  })

  /**
   * Calcula um arpejo maior (1 - 3 - 5 - 3 - 1) respeitando o limite superior de E4 do Barítono.
   * Caso a tônica escolhida esteja acima de A3, ajusta para a tríade mais próxima dentro de G2–E4.
   */
  const arpeggioSequence = computed<BaritoneNoteName[]>(() => {
    const currentIndex = list().findIndex((n) => n.note === targetNote.value)
    const baseIndex = currentIndex >= 0 ? currentIndex : 5
    // Garante que o 5º grau (+7 semitons) não ultrapasse o topo da lista (E4, índice 21)
    const safeRootIndex = Math.min(baseIndex, list().length - 8)
    const root = list()[safeRootIndex]!.note
    const third = list()[safeRootIndex + 4]!.note
    const fifth = list()[safeRootIndex + 7]!.note
    return [root, third, fifth, third, root]
  })

  async function ensureAudioInitialized(): Promise<Tone.PolySynth<Tone.Synth>> {
    if (Tone.getContext().state !== 'running') {
      await Tone.start()
    }
    if (!polySynth) {
      polySynth = new Tone.PolySynth(Tone.Synth, {
        oscillator: {
          type: 'triangle8',
        },
        envelope: {
          attack: 0.04,
          decay: 0.2,
          sustain: 0.65,
          release: 0.6,
        },
      }).toDestination()
      polySynth.volume.value = synthVolumeDb.value
    }
    return polySynth
  }

  function clearScheduledTimers(): void {
    while (scheduledTimers.length > 0) {
      const id = scheduledTimers.pop()
      if (id !== undefined) {
        window.clearTimeout(id)
      }
    }
  }

  function setTargetNote(note: BaritoneNoteName): void {
    targetNote.value = note
    if (isDroneActive.value && droneSynth) {
      droneSynth.setNote(note)
    }
  }

  function stepTargetNote(semitones: number): void {
    const idx = list().findIndex((n) => n.note === targetNote.value)
    if (idx === -1) return
    const nextIdx = Math.max(0, Math.min(list().length - 1, idx + semitones))
    const nextNote = list()[nextIdx]
    if (nextNote) {
      setTargetNote(nextNote.note)
    }
  }

  async function playReferenceNote(
    note: BaritoneNoteName = targetNote.value,
    duration: Tone.Unit.Time = '1.2n'
  ): Promise<void> {
    stopAllAudio()
    targetNote.value = note
    const synth = await ensureAudioInitialized()

    isSynthPlaying.value = true
    synth.triggerAttackRelease(note, duration)

    const durationSeconds = Tone.Time(duration).toSeconds()
    const timerId = window.setTimeout(() => {
      isSynthPlaying.value = false
    }, Math.max(400, durationSeconds * 1000))
    scheduledTimers.push(timerId)
  }

  async function playBaritoneArpeggio(
    rootNote?: BaritoneNoteName,
    noteDurationMs: number = 700,
    /** Sequência pronta (padrões e personalizado); sem ela usa o 1-3-5-3-1 maior. */
    sequenceOverride?: BaritoneNoteName[]
  ): Promise<void> {
    if (isArpeggioPlaying.value) {
      stopAllAudio()
      return
    }

    stopAllAudio()
    if (rootNote) {
      targetNote.value = rootNote
    }

    const initialRoot = targetNote.value
    const sequence = sequenceOverride?.length ? [...sequenceOverride] : [...arpeggioSequence.value]
    const synth = await ensureAudioInitialized()

    isArpeggioPlaying.value = true
    isSynthPlaying.value = true

    sequence.forEach((stepNote, idx) => {
      const timerId = window.setTimeout(() => {
        if (!isArpeggioPlaying.value) return
        activeArpeggioStepIndex.value = idx
        targetNote.value = stepNote
        synth.triggerAttackRelease(stepNote, (noteDurationMs * 0.85) / 1000)
      }, idx * noteDurationMs)
      scheduledTimers.push(timerId)
    })

    const finishTimerId = window.setTimeout(() => {
      isArpeggioPlaying.value = false
      isSynthPlaying.value = false
      activeArpeggioStepIndex.value = null
      targetNote.value = initialRoot
    }, sequence.length * noteDurationMs + 150)
    scheduledTimers.push(finishTimerId)
  }

  async function toggleSustainedDrone(note: BaritoneNoteName = targetNote.value): Promise<void> {
    if (isDroneActive.value) {
      stopAllAudio()
      return
    }

    stopAllAudio()
    targetNote.value = note
    await ensureAudioInitialized()

    if (!droneSynth) {
      droneSynth = new Tone.Synth({
        oscillator: { type: 'sine' },
        envelope: { attack: 0.15, decay: 0.1, sustain: 0.9, release: 0.4 },
      }).toDestination()
    }
    droneSynth.volume.value = synthVolumeDb.value - 2
    droneSynth.triggerAttack(note)
    isDroneActive.value = true
    isSynthPlaying.value = true
  }

  function stopAllAudio(): void {
    clearScheduledTimers()
    if (polySynth) {
      polySynth.releaseAll()
    }
    if (droneSynth && isDroneActive.value) {
      droneSynth.triggerRelease()
    }
    isDroneActive.value = false
    isArpeggioPlaying.value = false
    isSynthPlaying.value = false
    activeArpeggioStepIndex.value = null
  }

  function setVolumeDb(db: number): void {
    synthVolumeDb.value = db
    if (polySynth) {
      polySynth.volume.value = db
    }
    if (droneSynth) {
      droneSynth.volume.value = db - 2
    }
  }

  onUnmounted(() => {
    stopAllAudio()
    if (polySynth) {
      polySynth.dispose()
      polySynth = null
    }
    if (droneSynth) {
      droneSynth.dispose()
      droneSynth = null
    }
  })

  return {
    notes: list(),
    targetNote,
    targetNoteInfo,
    targetFrequency,
    isSynthPlaying,
    isArpeggioPlaying,
    isDroneActive,
    activeArpeggioStepIndex,
    arpeggioSequence,
    synthVolumeDb,
    setTargetNote,
    stepTargetNote,
    playReferenceNote,
    playBaritoneArpeggio,
    toggleSustainedDrone,
    stopAllAudio,
    setVolumeDb,
  }
}
