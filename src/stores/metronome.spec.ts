// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const speak = vi.fn()
vi.mock('@/composables/useVoiceCoach', () => ({ useVoiceCoach: () => ({ speak }) }))

class FakeAudioContext {
  currentTime = 0
  state = 'running'
  destination = {}
  resume() { return Promise.resolve() }
  close() { return Promise.resolve() }
  private node() {
    const param = { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} }
    return { connect() {}, start() {}, stop() {}, frequency: param, gain: param, Q: param, type: '' }
  }
  createOscillator() { return this.node() }
  createGain() { return this.node() }
  createBiquadFilter() { return this.node() }
  createBuffer() { return { getChannelData: () => new Float32Array(10) } }
  createBufferSource() { return { ...this.node(), buffer: null } }
}

const CAD = { bpm: 90, beatsPerMeasure: 3, seconds: 2, repetitions: 2 }

async function store() {
  const { useMetronomeStore } = await import('./metronome')
  return useMetronomeStore()
}

describe('metronome — Cadência', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('AudioContext', FakeAudioContext)
    localStorage.clear()
    setActivePinia(createPinia())
  })
  afterEach(() => vi.useRealTimers())

  it('aplica e restaura o estado anterior', async () => {
    const m = await store()
    m.setBpm(100)
    m.applyCadence(CAD)
    expect(m.bpm).toBe(90)
    expect(m.beatsPerMeasure).toBe(3)
    expect(m.cadenceActive).toBe(true)
    m.setBpm(120)
    m.releaseCadence()
    expect(m.bpm).toBe(100)
    expect(m.isPlaying).toBe(false)
    expect(m.cadenceActive).toBe(false)
  })

  it('conta repetições e só finaliza na última', async () => {
    const m = await store()
    const done = vi.fn()
    m.onTimerFinish(done)
    m.applyCadence(CAD)
    m.startTimer()
    vi.advanceTimersByTime(2000)
    expect(done).not.toHaveBeenCalled()
    expect(m.currentRepetition).toBe(2)
    vi.advanceTimersByTime(450 + 2000)
    expect(done).toHaveBeenCalledTimes(1)
  })

  it('release durante a pausa entre repetições cancela tudo', async () => {
    const m = await store()
    const done = vi.fn()
    m.onTimerFinish(done)
    m.applyCadence(CAD)
    m.startTimer()
    vi.advanceTimersByTime(2000)
    m.releaseCadence()
    vi.advanceTimersByTime(5000)
    expect(done).not.toHaveBeenCalled()
    expect(m.isTimerRunning).toBe(false)
  })

  it('pausar e retomar preserva a repetição', async () => {
    const m = await store()
    m.applyCadence(CAD)
    m.startTimer()
    vi.advanceTimersByTime(2000 + 450 + 500)
    expect(m.currentRepetition).toBe(2)
    m.pauseTimer()
    m.startTimer()
    expect(m.currentRepetition).toBe(2)
  })

  it('só visual não mexe no volume nem persiste ajustes da cadência', async () => {
    const m = await store()
    m.setVolume(80)
    m.setBpm(105)
    await Promise.resolve()
    m.applyCadence({ ...CAD, visualOnly: true })
    expect(m.visualOnly).toBe(true)
    m.setBpm(150)
    await Promise.resolve()
    expect(localStorage.getItem('trilha-canto-metronome-bpm')).toBe('105')
    m.releaseCadence()
    expect(m.volume).toBe(80)
    expect(m.visualOnly).toBe(false)
  })

  it('currentAsCadence reflete o estado atual', async () => {
    const m = await store()
    m.applyCadence(CAD)
    m.setBpm(110)
    expect(m.currentAsCadence()).toEqual({ bpm: 110, beatsPerMeasure: 3, seconds: 2, repetitions: 2 })
  })

  it('releaseCadence sem Cadência ativa não para o metrônomo/timer livre do usuário', async () => {
    const m = await store()
    m.start()
    m.startTimer()
    vi.advanceTimersByTime(3000)
    const remaining = m.timerRemaining
    m.releaseCadence()
    expect(m.isPlaying).toBe(true)
    expect(m.isTimerRunning).toBe(true)
    expect(m.timerRemaining).toBe(remaining)
  })

  it('pausar durante a pausa entre repetições cancela a próxima', async () => {
    const m = await store()
    m.applyCadence(CAD)
    m.startTimer()
    vi.advanceTimersByTime(2000)
    m.toggleTimer() // no intervalo de 450 ms
    vi.advanceTimersByTime(1000)
    expect(m.isTimerRunning).toBe(false)
    expect(m.currentRepetition).toBe(2)
  })

  it('stop durante a pausa entre repetições cancela a próxima', async () => {
    const m = await store()
    m.applyCadence(CAD)
    m.startTimer()
    vi.advanceTimersByTime(2000)
    m.stop()
    vi.advanceTimersByTime(1000)
    expect(m.isTimerRunning).toBe(false)
  })

  it('anuncia o número da repetição em vez de "Iniciando"', async () => {
    const m = await store()
    m.applyCadence(CAD)
    speak.mockClear()
    m.startTimer()
    expect(speak).toHaveBeenLastCalledWith('Iniciando')
    vi.advanceTimersByTime(2000 + 450)
    expect(speak).toHaveBeenLastCalledWith('Repetição 2 de 2')
    expect(speak).toHaveBeenCalledTimes(2)
  })
})
