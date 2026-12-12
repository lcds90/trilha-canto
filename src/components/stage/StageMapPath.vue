<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import gsap from 'gsap'
import { usePlayerStore } from '@/stores/player'
import { useMetronomeStore } from '@/stores/metronome'
import { useTrailsStore } from '@/stores/trails'
import { useStages, STEP, MIN_STEP, TOP, BOTTOM } from './useStages'

/**
 * Mapa vertical animado da trilha (caminho Bezier, estrelas e nós).
 * Usado no desktop expandido e no bottom sheet do mobile.
 */
/**
 * Aperta o espaçamento para as etapas caberem na altura disponível: `fit` mede o contêiner
 * (painel do desktop); `space` informa a altura quando o contêiner cresce com o conteúdo (sheet).
 */
const props = defineProps<{ fit?: boolean; space?: number }>()
const emit = defineEmits<{ (e: 'select', index: number): void }>()

const playerStore = usePlayerStore()
const baseStages = useStages()

const root = ref<HTMLElement | null>(null)
const available = ref(0)
const step = computed(() => {
  const gaps = baseStages.value.length - 1
  const room = props.space ?? available.value
  if (!room || gaps < 1) return STEP
  return Math.max(MIN_STEP, Math.min(STEP, Math.floor((room - TOP - BOTTOM) / gaps)))
})
const stages = computed(() => baseStages.value.map(s => ({ ...s, y: TOP + s.index * step.value })))

let resize: ResizeObserver | null = null
onMounted(() => {
  const box = root.value?.parentElement
  if (!props.fit || !box || typeof ResizeObserver === 'undefined') return
  resize = new ResizeObserver(() => { available.value = box.clientHeight })
  resize.observe(box)
})
onUnmounted(() => resize?.disconnect())

// Progresso de hoje é da trilha aberta, por isso fica junto do nome dela
const doneCount = computed(() => stages.value.filter(s => s.completed).length)

const metronomeStore = useMetronomeStore()
const trails = useTrailsStore()

const W = 240

// ============ ANIMAÇÕES (mesmas da trilha da main) ============
// Flutuação GSAP em todos os nós + pulso do nó ativo no ritmo do metrônomo.
const floaterRefs = ref<HTMLElement[]>([])
const bubbleRefs = ref<HTMLElement[]>([])
let floatTweens: gsap.core.Tween[] = []
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

function setupFloat() {
  floatTweens.forEach(t => t.kill())
  floatTweens = []
  if (reducedMotion()) return
  floaterRefs.value.forEach(el => {
    if (!el) return
    gsap.set(el, { y: 0, rotation: 0 })
    floatTweens.push(gsap.to(el, {
      y: '+=15',
      rotation: () => (Math.random() - 0.5) * 10,
      duration: 2 + Math.random() * 1.5,
      yoyo: true,
      repeat: -1,
      ease: 'sine.inOut',
    }))
  })
}

function activeBubble(): HTMLElement | undefined {
  const i = playerStore.activeNodeIndex ?? 0
  return bubbleRefs.value.find(el => el?.dataset.index === String(i))
}

// Ao entrar numa etapa: o nó ativo salta e fica pulsando (como o nó ativo da main).
let idleTween: gsap.core.Tween | null = null
function animateActive() {
  idleTween?.kill()
  idleTween = null
  if (reducedMotion()) return
  const el = activeBubble()
  if (!el) return
  gsap.killTweensOf(el)
  gsap.timeline()
    .fromTo(el, { y: 0, scale: 1 }, { y: -18, scale: 1.18, duration: 0.22, ease: 'power2.out' })
    .to(el, { y: 0, scale: 1, duration: 0.6, ease: 'bounce.out' })
    .add(() => {
      if (metronomeStore.isPlaying) return
      idleTween = gsap.to(el, { scale: 1.1, duration: 0.9, yoyo: true, repeat: -1, ease: 'sine.inOut' })
    })
}
watch(() => playerStore.activeNodeIndex, (_n, old) => {
  const prev = bubbleRefs.value.find(el => el?.dataset.index === String(old ?? -1))
  if (prev) { gsap.killTweensOf(prev); gsap.set(prev, { clearProps: 'transform,boxShadow' }) }
  nextTick(() => {
    animateActive()
    const el = activeBubble()
    if (el) burstFrom(el)
  })
})

onMounted(() => nextTick(() => { setupFloat(); animateActive() }))
watch(() => stages.value.length, () => nextTick(setupFloat))
onUnmounted(() => {
  floatTweens.forEach(t => t.kill())
  idleTween?.kill()
  bubbleRefs.value.forEach(el => el && gsap.killTweensOf(el))
})

watch(() => metronomeStore.beatTick, () => {
  if (!metronomeStore.isPlaying || reducedMotion()) return
  const el = activeBubble()
  if (!el) return
  idleTween?.kill()
  idleTween = null
  const acc = metronomeStore.isAccent
  gsap.fromTo(
    el,
    { scale: acc ? 1.25 : 1.16, boxShadow: acc ? '0 0 35px rgba(255, 229, 0, 0.95)' : '0 0 25px rgba(56, 189, 248, 0.8)' },
    { scale: 1, boxShadow: '0 0 25px rgba(255, 229, 0, 0.5)', duration: Math.min(0.35, 30 / metronomeStore.bpm), ease: 'power2.out' },
  )
})

