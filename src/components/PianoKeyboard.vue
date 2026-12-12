<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { isBlackKey, midiToNote } from '@/lib/notes'

/** Piano tocável por toque e mouse. Recebe e emite números MIDI; a faixa vem de `low`/`high` (padrão C3–C6). */
const props = withDefaults(
  defineProps<{ held: number[]; expected: number[]; wrong?: number[]; low?: number; high?: number }>(),
  { low: 48, high: 84 },
)
const emit = defineEmits<{ (e: 'press', midi: number): void; (e: 'release', midi: number): void }>()

/** Posição em "teclas brancas": pretas ficam na divisa à esquerda da branca seguinte. */
const keys = computed(() => {
  let whiteIdx = 0
  const out: { midi: number; name: string; black: boolean; pos: number }[] = []
  for (let m = props.low; m <= props.high; m++) {
    const name = midiToNote(m)
    const black = isBlackKey(name)
    out.push({ midi: m, name, black, pos: black ? whiteIdx - 0.3 : whiteIdx })
    if (!black) whiteIdx++
  }
  return out
})
const whiteCount = computed(() => keys.value.filter(k => !k.black).length)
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

// Teclado: Enter ou Espaço tocam a tecla focada (segurar sustenta a nota); perder o foco solta.
const kbHeld = new Set<number>()
function kdown(e: KeyboardEvent, midi: number) {
  if (e.key !== 'Enter' && e.key !== ' ') return
  e.preventDefault()
  if (e.repeat || kbHeld.has(midi)) return
  kbHeld.add(midi)
  emit('press', midi)
}
function kup(e: KeyboardEvent | FocusEvent, midi: number) {
  if ('key' in e && e.key !== 'Enter' && e.key !== ' ') return
  if (!kbHeld.delete(midi)) return
  emit('release', midi)
}

// ============ ROLAGEM ============
// As teclas usam touch-action: none (tocar não pode rolar a página), então a rolagem é por botões e pela nota esperada.
const scroller = ref<HTMLElement | null>(null)
const canLeft = ref(false)
const canRight = ref(false)
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function updateEdges() {
  const el = scroller.value
  if (!el) return
  canLeft.value = el.scrollLeft > 1
  canRight.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
}
function whiteWidth(): number {
  const el = scroller.value
  return el ? el.scrollWidth / whiteCount.value : 0
}
function scrollToX(x: number) {
  scroller.value?.scrollTo({ left: Math.max(0, x), behavior: reduceMotion() ? 'auto' : 'smooth' })
}
/** Uma oitava (7 teclas brancas) por clique. */
function page(dir: 1 | -1) {
  const el = scroller.value
  if (el) scrollToX(el.scrollLeft + dir * 7 * whiteWidth())
}
/** Traz a nota esperada para o centro quando ela está fora da área visível. */
function followExpected() {
  const el = scroller.value
  const first = props.expected.map(m => keys.value.find(k => k.midi === m)).find(Boolean)
  if (!el || !first) return
  const w = whiteWidth()
  const x = first.pos * w
  if (x < el.scrollLeft + w || x + w > el.scrollLeft + el.clientWidth - w) scrollToX(x - el.clientWidth / 2 + w / 2)
}

let ro: ResizeObserver | null = null
onMounted(() => {
  const el = scroller.value
  if (!el) return
  ro = new ResizeObserver(updateEdges)
  ro.observe(el)
  const first = props.expected[0]
  const k = keys.value.find(x => x.midi === first)
  if (k) el.scrollLeft = Math.max(0, k.pos * whiteWidth() - el.clientWidth / 2 + whiteWidth() / 2)
  updateEdges()
})
onUnmounted(() => { ro?.disconnect(); for (const m of kbHeld) emit('release', m); kbHeld.clear() })
watch(() => props.expected, () => nextTick(followExpected))
watch(() => [props.low, props.high], () => nextTick(updateEdges))
</script>

