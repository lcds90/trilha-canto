<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, useId, watch } from 'vue'
import gsap from 'gsap'
import { LOGO_FIGURES, LOGO_FRAME, withColor, type LogoIconId } from '@/lib/logoArt'
import { BASE_LOGO_STATE, frontIcon, type LogoState } from '@/lib/logoState'

const props = withDefaults(defineProps<{ size?: number; play?: boolean; done?: boolean; state?: LogoState }>(), {
  size: 32, play: false, done: false, state: () => BASE_LOGO_STATE,
})

// ids únicos: o logo pode aparecer mais de uma vez (cabeçalho e login)
const uid = `logo-${useId()}`

// Etapa concluída: a figura da frente e a trilha passam do amarelo para o verde
const accent = computed(() => (props.done ? '#22c55e' : '#FACC15'))
const front = computed<LogoIconId>(() => frontIcon(props.state))
const frameDefs = computed(() => LOGO_FRAME.defs(uid, accent.value))
const frameBack = computed(() => LOGO_FRAME.back(uid))
const frameFront = computed(() => LOGO_FRAME.front(accent.value))

interface Layer { role: 'current' | 'incoming'; icon: LogoIconId }
// A ordem no DOM é a profundidade: o último desenha por cima
const layers = computed<Layer[]>(() => {
  const cur: Layer = { role: 'current', icon: props.state.current }
  const inc: Layer | null = props.state.incoming ? { role: 'incoming', icon: props.state.incoming } : null
  if (!inc) return [cur]
  return props.state.progress >= 0.5 ? [cur, inc] : [inc, cur]
})
const isFront = (l: Layer) => layers.value[layers.value.length - 1] === l
const art = (l: Layer) => withColor(LOGO_FIGURES[l.icon].fill, 'currentColor')
const layerColor = (l: Layer) => (isFront(l) ? (props.done ? 'var(--ok)' : 'var(--accent)') : 'var(--text-dim)')

// Posição de "atrás": menor, deslocada para cima e à direita, apagada
const BACK = { scale: 0.78, x: 46, y: -40, opacity: 0.45 }
const els: Partial<Record<Layer['role'], SVGGElement>> = {}
const setEl = (role: Layer['role']) => (el: unknown) => {
  if (el) els[role] = el as SVGGElement
  else delete els[role]
}

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const lerp = (a: number, b: number, p: number) => a + (b - a) * p

function place(el: SVGGElement | undefined, k: number, hasIncoming: boolean) {
  if (!el) return
  // k: 0 = na frente, 1 = atrás
  const s = lerp(1, BACK.scale, k)
  const x = lerp(0, BACK.x, k)
  const y = lerp(0, BACK.y, k)
  el.setAttribute('transform', hasIncoming ? `translate(${x} ${y}) translate(256 256) scale(${s}) translate(-256 -256)` : '')
  el.style.opacity = String(lerp(1, BACK.opacity, k))
}

const proxy = { p: props.state.progress }
function apply(p: number) {
  const has = !!props.state.incoming
  const q = reducedMotion() ? (p >= 0.5 ? 1 : 0) : p
  place(els.current, q, has)
  place(els.incoming, 1 - q, has)
}

let tween: gsap.core.Tween | null = null
function goTo(p: number, animate: boolean) {
  tween?.kill()
  if (!animate || reducedMotion()) {
    proxy.p = p
    apply(p)
    return
  }
  tween = gsap.to(proxy, { p, duration: 0.6, ease: 'power2.out', onUpdate: () => apply(proxy.p) })
}

onMounted(() => goTo(props.state.progress, false))
watch(() => props.state.progress, (p) => goTo(p, true))
// O incoming nasce/morre: reposiciona sem animar depois do DOM novo
watch(() => [props.state.incoming, props.state.current] as const, () => { void nextTick(() => goTo(props.state.progress, false)) })
onUnmounted(() => tween?.kill())
</script>

<template>
  <span class="logo" :class="{ play }" :data-front="front" :style="{ width: `${size}px`, height: `${size}px` }" aria-hidden="true">
    <svg class="logo-tile" viewBox="0 0 512 512" :width="size" :height="size">
      <defs v-html="frameDefs" />
      <g v-html="frameBack" />
      <g
        v-for="l in layers"
        :key="l.role"
        :ref="setEl(l.role)"
        :class="['fig', `fig-${l.role}`, { 'is-front': isFront(l) }]"
        :data-icon="l.icon"
        :style="{ color: layerColor(l) }"
      >
        <g :key="l.icon" class="fig-inner" v-html="art(l)" />
      </g>
      <g v-html="frameFront" />
    </svg>
    <svg v-if="front === 'canto'" class="logo-waves" viewBox="-40 -40 112 112" :width="size * 2" :height="size * 2" fill="none" :stroke="done ? 'var(--ok)' : 'var(--accent)'" stroke-linecap="round" stroke-width="2.5">
      <path class="w w1" d="M23 4 a14 14 0 0 1 0 20" />
      <path class="w w2" d="M27 -1 a20 20 0 0 1 0 30" />
      <path class="w w3" d="M9 4 a14 14 0 0 0 0 20" />
      <path class="w w4" d="M5 -1 a20 20 0 0 0 0 30" />
    </svg>
  </span>
</template>

<style scoped>
/* Logo: com `play` ligado a figura da frente faz o gesto do instrumento
   (microfone canta, corda vibra, tecla afunda…), a trilha se redesenha e as estrelas cintilam. */