watch(() => metronomeStore.isPlaying, playing => {
  if (playing) return
  const el = activeBubble()
  if (el) gsap.to(el, { scale: 1, duration: 0.3, clearProps: 'boxShadow', onComplete: () => { idleTween = gsap.to(el, { scale: 1.1, duration: 0.9, yoyo: true, repeat: -1, ease: 'sine.inOut' }) } })
})

// Ao trocar de etapa (clique, ← / → ou botões): emojis saltam do nó ativo.
function burstFrom(el: HTMLElement) {
  if (reducedMotion()) return
  const r = el.getBoundingClientRect()
  if (!r.width || !r.height) return // mapa oculto (sheet fechado / recolhido)
  const cx = r.left + r.width / 2
  const cy = r.top + r.height / 2
  const emojis = ['🗣️', '🎤', '✨', '🎵']
  for (let i = 0; i < 5; i++) {
    const e = document.createElement('div')
    e.textContent = emojis[Math.floor(Math.random() * emojis.length)]!
    Object.assign(e.style, { position: 'fixed', left: cx - 12 + 'px', top: cy - 12 + 'px', fontSize: '24px', pointerEvents: 'none', zIndex: '9999' })
    document.body.appendChild(e)
    gsap.to(e, {
      y: -80 - Math.random() * 80, x: (Math.random() - 0.5) * 80, opacity: 0, scale: 1.5,
      rotation: (Math.random() - 0.5) * 45, duration: 1 + Math.random(), ease: 'power2.out', onComplete: () => e.remove(),
    })
  }
}

const height = computed(() => TOP + Math.max(0, stages.value.length - 1) * step.value + BOTTOM)

function segment(a: { x: number; y: number }, b: { x: number; y: number }) {
  const my = (a.y + b.y) / 2
  return `C${a.x} ${my} ${b.x} ${my} ${b.x} ${b.y}`
}

const fullPath = computed(() => {
  const s = stages.value
  if (!s.length) return ''
  let d = `M${s[0]!.x} ${s[0]!.y}`
  for (let i = 1; i < s.length; i++) d += ' ' + segment(s[i - 1]!, s[i]!)
  return d
})

/** Trecho animado: da etapa ativa até a próxima. */
const flowPath = computed(() => {
  const i = playerStore.activeNodeIndex ?? 0
  const a = stages.value[i]
  const b = stages.value[i + 1]
  if (!a || !b) return ''
  return `M${a.x} ${a.y} ${segment(a, b)}`
})

/** Trecho concluído: do início até a última etapa concluída em sequência. */
const donePath = computed(() => {
  const s = stages.value
  let last = -1
  for (const st of s) {
    if (st.completed) last = st.index
    else break
  }
  if (last < 1) return ''
  let d = `M${s[0]!.x} ${s[0]!.y}`
  for (let i = 1; i <= last; i++) d += ' ' + segment(s[i - 1]!, s[i]!)
  return d
})

/** [left px, top % da altura, tamanho, duração, atraso] */
const STARS = [
  [22, 5, 2, 3, 0], [190, 8, 3, 4, 0.6], [120, 17, 2, 2.6, 1.2], [30, 30, 3, 3.4, 0.3],
  [210, 35, 2, 5, 1.8], [100, 49, 2, 3, 2.1], [18, 60, 2, 4.2, 0.9], [200, 65, 3, 3.6, 1.5],
  [60, 81, 2, 3.2, 0.4], [180, 90, 3, 4.4, 1.1],
] as const
</script>

<template>
  <div ref="root" class="map-col" :style="{ height: height + 'px' }">
    <span
      v-for="(s, k) in STARS"
      :key="k"
      class="star"
      aria-hidden="true"
      :style="{ left: s[0] + 'px', top: s[1] + '%', width: s[2] + 'px', height: s[2] + 'px', animationDuration: s[3] + 's', animationDelay: s[4] + 's' }"
    ></span>
    <svg :width="W" :height="height" :viewBox="`0 0 ${W} ${height}`" fill="none" aria-hidden="true" class="path-svg">
      <path :d="fullPath" style="stroke: var(--path-base)" stroke-width="3" />
      <path v-if="donePath" :d="donePath" stroke="#22C55E" stroke-opacity=".6" stroke-width="3" />
      <path v-if="flowPath" :d="flowPath" stroke="#FACC15" stroke-opacity=".55" stroke-width="3" stroke-dasharray="6 14" class="flow" />
    </svg>
    <div class="map-head">
      <div class="map-title">{{ trails.activeTrail?.name ?? 'Sua trilha' }}</div>
      <div v-if="stages.length" class="map-today">hoje <b :class="{ some: doneCount > 0 }">{{ doneCount }}</b>/{{ stages.length }} etapas</div>
    </div>
    <a
      v-for="st in stages"
      :key="st.id"
      href="#"
      class="node"
      :class="{ active: st.active, done: st.completed }"
      :style="{ left: st.x + 'px', top: st.y - (st.active ? 34 : 29) + 'px' }"
      :aria-label="`Etapa ${st.index + 1}: ${st.title}`"
      :aria-current="st.active ? 'step' : undefined"
      @click.prevent="emit('select', st.index)"
    >
      <span ref="floaterRefs" class="floater" aria-hidden="true">
        <span ref="bubbleRefs" class="bubble" :data-index="st.index">
          <svg v-if="st.completed" class="floating-check" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M5 12l5 5L20 7" /></svg>
          <template v-else>{{ st.index + 1 }}</template>
        </span>
      </span>
      <span class="label" aria-hidden="true">{{ st.title }}</span>
    </a>
  </div>
