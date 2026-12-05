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
export function useInstrument(): UseInstrumentReturn {
  const kind = ref<InstrumentKind>('synth')
  const loading = ref(false)
  const held = ref<Set<NoteName>>(new Set())
  let synth: Tone.PolySynth<Tone.Synth> | null = null
  let piano: Tone.Sampler | null = null

  async function ensureStarted() {
    if (Tone.getContext().state !== 'running') await Tone.start()
  }

  function getSynth() {
    if (!synth) {
      synth = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'triangle8' },
        envelope: { attack: 0.04, decay: 0.2, sustain: 0.65, release: 0.6 },
      }).toDestination()
      synth.volume.value = -6
    }
    return synth
  }

  function voice(): Voice {
    return kind.value === 'piano' && piano ? piano : getSynth()
  }

  async function setKind(k: InstrumentKind) {
    releaseAll()
    if (k === 'synth') { kind.value = 'synth'; return }
    loading.value = true
    try {
      if (!piano) piano = new Tone.Sampler({ urls: pianoSampleUrls(), baseUrl: PIANO_BASE_URL, release: 1 }).toDestination()
      await Tone.loaded()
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
    await ensureStarted()
    voice().triggerAttack(note)
    held.value = new Set(held.value).add(note)
  }

  function noteOff(note: NoteName) {
    if (!held.value.has(note)) return
    voice().triggerRelease(note)
    const next = new Set(held.value)
    next.delete(note)
    held.value = next
  }

  async function playNote(note: NoteName, seconds = 1.2) {
    await ensureStarted()
    voice().triggerAttackRelease(note, seconds)
  }

  function releaseAll() {
    synth?.releaseAll()
    piano?.releaseAll()
    held.value = new Set()
  }

  function dispose() {
    releaseAll()
    synth?.dispose()
    piano?.dispose()
    synth = null
    piano = null
  }

  return { kind, loading, held, setKind, noteOn, noteOff, playNote, releaseAll, dispose }
}