.logo { position: relative; flex-shrink: 0; display: block; }
.logo-tile { display: block; border-radius: 8px; transition: transform 380ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 380ms ease; }
.fig { transition: color 400ms cubic-bezier(0.16, 1, 0.3, 1), opacity 400ms cubic-bezier(0.16, 1, 0.3, 1); }
.fig-inner { transform-box: view-box; transform-origin: 256px 330px; animation: logo-in 400ms cubic-bezier(0.16, 1, 0.3, 1) both; }
.logo-waves { position: absolute; left: -50%; top: -50%; pointer-events: none; overflow: visible; }
.logo-waves .w { opacity: 0; transform-box: view-box; transform-origin: 16px 14px; }
:deep(.logo-stars circle) { transform-box: fill-box; transform-origin: center; }
:deep(.logo-trail) { stroke-dasharray: 1; stroke-dashoffset: 0; }
:deep(.logo-stage) { transform-box: fill-box; transform-origin: center; }
:deep(.g-note), :deep(.g-key), :deep(.g-string), :deep(.g-page) { transform-box: fill-box; transform-origin: center; }

.logo.play .logo-tile {
  transform: scale(1.12) rotate(-4deg);
  box-shadow: 0 4px 18px -4px color-mix(in srgb, var(--accent) 55%, transparent);
}
.logo.play :deep(.logo-trail) { animation: logo-trail 700ms cubic-bezier(0.16, 1, 0.3, 1) 80ms both; }
.logo.play :deep(.logo-stage) { animation: logo-arrive 520ms cubic-bezier(0.16, 1, 0.3, 1) 600ms both; }
.logo.play :deep(.logo-stars circle) { animation: logo-twinkle 1.4s ease-in-out infinite; }
.logo.play :deep(.logo-stars circle:nth-child(2)) { animation-delay: 200ms; }
.logo.play :deep(.logo-stars circle:nth-child(3)) { animation-delay: 450ms; }
.logo.play :deep(.logo-stars circle:nth-child(4)) { animation-delay: 650ms; }
.logo.play :deep(.logo-stars circle:nth-child(5)) { animation-delay: 900ms; }
.logo.play .logo-waves .w { animation: logo-wave 1.1s cubic-bezier(0.16, 1, 0.3, 1) infinite; }
.logo.play .logo-waves .w2,
.logo.play .logo-waves .w4 { animation-delay: 180ms; }

/* Gesto de cada instrumento (só na figura da frente) */
.logo.play .is-front[data-icon='canto'] .fig-inner { animation: logo-sing 900ms cubic-bezier(0.16, 1, 0.3, 1) both; }
.logo.play .is-front[data-icon='violao'] :deep(.g-string) { animation: logo-string 140ms ease-in-out infinite alternate; }
.logo.play .is-front[data-icon='piano'] :deep(.g-key) { animation: logo-key 520ms ease-in-out infinite alternate; }
.logo.play .is-front[data-icon='piano'] :deep(.g-key:nth-child(2)) { animation-delay: 160ms; }
.logo.play .is-front[data-icon='piano'] :deep(.g-key:nth-child(3)) { animation-delay: 320ms; }
.logo.play .is-front[data-icon='teoria'] :deep(.g-draw) { stroke-dasharray: 1; animation: logo-trail 900ms cubic-bezier(0.16, 1, 0.3, 1) both; }
.logo.play .is-front[data-icon='base'] :deep(.g-note) { animation: logo-note 700ms ease-in-out infinite alternate; }
.logo.play .is-front[data-icon='base'] :deep(.g-note:last-child) { animation-delay: 220ms; }
.logo.play .is-front[data-icon='agenda'] :deep(.g-page) { animation: logo-page 900ms cubic-bezier(0.16, 1, 0.3, 1) both; }

@keyframes logo-in { from { opacity: 0; transform: scale(0.8); } to { opacity: 1; transform: scale(1); } }
@keyframes logo-sing {
  0% { transform: rotate(0) translateY(0); }
  25% { transform: rotate(-9deg) translateY(-14px); }
  50% { transform: rotate(7deg) translateY(-6px); }
  75% { transform: rotate(-3deg) translateY(-10px); }
  100% { transform: rotate(0) translateY(-8px); }
}
@keyframes logo-string { from { transform: scaleX(1); } to { transform: scaleX(3); } }
@keyframes logo-key { from { transform: translateY(0); } to { transform: translateY(14px); } }
@keyframes logo-note { from { transform: translateY(0); } to { transform: translateY(-16px); } }
@keyframes logo-page { 0% { transform: scaleY(1); } 40% { transform: scaleY(0.1); } 100% { transform: scaleY(1); } }
@keyframes logo-trail { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes logo-arrive {
  0% { transform: scale(1); }
  45% { transform: scale(1.5); }
  100% { transform: scale(1.15); }
}
@keyframes logo-twinkle {
  0%, 100% { opacity: 0.35; transform: scale(1); }
  50% { opacity: 1; transform: scale(2); }
}
@keyframes logo-wave {
  0% { opacity: 0; transform: scale(0.7); }
  30% { opacity: 1; }
  100% { opacity: 0; transform: scale(1.25); }
}
@media (prefers-reduced-motion: reduce) {
  .logo-tile { transition: box-shadow 200ms ease; }
  .fig-inner { animation: none; }
  .logo.play .logo-tile { transform: none; }
  .logo.play :deep(.logo-trail),
  .logo.play :deep(.logo-stage),
  .logo.play .logo-waves .w,
  .logo.play .is-front .fig-inner,
  .logo.play .is-front :deep(.g-string),
  .logo.play .is-front :deep(.g-key),
  .logo.play .is-front :deep(.g-draw),
  .logo.play .is-front :deep(.g-note),
  .logo.play .is-front :deep(.g-page) { animation: none; }
  .logo.play :deep(.logo-stars circle) { animation: none; opacity: 0.9; }
}
</style>
