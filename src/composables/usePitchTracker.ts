import { ref, computed, onUnmounted, watch, type Ref, type ComputedRef } from 'vue'
import { YIN, type YinConfig } from 'pitchfinder'
import type { PitchAccuracyStatus, PitchDirectionHint } from '@/types'

export type PitchDetectorFn = (float32AudioBuffer: Float32Array) => number | null

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const

const IN_TUNE_TOLERANCE_CENTS = 15
const NEAR_TOLERANCE_CENTS = 35
const MIN_VOCAL_HZ = 65 // ~C2
const MAX_VOCAL_HZ = 660 // ~E5

export interface UsePitchTrackerOptions {
  targetFrequency: Ref<number> | ComputedRef<number>
  initialVolumeThreshold?: number
  fftSize?: number
  /** Segundos sustentando afinado para a barra chegar a 100% (padrão 3). */
  holdSeconds?: Ref<number> | ComputedRef<number>
  /** Microfone escolhido (`null` = padrão do sistema). Trocar durante a escuta reinicia a captura. */
  deviceId?: Ref<string | null>
}

export interface UsePitchTrackerReturn {
  isListening: Ref<boolean>
  permissionError: Ref<string | null>
  detectedFrequency: Ref<number | null>
  detectedNoteName: Ref<string | null>
  centsOff: Ref<number | null>
  clampedCents: ComputedRef<number>
  rmsVolume: Ref<number>
  volumeThreshold: Ref<number>
  isAboveNoiseGate: Ref<boolean>
  accuracyStatus: ComputedRef<PitchAccuracyStatus>
  directionHint: ComputedRef<PitchDirectionHint>
  feedbackMessage: ComputedRef<string>
  feedbackColor: ComputedRef<string>
  inTuneStreakPercent: Ref<number>
  startListening: () => Promise<void>
  stopListening: () => void
  toggleListening: () => Promise<void>
  setVolumeThreshold: (threshold: number) => void
  resetStreak: () => void
}

/**
 * Converte uma frequência em Hz para a nota musical mais próxima (ex: 'C3', 'A3').
 */
export function frequencyToClosestNoteName(freqHz: number): string {
  const midiFloat = 69 + 12 * Math.log2(freqHz / 440)
  const midiRounded = Math.round(midiFloat)
  const noteIndex = ((midiRounded % 12) + 12) % 12
  const octave = Math.floor(midiRounded / 12) - 1
  const name = NOTE_NAMES[noteIndex] ?? 'C'
  return `${name}${octave}`
}

/**
 * Calcula a diferença em cents entre a frequência cantada e a frequência da nota alvo.
 * 1 semitom = 100 cents; 1 oitava = 1200 cents.
 */
export function calculateCentsDifference(sungHz: number, targetHz: number): number {
  if (sungHz <= 0 || targetHz <= 0) return 0
  return Math.round(1200 * Math.log2(sungHz / targetHz))
}

