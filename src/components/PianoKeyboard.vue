<script setup lang="ts">
import { computed } from 'vue'
import { isBlackKey, midiToNote } from '@/lib/notes'

/** Piano de C3 a C6, tocável por toque e mouse. Recebe e emite números MIDI. */
const props = defineProps<{ held: number[]; expected: number[]; wrong?: number[] }>()
const emit = defineEmits<{ (e: 'press', midi: number): void; (e: 'release', midi: number): void }>()

const LOW = 48 // C3
const HIGH = 84 // C6
const WHITE_W = 40

const keys = computed(() => {
  let whiteIdx = 0
  const out: { midi: number; name: string; black: boolean; left: number }[] = []
  for (let m = LOW; m <= HIGH; m++) {
    const name = midiToNote(m)
    const black = isBlackKey(name)
    out.push({ midi: m, name, black, left: black ? whiteIdx * WHITE_W - WHITE_W * 0.3 : whiteIdx * WHITE_W })
    if (!black) whiteIdx++
  }
  return out
})
const width = computed(() => keys.value.filter(k => !k.black).length * WHITE_W)
const heldSet = computed(() => new Set(props.held))
const expectedSet = computed(() => new Set(props.expected))
const wrongSet = computed(() => new Set(props.wrong ?? []))

// Uma tecla por ponteiro (dedo ou mouse); soltar fora da tecla também solta a nota
const pressed = new Map<number, number>()
function down(e: PointerEvent, midi: number) {
  ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  pressed.set(e.pointerId, midi)
  emit('press', midi)
}
function up(e: PointerEvent) {
  const midi = pressed.get(e.pointerId)
  if (midi === undefined) return
  pressed.delete(e.pointerId)
  emit('release', midi)
}
</script>

<template>
  <div class="kb-scroll">
    <div class="kb" :style="{ width: `${width}px` }" role="group" aria-label="Piano na tela">
      <button
        v-for="k in keys"
        :key="k.midi"
        type="button"
        class="key"
        :class="{
          black: k.black,
          white: !k.black,
          expected: expectedSet.has(k.midi),
          held: heldSet.has(k.midi),
          wrong: wrongSet.has(k.midi),
        }"
        :style="{ left: `${k.left}px` }"
        :aria-label="k.name"
        :aria-pressed="heldSet.has(k.midi)"
        :data-midi="k.midi"
        @pointerdown.prevent="down($event, k.midi)"
        @pointerup="up"
        @pointercancel="up"
        @lostpointercapture="up"
        @contextmenu.prevent
      >
        <span v-if="!k.black && k.name.startsWith('C')" class="lbl">{{ k.name }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.kb-scroll { overflow-x: auto; overscroll-behavior-x: contain; padding-bottom: 6px; scrollbar-color: var(--line-strong) transparent; }
.kb { position: relative; height: 150px; margin: 0 auto; touch-action: none; user-select: none; -webkit-user-select: none; }
.key { position: absolute; top: 0; border: 0; padding: 0; cursor: pointer; display: flex; align-items: flex-end; justify-content: center; transform-origin: top; }
.key.white {
  width: 40px; height: 100%; background: linear-gradient(#e9e9ef, #f7f7fa 18%); border: 1px solid #15172a; border-radius: 0 0 8px 8px; z-index: 1;
  box-shadow: inset 0 -6px 0 #d6d6de; transition: transform .08s, box-shadow .08s, background .2s;
}
.key.black {
  width: 26px; height: 62%; background: linear-gradient(#2a2c40, #101120); border-radius: 0 0 6px 6px; z-index: 2;
  box-shadow: inset 0 -5px 0 #05060c, 0 2px 4px rgba(0, 0, 0, .45); transition: transform .08s, box-shadow .08s, background .2s;
}
/* Nota esperada = "agora": amarelo */
.key.expected.white { background: linear-gradient(#f4dc6a, #fbeea6 30%); box-shadow: inset 0 -6px 0 var(--accent, #ffe500); }
.key.expected.black { background: linear-gradient(#6d5d0c, #3a3206); box-shadow: inset 0 -5px 0 var(--accent, #ffe500); }
/* Tecla segurada: acende (verde) e afunda */
.key.held.white { transform: scaleY(.985); background: linear-gradient(#8ee6ad, #bdf2cf 30%); box-shadow: inset 0 -2px 0 var(--ok, #22c55e); }
.key.held.black { transform: scaleY(.98); background: linear-gradient(#1f7a44, #0f3d22); box-shadow: inset 0 -2px 0 var(--ok, #22c55e); }
/* Erro pisca em vermelho */
.key.wrong { animation: miss .4s ease-out; }
.key.wrong.white { background: linear-gradient(#f3a3a3, #f8c9c9 30%); }
.key.wrong.black { background: linear-gradient(#8a1f1f, #4a0f0f); }
.key:focus-visible { outline: 2px solid var(--accent, #ffe500); outline-offset: -4px; }
.lbl { font-family: var(--font-display); font-weight: 700; font-size: 11px; color: #4a4c63; padding-bottom: 10px; pointer-events: none; }
@keyframes miss { 0%, 100% { filter: none; } 50% { filter: brightness(1.15) saturate(1.4); } }
@media (min-width: 720px) { .kb { height: 190px; } }
@media (prefers-reduced-motion: reduce) {
  .key.held.white, .key.held.black { transform: none; }
  .key.wrong { animation: none; }
}
</style>
