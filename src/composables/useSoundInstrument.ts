import { ref, type Ref } from 'vue'
import * as Tone from 'tone'
import { PIANO_BASE_URL, pianoSampleUrls } from '@/lib/pianoSamples'
import type { NoteName } from '@/lib/notes'

export type InstrumentKind = 'synth' | 'piano'

type Voice = Tone.PolySynth<Tone.Synth> | Tone.Sampler

export interface UseInstrumentReturn {
  kind: Ref<InstrumentKind>
  loading: Ref<boolean>
  held: Ref<Set<NoteName>>
  setKind: (k: InstrumentKind) => Promise<void>
  noteOn: (note: NoteName) => Promise<void>
  noteOff: (note: NoteName) => void
  playNote: (note: NoteName, seconds?: number) => Promise<void>
  releaseAll: () => void
  dispose: () => void
}

/**
 * Instrumento dos modos em tela cheia: sintetizador (mesmo timbre do card) ou piano em samples.
 * Usa o contexto global do Tone sem nunca fechá-lo; `dispose` descarta só os próprios nós.
 */
export function useSoundInstrument(): UseInstrumentReturn {
  const kind = ref<InstrumentKind>('synth')
  const loading = ref(false)
  const held = ref<Set<NoteName>>(new Set())
  let synth: Tone.PolySynth<Tone.Synth> | null = null
  let piano: Tone.Sampler | null = null
  let disposed = false
  /** Voz em que cada nota segurada começou: o release vai sempre para ela (troca de som no meio não prende nota). */
  const voiceOf = new Map<NoteName, Voice>()
  /** Notas pressionadas aguardando o áudio iniciar; soltar antes cancela o ataque. */
  const pending = new Set<NoteName>()

  async function ensureStarted() {
    if (Tone.getContext().state !== 'running') await Tone.start()
  }

  function getSynth() {
    if (disposed) return null
    if (!synth) {
      synth = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'triangle8' },
        envelope: { attack: 0.04, decay: 0.2, sustain: 0.65, release: 0.6 },
      }).toDestination()
      synth.volume.value = -6
    }
    return synth
  }

  function voice(): Voice | null {
    return kind.value === 'piano' && piano ? piano : getSynth()
  }

  async function setKind(k: InstrumentKind) {
    if (disposed) return
    releaseAll()
    if (k === 'synth') { kind.value = 'synth'; return }
    loading.value = true
    try {
      if (!piano) piano = new Tone.Sampler({ urls: pianoSampleUrls(), baseUrl: PIANO_BASE_URL, release: 1 }).toDestination()
      await Tone.loaded()
      if (disposed) { piano?.dispose(); piano = null; return }
      kind.value = 'piano'
    } catch (e) {
      piano?.dispose()
      piano = null
      kind.value = 'synth'
      throw e
    } finally {
      loading.value = false
    }
  }

  async function noteOn(note: NoteName) {
    pending.add(note)
    await ensureStarted()
    if (disposed || !pending.delete(note)) return // solta antes do áudio iniciar
    const v = voice()
    if (!v) return
    v.triggerAttack(note)
    voiceOf.set(note, v)
    held.value = new Set(held.value).add(note)
  }

  function noteOff(note: NoteName) {
    pending.delete(note)
    const v = voiceOf.get(note)
    if (!v) return
    v.triggerRelease(note)
    voiceOf.delete(note)
    const next = new Set(held.value)
    next.delete(note)
    held.value = next
  }

  async function playNote(note: NoteName, seconds = 1.2) {
    if (disposed) return
    await ensureStarted()
    if (disposed) return
    voice()?.triggerAttackRelease(note, seconds)
  }

  function releaseAll() {
    synth?.releaseAll()
    piano?.releaseAll()
    pending.clear()
    voiceOf.clear()
    held.value = new Set()
  }

  function dispose() {
    disposed = true
    releaseAll()
    synth?.dispose()
    piano?.dispose()
    synth = null
    piano = null
  }

  return { kind, loading, held, setKind, noteOn, noteOff, playNote, releaseAll, dispose }
}