export function usePitchTracker(options: UsePitchTrackerOptions): UsePitchTrackerReturn {
  const isListening = ref<boolean>(false)
  const permissionError = ref<string | null>(null)
  const detectedFrequency = ref<number | null>(null)
  const detectedNoteName = ref<string | null>(null)
  const centsOff = ref<number | null>(null)
  const rmsVolume = ref<number>(0)
  const volumeThreshold = ref<number>(options.initialVolumeThreshold ?? 0.015)
  const isAboveNoiseGate = ref<boolean>(false)
  const inTuneStreakPercent = ref<number>(0)

  let audioContext: AudioContext | null = null
  let mediaStream: MediaStream | null = null
  let sourceNode: MediaStreamAudioSourceNode | null = null
  let analyserNode: AnalyserNode | null = null
  let yinDetector: PitchDetectorFn | null = null
  let audioBuffer: Float32Array<ArrayBuffer> | null = null
  let rafId: number | null = null
  /** Horário do último quadro afinado (a barra avança por tempo real, não por quadro). */
  let lastInTuneAt: number | null = null
  let smoothedFrequency: number | null = null
  let silentFramesCount = 0

  const clampedCents = computed<number>(() => {
    if (centsOff.value === null) return 0
    return Math.max(-50, Math.min(50, centsOff.value))
  })

  const accuracyStatus = computed<PitchAccuracyStatus>(() => {
    if (!isListening.value) return 'idle'
    if (!isAboveNoiseGate.value || centsOff.value === null || detectedFrequency.value === null) {
      return 'silent'
    }

    const absCents = Math.abs(centsOff.value)
    if (absCents <= IN_TUNE_TOLERANCE_CENTS) {
      return 'in-tune'
    }
    if (centsOff.value < 0) {
      return absCents <= NEAR_TOLERANCE_CENTS ? 'near-flat' : 'flat'
    }
    return absCents <= NEAR_TOLERANCE_CENTS ? 'near-sharp' : 'sharp'
  })

  const directionHint = computed<PitchDirectionHint>(() => {
    const status = accuracyStatus.value
    if (status === 'in-tune') return 'afinado'
    if (status === 'near-flat' || status === 'flat') return 'subir'
    if (status === 'near-sharp' || status === 'sharp') return 'descer'
    return 'silencio'
  })

  const feedbackMessage = computed<string>(() => {
    const status = accuracyStatus.value
    const cents = centsOff.value
    switch (status) {
      case 'idle':
        return 'Ative o microfone e cante a nota de referência'
      case 'silent':
        return 'Aguardando voz acima do limite de ruído...'
      case 'in-tune':
        return `Afinado! (${cents && cents > 0 ? `+${cents}` : cents} cents • dentro de ±15c)`
      case 'near-flat':
        return `Quase lá! Suba levemente a afinação (${cents} cents)`
      case 'flat':
        return `Abaixo da nota — Suba a afinação ↑ (${cents} cents)`
      case 'near-sharp':
        return `Quase lá! Desça levemente a afinação (+${cents} cents)`
      case 'sharp':
        return `Acima da nota — Desça a afinação ↓ (+${cents} cents)`
    }
  })

  const feedbackColor = computed<string>(() => {
    switch (accuracyStatus.value) {
      case 'in-tune':
        return 'var(--ok)' // Verde = afinado (único significado do verde no design)
      case 'near-flat':
      case 'near-sharp':
        return 'var(--info)' // Quase: ciano de orientação (amarelo é reservado ao "agora")
      case 'flat':
      case 'sharp':
        return 'var(--info)' // Fora: mesma cor de orientação; a distância vem do ponteiro e do texto (rosa é só destrutivo)
      default:
        return 'var(--text-dim)' // Neutro
    }
  })

  function computeRms(buffer: Float32Array): number {
    let sumSquares = 0
    const len = buffer.length
    for (let i = 0; i < len; i++) {
      const sample = buffer[i] ?? 0
      sumSquares += sample * sample
    }
    return Math.sqrt(sumSquares / len)
  }

  function processAudioFrame(): void {
    if (!isListening.value || !analyserNode || !audioBuffer || !yinDetector) {
      return
    }

    analyserNode.getFloatTimeDomainData(audioBuffer)
    const currentRms = computeRms(audioBuffer)
    rmsVolume.value = Number(currentRms.toFixed(4))

    if (currentRms < volumeThreshold.value) {
      isAboveNoiseGate.value = false
      silentFramesCount++
      // Limpa a leitura após ~10 frames silenciosos para evitar congelamento visual
      if (silentFramesCount > 10) {
        detectedFrequency.value = null
        detectedNoteName.value = null
        centsOff.value = null
        smoothedFrequency = null
      }
      rafId = window.requestAnimationFrame(processAudioFrame)
      return
    }

    isAboveNoiseGate.value = true
    silentFramesCount = 0

    const rawPitch: number | null = yinDetector(audioBuffer)

    if (rawPitch !== null && rawPitch >= MIN_VOCAL_HZ && rawPitch <= MAX_VOCAL_HZ) {
      // Suavização exponencial leve para estabilizar o ponteiro sem atrasar a resposta
      if (smoothedFrequency === null || Math.abs(rawPitch - smoothedFrequency) > 25) {
        smoothedFrequency = rawPitch
      } else {
        smoothedFrequency = smoothedFrequency * 0.65 + rawPitch * 0.35
      }

      const roundedHz = Number(smoothedFrequency.toFixed(1))
      detectedFrequency.value = roundedHz
      detectedNoteName.value = frequencyToClosestNoteName(roundedHz)

      const currentTargetHz = options.targetFrequency.value
      const currentCents = calculateCentsDifference(roundedHz, currentTargetHz)
      centsOff.value = currentCents

      if (Math.abs(currentCents) <= IN_TUNE_TOLERANCE_CENTS) {
        const now = performance.now()
        // Pausas longas (silêncio, aba em segundo plano) não contam como tempo sustentado
        const dt = lastInTuneAt === null ? 0 : Math.min(now - lastInTuneAt, 200)
        lastInTuneAt = now
        const hold = Math.max(0.5, options.holdSeconds?.value ?? 3)
        inTuneStreakPercent.value = Math.min(100, Number((inTuneStreakPercent.value + (dt / (hold * 1000)) * 100).toFixed(1)))
      } else {
        lastInTuneAt = null
      }
    }

    rafId = window.requestAnimationFrame(processAudioFrame)
  }

  async function startListening(): Promise<void> {
    if (isListening.value) return
    permissionError.value = null

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      permissionError.value = 'Seu navegador não suporta captura de microfone via Web Audio API.'
      return
    }

    try {
      const baseAudio: MediaTrackConstraints = {
        echoCancellation: false,
        autoGainControl: false,
        noiseSuppression: false,
      }
      const wanted = options.deviceId?.value
      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({
          audio: wanted ? { ...baseAudio, deviceId: { exact: wanted } } : baseAudio,
          video: false,
        })
      } catch (err: unknown) {
        // Mic escolhido foi desconectado: volta ao padrão do sistema (uma tentativa)
        const name = (err as { name?: string })?.name
        if (!wanted || (name !== 'OverconstrainedError' && name !== 'NotFoundError')) throw err
        mediaStream = await navigator.mediaDevices.getUserMedia({ audio: baseAudio, video: false })
      }

      const AudioCtxConstructor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      audioContext = new AudioCtxConstructor()

      if (audioContext.state === 'suspended') {
        await audioContext.resume()
      }

      sourceNode = audioContext.createMediaStreamSource(mediaStream)
      analyserNode = audioContext.createAnalyser()
      analyserNode.fftSize = options.fftSize ?? 2048
      analyserNode.smoothingTimeConstant = 0.2

      sourceNode.connect(analyserNode)

      const yinConfig: Partial<YinConfig> = {
        sampleRate: audioContext.sampleRate,
        threshold: 0.15,
        probabilityThreshold: 0.1,
      }
      yinDetector = YIN(yinConfig)
      audioBuffer = new Float32Array(new ArrayBuffer(analyserNode.fftSize * Float32Array.BYTES_PER_ELEMENT))

      isListening.value = true
      silentFramesCount = 0
      rafId = window.requestAnimationFrame(processAudioFrame)
    } catch (err: unknown) {
      stopListening()
      const errorMessage = err instanceof Error ? err.message : 'Permissão negada'
      permissionError.value = `Não foi possível acessar o microfone (${errorMessage}). Verifique as permissões do navegador.`
    }
  }

  if (options.deviceId) {
    watch(options.deviceId, async () => {
      if (!isListening.value) return
      stopListening()
      await startListening()
    })
  }

  function stopListening(): void {
    isListening.value = false
    isAboveNoiseGate.value = false

    if (rafId !== null) {
      window.cancelAnimationFrame(rafId)
      rafId = null
    }

    if (sourceNode) {
      try {
        sourceNode.disconnect()
      } catch {
        // Ignora erro caso já desconectado
      }
      sourceNode = null
    }

    if (analyserNode) {
      try {
        analyserNode.disconnect()
      } catch {
        // Ignora erro caso já desconectado
      }
      analyserNode = null
    }

    // Garante que todas as tracks de microfone sejam encerradas para evitar vazamento de memória
    if (mediaStream) {
      mediaStream.getTracks().forEach((track: MediaStreamTrack) => {
        track.stop()
      })
      mediaStream = null
    }

    if (audioContext) {
      if (audioContext.state !== 'closed') {
        void audioContext.close().catch(() => {})
      }
      audioContext = null
    }

    yinDetector = null
    audioBuffer = null
    smoothedFrequency = null
    detectedFrequency.value = null
    detectedNoteName.value = null
    centsOff.value = null
    rmsVolume.value = 0
  }

  async function toggleListening(): Promise<void> {
    if (isListening.value) {
      stopListening()
    } else {
      await startListening()
    }
  }

  function setVolumeThreshold(threshold: number): void {
    volumeThreshold.value = Math.max(0.002, Math.min(0.15, threshold))
  }

  function resetStreak(): void {
    inTuneStreakPercent.value = 0
    lastInTuneAt = null
  }

  // Cleanup estrito no ciclo de vida onUnmounted
  onUnmounted(() => {
    stopListening()
  })

  return {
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
    startListening,
    stopListening,
    toggleListening,
    setVolumeThreshold,
    resetStreak,
  }
}
