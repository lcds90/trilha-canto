<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import gsap from 'gsap'
import * as Tone from 'tone'
import type { MotionLevel } from '@/lib/loginMotion'
import { isBlackKey, midiToNote, noteToMidi } from '@/lib/notes'
import { useSoundInstrument, type UseInstrumentReturn } from '@/composables/useSoundInstrument'

const props = defineProps<{ level: MotionLevel }>()

// Teclado decorativo: uma oitava de C4 a C5; o loop acende C-E-G-C a 72 BPM
const BEAT = 60 / 72
const LOOP = ['C4', 'E4', 'G4', 'C5'] as const
const keys = Array.from({ length: 13 }, (_, i) => midiToNote(noteToMidi('C4') + i))
const whiteKeys = keys.filter(k => !isBlackKey(k))
const blackKeys = keys
  .map((k, i) => ({ note: k, i }))
  .filter(k => isBlackKey(k.note))
  .map(({ note, i }) => ({ note, left: keys.slice(0, i).filter(n => !isBlackKey(n)).length }))

// Partículas: notas e pontos subindo devagar; ~24 no mobile, ~48 a partir de 1024px
const GLYPHS = ['♪', '♫', '♩', '•', '♬', '•']
const particleCount = window.matchMedia?.('(min-width: 1024px)').matches ? 48 : 24
const particles = Array.from({ length: particleCount }, (_, i) => ({
  id: i,
  glyph: GLYPHS[i % GLYPHS.length],
  left: `${(i * 37 + 11) % 100}%`,
  accent: i % 5 === 0,
}))

const root = ref<HTMLElement | null>(null)
const keyEls = new Map<string, HTMLElement>()
function setKeyEl(note: string, el: unknown) {
  if (el instanceof HTMLElement) keyEls.set(note, el)
}

let loop: gsap.core.Timeline | null = null
let drift: gsap.core.Tween[] = []

const soundOn = ref(false)
let instrument: UseInstrumentReturn | null = null

function build() {
  const el = root.value
  if (!el || loop) return
  const ring = el.querySelector('.stage-pulse')
  loop = gsap.timeline({ repeat: -1 })
  LOOP.forEach((note, i) => {
    const glow = keyEls.get(note)?.querySelector('.key-glow')
    const at = i * BEAT
    loop!.call(() => { if (soundOn.value) void instrument?.playNote(note, BEAT * 0.9) }, [], at)
    if (glow) {
      loop!.fromTo(glow, { opacity: 1 }, { opacity: 0, immediateRender: false, duration: BEAT * 0.95, ease: 'power2.out' }, at)
    }
    if (ring) {
      loop!.fromTo(ring, { scale: 0.7, opacity: 0.55 }, { scale: 1.5, opacity: 0, immediateRender: false, duration: BEAT, ease: 'power1.out' }, at)
    }
  })
  const h = window.innerHeight
  drift = Array.from(el.querySelectorAll<HTMLElement>('.stage-particle')).map((p, i) => {
    const tween = gsap.fromTo(p,
      { y: h * 1.05, x: 0, rotation: -12, opacity: 0 },
      {
        y: -h * 0.15,
        x: gsap.utils.random(-40, 40),
        rotation: gsap.utils.random(-25, 25),
        keyframes: { opacity: [0, 0.7, 0.7, 0] },
        duration: gsap.utils.random(12, 22),
        ease: 'none',
        repeat: -1,
      })
    tween.progress((i * 0.137) % 1)
    return tween
  })
}

function teardown() {
  loop?.kill()
  loop = null
  drift.forEach(t => t.kill())
  drift = []
  keyEls.forEach(k => gsap.set(k.querySelector('.key-glow'), { clearProps: 'opacity' }))
}