<template>
  <div class="kb-wrap">
    <div ref="scroller" class="kb-scroll" @scroll.passive="updateEdges">
      <div class="kb" :style="{ '--n': whiteCount }" role="group" aria-label="Piano na tela">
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
          :style="{ '--i': k.pos }"
          :aria-label="k.name"
          :aria-pressed="heldSet.has(k.midi)"
          :data-midi="k.midi"
          @pointerdown.prevent="down($event, k.midi)"
          @keydown="kdown($event, k.midi)"
          @keyup="kup($event, k.midi)"
          @blur="kup($event, k.midi)"
          @pointerup="up"
          @pointercancel="up"
          @lostpointercapture="up"
          @contextmenu.prevent
        >
          <span v-if="!k.black && (k.name.startsWith('C') || expectedSet.has(k.midi))" class="lbl">{{ k.name }}</span>
        </button>
      </div>
    </div>
    <button v-if="canLeft" type="button" class="nav left" aria-label="Teclas mais graves" @click="page(-1)">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
    </button>
    <button v-if="canRight" type="button" class="nav right" aria-label="Teclas mais agudas" @click="page(1)">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
    </button>
  </div>
</template>

<style scoped>
.kb-wrap { position: relative; min-width: 0; }
/* contain: inline-size — a largura do teclado nunca empurra o layout; ele cabe no espaço e rola por dentro */
.kb-scroll { container-type: inline-size; overflow-x: auto; overscroll-behavior-x: contain; padding-bottom: 6px; scrollbar-width: none; }
.kb-scroll::-webkit-scrollbar { display: none; }
/* Tecla branca preenche o espaço (36–56px); passou disso, o teclado rola */
.kb {
  --ww: clamp(36px, calc(100cqi / var(--n)), 56px);
  position: relative; width: calc(var(--ww) * var(--n)); height: clamp(130px, 30cqi, 200px); margin: 0 auto;
  touch-action: none; user-select: none; -webkit-user-select: none;
}
.nav {
  position: absolute; top: 0; bottom: 6px; z-index: 3; width: 44px; display: flex; align-items: center; border: 0; padding: 0; cursor: pointer; color: #fff;
}
.nav.left { left: 0; justify-content: flex-start; padding-left: 4px; background: linear-gradient(90deg, rgba(8, 10, 22, .85), transparent); }
.nav.right { right: 0; justify-content: flex-end; padding-right: 4px; background: linear-gradient(270deg, rgba(8, 10, 22, .85), transparent); }
.nav:focus-visible { outline: 2px solid var(--accent, #ffe500); outline-offset: -4px; }
.key { position: absolute; top: 0; left: calc(var(--ww) * var(--i)); border: 0; padding: 0; cursor: pointer; display: flex; align-items: flex-end; justify-content: center; transform-origin: top; }
.key.white {
  width: var(--ww); height: 100%; background: linear-gradient(#e9e9ef, #f7f7fa 18%); border: 1px solid #15172a; border-radius: 0 0 8px 8px; z-index: 1;
  box-shadow: inset 0 -6px 0 #d6d6de; transition: transform .08s, box-shadow .08s, background .2s;
}
.key.black {
  width: calc(var(--ww) * .65); height: 62%; background: linear-gradient(#2a2c40, #101120); border-radius: 0 0 6px 6px; z-index: 2;
  box-shadow: inset 0 -5px 0 #05060c, 0 2px 4px rgba(0, 0, 0, .45); transition: transform .08s, box-shadow .08s, background .2s;
}
/* Nota esperada = "agora": amarelo */
.key.expected .lbl { color: #3a3206; }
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
.lbl { font-family: var(--font-display); font-weight: 700; font-size: var(--fs-caption); color: #4a4c63; padding-bottom: 10px; pointer-events: none; }
@keyframes miss { 0%, 100% { filter: none; } 50% { filter: brightness(1.15) saturate(1.4); } }
@media (prefers-reduced-motion: reduce) {
  .key.held.white, .key.held.black { transform: none; }
  .key.wrong { animation: none; }
}
</style>
