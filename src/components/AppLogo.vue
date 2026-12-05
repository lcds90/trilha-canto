<script setup lang="ts">
import { computed, useId } from 'vue'

const props = withDefaults(defineProps<{ size?: number; play?: boolean; done?: boolean }>(), { size: 32, play: false, done: false })

// Etapa concluída: o microfone e a trilha passam do amarelo para o verde
const c = computed(() => (props.done ? '#22c55e' : '#ffe500'))

// ids únicos: o logo pode aparecer mais de uma vez (cabeçalho e login)
const uid = `logo-${useId()}`
</script>

<template>
  <span class="logo" :class="{ play }" :style="{ width: `${size}px`, height: `${size}px` }" aria-hidden="true">
    <svg class="logo-tile" viewBox="0 0 512 512" :width="size" :height="size">
      <defs>
        <radialGradient :id="`${uid}-bg`" cx="50%" cy="35%" r="75%">
          <stop offset="0%" stop-color="#1a1a3a" />
          <stop offset="100%" stop-color="#080816" />
        </radialGradient>
        <linearGradient :id="`${uid}-trail`" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stop-color="#22c55e" />
          <stop offset="100%" :stop-color="c" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" :fill="`url(#${uid}-bg)`" />
      <g class="logo-stars" fill="#ffffff">
        <circle cx="96" cy="110" r="4" />
        <circle cx="420" cy="96" r="3" />
        <circle cx="410" cy="300" r="4" />
        <circle cx="120" cy="330" r="3" />
        <circle cx="380" cy="420" r="3" />
      </g>
      <path class="logo-trail" d="M176 440 C176 390, 336 390, 336 340" :stroke="`url(#${uid}-trail)`" stroke-width="14" fill="none" stroke-linecap="round" pathLength="1" />
      <circle cx="176" cy="440" r="20" fill="#22c55e" />
      <g class="logo-mic">
        <g transform="translate(256 200)">
          <rect x="-56" y="-120" width="112" height="180" rx="56" :fill="c" />
          <g stroke="#080816" stroke-width="8" stroke-linecap="round" opacity="0.35">
            <line x1="-30" y1="-70" x2="30" y2="-70" />
            <line x1="-36" y1="-40" x2="36" y2="-40" />
            <line x1="-36" y1="-10" x2="36" y2="-10" />
          </g>
          <path d="M-92 10 C-92 90, 92 90, 92 10" :stroke="c" stroke-width="18" fill="none" stroke-linecap="round" />
          <line x1="0" y1="78" x2="0" y2="126" :stroke="c" stroke-width="18" stroke-linecap="round" />
        </g>
      </g>
      <circle class="logo-stage" cx="336" cy="340" r="22" fill="#080816" :stroke="c" stroke-width="10" />
    </svg>
    <svg class="logo-waves" viewBox="-40 -40 112 112" :width="size * 2" :height="size * 2" fill="none" :stroke="done ? 'var(--ok)' : 'var(--accent)'" stroke-linecap="round" stroke-width="2.5">
      <path class="w w1" d="M23 4 a14 14 0 0 1 0 20" />
      <path class="w w2" d="M27 -1 a20 20 0 0 1 0 30" />
      <path class="w w3" d="M9 4 a14 14 0 0 0 0 20" />
      <path class="w w4" d="M5 -1 a20 20 0 0 0 0 30" />
    </svg>
  </span>
</template>

<style scoped>
/* Logo: com `play` ligado, o microfone "canta" — balança, emite ondas,
   a trilha se redesenha até a etapa e as estrelas cintilam. */
.logo { position: relative; flex-shrink: 0; display: block; }
.logo-tile { display: block; border-radius: 8px; transition: transform 380ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 380ms ease; }
.logo-mic { transform-origin: 256px 330px; transform-box: view-box; }
.logo-stars circle { opacity: 0.55; transform-box: fill-box; transform-origin: center; }
.logo-trail { stroke-dasharray: 1; stroke-dashoffset: 0; }
.logo-stage { transform-box: fill-box; transform-origin: center; }
.logo-waves { position: absolute; left: -50%; top: -50%; pointer-events: none; overflow: visible; }
.logo-waves .w { opacity: 0; transform-box: view-box; transform-origin: 16px 14px; }

.logo.play .logo-tile {
  transform: scale(1.12) rotate(-4deg);
  box-shadow: 0 4px 18px -4px color-mix(in srgb, var(--accent) 55%, transparent);
}
.logo.play .logo-mic { animation: logo-sing 900ms cubic-bezier(0.16, 1, 0.3, 1) both; }
.logo.play .logo-trail { animation: logo-trail 700ms cubic-bezier(0.16, 1, 0.3, 1) 80ms both; }
.logo.play .logo-stage { animation: logo-arrive 520ms cubic-bezier(0.16, 1, 0.3, 1) 600ms both; }
.logo.play .logo-stars circle { animation: logo-twinkle 1.4s ease-in-out infinite; }
.logo.play .logo-stars circle:nth-child(2) { animation-delay: 200ms; }
.logo.play .logo-stars circle:nth-child(3) { animation-delay: 450ms; }
.logo.play .logo-stars circle:nth-child(4) { animation-delay: 650ms; }
.logo.play .logo-stars circle:nth-child(5) { animation-delay: 900ms; }
.logo.play .logo-waves .w { animation: logo-wave 1.1s cubic-bezier(0.16, 1, 0.3, 1) infinite; }
.logo.play .logo-waves .w2,
.logo.play .logo-waves .w4 { animation-delay: 180ms; }

@keyframes logo-sing {
  0% { transform: rotate(0) translateY(0); }
  25% { transform: rotate(-9deg) translateY(-14px); }
  50% { transform: rotate(7deg) translateY(-6px); }
  75% { transform: rotate(-3deg) translateY(-10px); }
  100% { transform: rotate(0) translateY(-8px); }
}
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
  .logo.play .logo-tile { transform: none; }
  .logo.play .logo-mic,
  .logo.play .logo-trail,
  .logo.play .logo-stage,
  .logo.play .logo-waves .w { animation: none; }
  .logo.play .logo-stars circle { animation: none; opacity: 0.9; }
}
</style>