watch(() => props.level, async (level) => {
  if (level === 'full') {
    await nextTick()
    build()
    loop?.resume()
    drift.forEach(t => t.resume())
  } else if (level === 'paused') {
    loop?.pause()
    drift.forEach(t => t.pause())
  } else {
    teardown()
    stopSound()
  }
})

onMounted(() => {
  if (props.level === 'full') build()
})

const animated = computed(() => props.level !== 'minimal')

function stopSound() {
  soundOn.value = false
  instrument?.releaseAll()
  instrument?.dispose()
  instrument = null
}

let unmounted = false

async function toggleSound() {
  if (soundOn.value) {
    stopSound()
    return
  }
  // Tone.js só nasce aqui, depois do toque do usuário; o contexto é retomado dentro do gesto (iOS)
  try {
    await Tone.start()
  } catch {
    return
  }
  if (unmounted) return
  instrument = useSoundInstrument()
  soundOn.value = true
}

onUnmounted(() => {
  unmounted = true
  teardown()
  stopSound()
})
</script>

<template>
  <div ref="root" class="stage">
    <div v-if="animated" class="stage-sky" aria-hidden="true">
      <span
        v-for="p in particles"
        :key="p.id"
        class="stage-particle"
        :class="{ 'is-accent': p.accent }"
        :style="{ left: p.left }"
      >{{ p.glyph }}</span>
    </div>

    <div class="stage-band">
      <div class="stage-keys-wrap" aria-hidden="true">
        <span class="stage-pulse" />
        <div class="stage-keys">
          <span v-for="k in whiteKeys" :key="k" :ref="el => setKeyEl(k, el)" class="key key-white">
            <span class="key-glow" />
          </span>
          <span
            v-for="k in blackKeys"
            :key="k.note"
            :ref="el => setKeyEl(k.note, el)"
            class="key key-black"
            :style="{ left: `calc(${k.left} * (100% / ${whiteKeys.length}) - 7px)` }"
          >
            <span class="key-glow" />
          </span>
        </div>
      </div>

      <button
        v-if="animated"
        type="button"
        class="stage-sound"
        :aria-pressed="soundOn"
        :aria-label="soundOn ? 'Desativar som' : 'Ativar som'"
        @click="toggleSound"
      >
        <span aria-hidden="true">{{ soundOn ? '🔊' : '🔈' }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.stage-sky {
  position: fixed;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  z-index: -1;
}

.stage-particle {
  position: absolute;
  top: 0;
  font-size: 18px;
  color: var(--text-muted);
  opacity: 0;
  will-change: transform, opacity;
}

.stage-particle.is-accent { color: var(--accent); }

.stage-band {
  display: flex;
  align-items: center;
  gap: 14px;
}

.stage-keys-wrap {
  position: relative;
  width: 168px;
  height: 52px;
}

.stage-pulse {
  position: absolute;
  inset: -6px;
  border: 1.5px solid var(--accent);
  border-radius: 14px;
  opacity: 0;
  pointer-events: none;
}

.stage-keys {
  position: relative;
  height: 100%;
  display: flex;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid var(--line-2);
}

.key { position: relative; display: block; }

.key-white {
  flex: 1;
  background: #F4F5FA;
  border-right: 1px solid var(--line-2);
}

.key-white:last-of-type { border-right: 0; }

.key-black {
  position: absolute;
  top: 0;
  width: 14px;
  height: 60%;
  background: #14172B;
  border-radius: 0 0 3px 3px;
  z-index: 1;
}

.key-glow {
  position: absolute;
  inset: 0;
  background: var(--accent);
  opacity: 0;
}

.stage-sound {
  flex: none;
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  border: 1px solid var(--line-2);
  border-radius: 999px;
  background: var(--surface-1);
  font-size: 18px;
}

.stage-sound[aria-pressed='true'] { border-color: var(--accent); }
.stage-sound:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

@media (min-width: 1024px) {
  .stage-keys-wrap { width: 196px; height: 60px; }
  .stage-particle { font-size: 22px; }
}
</style>