</template>

<style scoped>
.map-col { position: relative; width: 240px; min-height: 100%; flex: none; }
.path-svg { position: absolute; left: 0; top: 0; }
.flow { animation: flow 1.6s linear infinite; }
.star { position: absolute; border-radius: 9px; background: var(--star); opacity: .4; animation: twinkle 3s linear infinite alternate; }
@keyframes twinkle {
  0% { opacity: .1; transform: scale(.8); }
  100% { opacity: .8; transform: scale(1.2); }
}
.floater { display: block; will-change: transform; }
.floating-check { animation: floatCheck 2s ease-in-out infinite; }
@keyframes floatCheck {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-3px); }
}
/* Recuo lateral: o nome não passa por baixo do botão de recolher */
.map-head { position: absolute; left: 0; top: 16px; width: 240px; padding: 0 28px; box-sizing: border-box; text-align: center; }
.map-title { font-size: var(--fs-caption); letter-spacing: .08em; text-transform: uppercase; color: var(--text-dim); }
.map-today { margin-top: 4px; font-size: var(--fs-label); color: var(--text-muted); font-variant-numeric: tabular-nums; }
.map-today b { font-family: var(--font-display); font-weight: 700; color: var(--text); }
.map-today b.some { color: var(--ok-ink); }
.node {
  position: absolute; width: max-content; text-decoration: none; display: flex; flex-direction: column; align-items: center; gap: 8px; color: var(--text-dim);
  translate: -50% 0; /* círculo e nome centrados no x do caminho (independe do transform da animação) */
  text-align: center;
}
.bubble {
  width: 58px; height: 58px; border-radius: 999px; border: 2px solid var(--path-base); background: var(--surface-node);
  display: flex; align-items: center; justify-content: center; font-family: var(--font-display); font-weight: 600; font-size: var(--fs-title-lg);
  transition: transform .2s;
}
.node:hover .bubble { transform: scale(1.06); }
.node:not(.active):not(.done):hover { color: var(--text); }
.node:not(.active):not(.done):hover .bubble, .node:not(.active):hover .label { border-color: var(--text-muted); }
.node:focus, .node:focus-visible { outline: none; }
.node:focus-visible .bubble { outline: 2px solid var(--accent); outline-offset: 3px; }
.label {
  padding: 4px 8px; border-radius: 8px; background: var(--surface-1); border: 1px solid var(--line-2); font-size: var(--fs-caption); line-height: 1.3;
  max-width: 168px; text-wrap: balance; /* o nome sempre aparece inteiro: quebra em linhas */
}
.node.done { color: var(--ok-ink); }
.node.done .bubble { border-color: var(--ok); background: var(--ok-tint); }
.node.active { color: var(--accent-ink); }
.node.active .bubble {
  width: 68px; height: 68px; border: 3px solid var(--accent); background: var(--accent-tint); font-weight: 700; font-size: 24px;
  animation: glow 2.4s ease-in-out infinite;
}
.node.active .label { padding: 5px 10px; background: var(--surface-1); border-color: var(--accent); font-size: var(--fs-label); font-weight: 600; }
/* Selecionada + concluída: mantém o destaque (tamanho, borda grossa, halo pulsante) mas em verde, não amarelo. */
.node.active.done { color: var(--ok-ink); }
.node.active.done .bubble {
  border-color: var(--ok); background: var(--ok-tint);
  box-shadow: 0 0 0 4px var(--surface-node), 0 0 0 6px var(--ok);
  animation: glowOk 2.4s ease-in-out infinite;
}
.node.active.done .label { border-color: var(--ok); }
@keyframes glowOk {
  0%, 100% { box-shadow: 0 0 0 4px var(--surface-node), 0 0 0 6px var(--ok), 0 0 14px rgba(34, 197, 94, .35); }
  50% { box-shadow: 0 0 0 4px var(--surface-node), 0 0 0 6px var(--ok), 0 0 34px rgba(34, 197, 94, .7); }
}

@media (prefers-reduced-motion: reduce) {
  .flow, .star, .node.active .bubble, .node.active.done .bubble, .floating-check { animation: none; }
}
</style>
