<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { isBlackKey, type NoteName } from '@/lib/notes'

const props = defineProps<{ notes: NoteName[]; target: NoteName; held: Set<NoteName> }>()
const emit = defineEmits<{ (e: 'noteOn', n: NoteName): void; (e: 'noteOff', n: NoteName): void }>()

const WHITE_W = 44
/** Teclas brancas em sequência; pretas posicionadas sobre a divisa à esquerda da branca seguinte. */
const layout = computed(() => {
  let whiteIdx = 0
  return props.notes.map(n => {
    const black = isBlackKey(n)
    const left = black ? whiteIdx * WHITE_W - WHITE_W * 0.3 : whiteIdx * WHITE_W
    if (!black) whiteIdx++
    return { n, black, left }
  })
})
const width = computed(() => layout.value.filter(k => !k.black).length * WHITE_W)

// Uma tecla por ponteiro: arrastar não dispara outras notas, soltar fora solta a nota
const pressed = new Map<number, NoteName>()
function down(e: PointerEvent, n: NoteName) {
  (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  pressed.set(e.pointerId, n)
  emit('noteOn', n)
}
function up(e: PointerEvent) {
  const n = pressed.get(e.pointerId)
  if (!n) return
  pressed.delete(e.pointerId)
  emit('noteOff', n)
}

const scroller = ref<HTMLElement | null>(null)
function centerTarget() {
  const k = layout.value.find(x => x.n === props.target)
  const el = scroller.value
  if (!k || !el) return
  el.scrollLeft = Math.max(0, k.left - el.clientWidth / 2 + WHITE_W / 2)
}
onMounted(centerTarget)
watch(() => props.notes, () => nextTick(centerTarget))
</script>

<template>
  <div ref="scroller" class="kb-scroll">
    <div class="kb" :style="{ width: `${width}px` }" role="group" aria-label="Teclado de piano">
      <button
        v-for="k in layout"
        :key="k.n"
        type="button"
        class="key"
        :class="{ black: k.black, white: !k.black, target: k.n === target, held: held.has(k.n) }"
        :style="{ left: `${k.left}px` }"
        :aria-label="k.n"
        :aria-pressed="held.has(k.n)"
        @pointerdown.prevent="down($event, k.n)"
        @pointerup="up"
        @pointercancel="up"
        @lostpointercapture="up"
        @contextmenu.prevent
      >
        <span v-if="!k.black && (k.n.startsWith('C') || k.n === target)" class="lbl">{{ k.n }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.kb-scroll { overflow-x: auto; overscroll-behavior-x: contain; padding-bottom: 6px; }
.kb { position: relative; height: 170px; margin: 0 auto; touch-action: none; user-select: none; }
.key { position: absolute; top: 0; border: 0; padding: 0; cursor: pointer; display: flex; align-items: flex-end; justify-content: center; }
.key.white {
  width: 44px; height: 100%; background: #f4f4f8; border: 1px solid #1c1c2c; border-radius: 0 0 8px 8px; z-index: 1;
}
.key.black { width: 30px; height: 62%; background: #15152a; border-radius: 0 0 6px 6px; z-index: 2; box-shadow: 0 2px 4px rgba(0, 0, 0, .5); }
.key.target.white { background: #fff7a8; }
.key.target.black { background: #6b6200; }
.key.held.white { background: var(--accent); }
.key.held.black { background: var(--accent); }
.lbl { font-size: 11px; color: #44445a; padding-bottom: 6px; pointer-events: none; }
.key.held .lbl { color: var(--on-accent); }
@media (min-width: 720px) { .kb { height: 200px; } }
</style>
