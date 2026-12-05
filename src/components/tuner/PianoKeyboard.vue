<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { isBlackKey, type NoteName } from '@/lib/notes'

const props = defineProps<{ notes: NoteName[]; target: NoteName; held: Set<NoteName>; keyLabels?: Record<NoteName, string> }>()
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
        <span v-if="keyLabels?.[k.n]" class="pc-key" aria-hidden="true">{{ keyLabels[k.n] }}</span>
        <span v-if="!k.black && (k.n.startsWith('C') || k.n === target)" class="lbl">{{ k.n }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.kb-scroll { overflow-x: auto; overscroll-behavior-x: contain; padding-bottom: 6px; scrollbar-color: var(--line-strong) transparent; }
.kb { position: relative; height: 170px; margin: 0 auto; touch-action: none; user-select: none; -webkit-user-select: none; }
.key { position: absolute; top: 0; border: 0; padding: 0; cursor: pointer; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 4px; transform-origin: top; }
/* Material de piano: marfim e ébano, iguais nos dois temas */
.key.white {
  width: 44px; height: 100%; background: linear-gradient(#e9e9ef, #f7f7fa 18%); border: 1px solid #15172a; border-radius: 0 0 8px 8px; z-index: 1;
  box-shadow: inset 0 -6px 0 #d6d6de; transition: transform .08s, box-shadow .08s, background .2s;
}
.key.black {
  width: 30px; height: 62%; background: linear-gradient(#2a2c40, #101120); border-radius: 0 0 6px 6px; z-index: 2;
  box-shadow: inset 0 -5px 0 #05060c, 0 2px 4px rgba(0, 0, 0, .45); transition: transform .08s, box-shadow .08s, background .2s;
}
/* Nota-alvo = "agora": a luz amarela, só nela */
.key.target.white { background: linear-gradient(#f4dc6a, #fbeea6 30%); box-shadow: inset 0 -6px 0 var(--accent); }
.key.target.black { background: linear-gradient(#6d5d0c, #3a3206); box-shadow: inset 0 -5px 0 var(--accent), 0 2px 4px rgba(0, 0, 0, .45); }
/* Tecla pressionada afunda (menos borda inferior, leve descida) — resposta física, sem cor nova */
.key.held.white { transform: scaleY(.985); box-shadow: inset 0 -2px 0 #c4c4ce; background: linear-gradient(#dcdce4, #ececf2 18%); }
.key.held.target.white { box-shadow: inset 0 -2px 0 var(--accent); background: linear-gradient(#efd24e, #f6e38a 30%); }
.key.held.black { transform: scaleY(.98); box-shadow: inset 0 -2px 0 #05060c, 0 1px 2px rgba(0, 0, 0, .4); }
.key:focus-visible { outline: 2px solid var(--accent); outline-offset: -4px; }
/* Letra do teclado do computador (só com teclado físico) */
.pc-key { font-family: var(--font-display); font-weight: 700; font-size: 10px; line-height: 1; min-width: 16px; padding: 2px 3px; border-radius: 4px; pointer-events: none; text-align: center; }
.key.white .pc-key { color: #4a4c63; background: rgba(21, 23, 42, .07); }
.key.black .pc-key { color: #c9cbe0; background: rgba(255, 255, 255, .08); margin-bottom: 8px; }
.key.white:not(:has(.lbl)) .pc-key { margin-bottom: 10px; }
@media (pointer: coarse) { .pc-key { display: none; } }
.lbl { font-family: var(--font-display); font-weight: 700; font-size: 11px; color: #4a4c63; padding-bottom: 10px; pointer-events: none; }
.key.target .lbl { color: #3a3206; }
@media (min-width: 720px) { .kb { height: 200px; } }
@media (prefers-reduced-motion: reduce) { .key.held.white, .key.held.black { transform: none; } }
</style>
