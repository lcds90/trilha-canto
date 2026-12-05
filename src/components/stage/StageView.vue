<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import gsap from 'gsap'
import { usePlayerStore } from '@/stores/player'
import { useRoutineStore } from '@/stores/routine'
import { useMetronomeStore } from '@/stores/metronome'
import { useVoiceCoach } from '@/composables/useVoiceCoach'
import DailyAdvice from '@/components/DailyAdvice.vue'
import VocalizePitchModule from '@/components/VocalizePitchModule.vue'
import CardList from './CardList.vue'
import CardDetail from './CardDetail.vue'
import CardForm from './CardForm.vue'
import PracticeToolbar from './PracticeToolbar.vue'
import UndoToast from '@/components/UndoToast.vue'
import { usePractice } from '@/composables/usePractice'

const props = defineProps<{ shortcutsOpen: boolean }>()
const emit = defineEmits<{ (e: 'update:shortcutsOpen', v: boolean): void }>()

const playerStore = usePlayerStore()
const routineStore = useRoutineStore()
const metronome = useMetronomeStore()
const voiceCoach = useVoiceCoach()
const { practicing, timerLabel, togglePractice } = usePractice()
const cardPos = computed(() => (playerStore.activeExerciseIndex ?? 0) + 1)

function practiceFromBar(ev: MouseEvent) {
  togglePractice()
  onPractice(ev)
}

const node = computed(() => playerStore.activeNode)
const nodeIndex = computed(() => playerStore.activeNodeIndex ?? 0)
const nextNode = computed(() => routineStore.nodes[nodeIndex.value + 1] ?? null)
const prevNodeItem = computed(() => routineStore.nodes[nodeIndex.value - 1] ?? null)
const total = computed(() => node.value?.exercises.length ?? 0)
const done = computed(() => node.value?.exercises.filter(e => e.completed).length ?? 0)
const pct = computed(() => (total.value ? Math.round((done.value / total.value) * 100) : 0))

// ============ PARTÍCULAS ============
function burst(ev: MouseEvent | null | undefined, emojis: string[]) {
  if (!ev || typeof ev.clientX !== 'number' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  for (let i = 0; i < 4; i++) {
    const el = document.createElement('div')
    el.textContent = emojis[Math.floor(Math.random() * emojis.length)]!
    Object.assign(el.style, { position: 'fixed', left: ev.clientX + 'px', top: ev.clientY + 'px', fontSize: '24px', pointerEvents: 'none', zIndex: '9999' })
    document.body.appendChild(el)
    gsap.to(el, {
      y: -80 - Math.random() * 80, x: (Math.random() - 0.5) * 80, opacity: 0, scale: 1.5,
      rotation: (Math.random() - 0.5) * 45, duration: 1 + Math.random(), ease: 'power2.out', onComplete: () => el.remove(),
    })
  }
}

function onCardCompleted(ev: MouseEvent) {
  burst(ev, ['✅', '🌟', '👏', '✨'])
  if (playerStore.autoAdvance) {
    const idx = playerStore.activeExerciseIndex ?? 0
    setTimeout(() => {
      const next = node.value?.exercises.findIndex((e, i) => i > idx && !e.completed) ?? -1
      if (next !== -1) playerStore.selectCard(next)
    }, 900)
  }
}

function onPractice(ev: MouseEvent) {
  if (playerStore.isPlaying || metronome.isTimerRunning) {
    voiceCoach.speak('Iniciando')
    burst(ev, ['🎼', '🎵', '🎶', '🎤'])
  }
}

function toggleActiveDone() {
  const n = node.value
  const c = playerStore.activeExercise
  if (n && c) routineStore.toggleExercise(n.id, c.id)
}

// ============ ANIMAÇÃO DE NAVEGAÇÃO (← / →) ============
const stageRef = ref<HTMLElement | null>(null)
function animateNav(dir: number, nodeChanged: boolean) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  nextTick(() => {
    const root = stageRef.value
    if (!root) return
    const card = root.querySelector('.card.selected')
    if (card) {
      gsap.fromTo(card, { scale: 0.9, x: 18 * dir }, { scale: 1, x: 0, duration: 0.5, ease: 'back.out(3)', clearProps: 'transform' })
      // Emojis mínimos: dois pequenos e discretos saltando da borda do card
      const r = card.getBoundingClientRect()
      const emojis = ['✨', '🎵']
      for (let i = 0; i < 2; i++) {
        const el = document.createElement('span')
        el.textContent = emojis[i]!
        Object.assign(el.style, { position: 'fixed', left: r.right - 28 - i * 16 + 'px', top: r.top + 6 + 'px', fontSize: '13px', pointerEvents: 'none', zIndex: '9999', opacity: '0.85' })
        document.body.appendChild(el)
        gsap.to(el, { y: -28 - Math.random() * 12, x: (Math.random() - 0.5) * 16, opacity: 0, duration: 0.7, delay: i * 0.06, ease: 'power2.out', onComplete: () => el.remove() })
      }
    }
    if (nodeChanged) {
      const items = root.querySelectorAll('.card-list .card')
      if (items.length) gsap.fromTo(items, { x: 30 * dir, opacity: 0 }, { x: 0, opacity: 1, duration: 0.35, stagger: 0.04, ease: 'power2.out', clearProps: 'transform,opacity' })
    }
  })
}

// Ao trocar de card (toque, setas ou auto-avanço): rola até o card ativo para orientar o usuário.
// No mobile ele fica centralizado na tela (acima da barra fixa); no desktop, só o mínimo para ficar visível.
watch(
  () => [playerStore.activeNodeIndex, playerStore.activeExerciseIndex],
  () => nextTick(() => {
    const card = stageRef.value?.querySelector('.card.selected')
    if (!card) return
    const mobile = window.matchMedia('(max-width: 900px)').matches
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    card.scrollIntoView({ block: mobile ? 'center' : 'nearest', behavior: smooth ? 'smooth' : 'auto' })
  }),
)

function selectRelative(delta: number) {
  const fromNode = playerStore.activeNodeIndex
  const fromCard = playerStore.activeExerciseIndex
  navigate(delta)
  if (playerStore.activeNodeIndex !== fromNode || playerStore.activeExerciseIndex !== fromCard)
    animateNav(Math.sign(delta), playerStore.activeNodeIndex !== fromNode)
}

function navigate(delta: number) {
  const i = (playerStore.activeExerciseIndex ?? 0) + delta
  if (i >= 0 && i < total.value) playerStore.selectCard(i)
  else if (delta > 0 && !playerStore.isLastNode) playerStore.nextNode()
  else if (delta < 0 && !playerStore.isFirstNode) {
    playerStore.prevNode()
    const len = playerStore.activeNode?.exercises.length ?? 1
    playerStore.selectCard(Math.max(0, len - 1))
  }
}

// ============ TIMER CONCLUÍDO ============
let advanceTimeout: ReturnType<typeof setTimeout> | null = null
function clearAdvance() {
  if (advanceTimeout !== null) clearTimeout(advanceTimeout)
  advanceTimeout = null
}
function handleTimerFinished() {
  const n = node.value
  const c = playerStore.activeExercise
  if (n && c) routineStore.toggleExercise(n.id, c.id, true)
  clearAdvance()
  // Avança a partir do card que terminou; se o usuário trocar de card antes, o watch abaixo cancela
  advanceTimeout = setTimeout(() => {
    advanceTimeout = null
    selectRelative(1)
  }, 1000)
}

// ============ ATALHOS GLOBAIS ============
function onKeydown(e: KeyboardEvent) {
  const t = e.target as HTMLElement
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable) return
  if (e.key === 'Escape') {
    if (props.shortcutsOpen) emit('update:shortcutsOpen', false)
    else if (playerStore.editingCardId) playerStore.editingCardId = null
    return
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return
  switch (e.key.toLowerCase()) {
    case ' ':
      if (t.tagName === 'BUTTON' || t.tagName === 'A') return
      e.preventDefault()
      playerStore.togglePlay()
      break
    case 'arrowleft':
      e.preventDefault()
      selectRelative(-1)
      break
    case 'arrowright':
      e.preventDefault()
      selectRelative(1)
      break
    case 'c':
      toggleActiveDone()
      break
    case 'e':
      if (playerStore.activeExercise) playerStore.editingCardId = playerStore.activeExercise.id
      break
    case 'm':
      metronome.toggle()
      break
    case 't':
      metronome.toggleTimer()
      break
    case 'v':
      voiceCoach.toggleVoice()
      break
    case 'h':
    case '?':
      emit('update:shortcutsOpen', !props.shortcutsOpen)
      break
  }
}

// ============ CADÊNCIA ============
// Ao trocar de card (ou editar sua Cadência): devolve o metrônomo ao estado do usuário e aplica a Cadência do novo card (se houver)
watch(
  () => [playerStore.activeExercise?.id, JSON.stringify(playerStore.activeExercise?.cadence ?? null)],
  (cur, prev) => {
    if (cur[0] !== prev?.[0]) clearAdvance()
    metronome.releaseCadence()
    const cadence = playerStore.activeExercise?.cadence
    if (cadence) metronome.applyCadence(cadence)
  },
  { immediate: true },
)

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  metronome.onTimerFinish(handleTimerFinished)
})
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  metronome.removeTimerFinishListener(handleTimerFinished)
  metronome.releaseCadence()
  clearAdvance()
})
</script>

<template>
  <main v-if="node" ref="stageRef" class="stage">
    <div class="stage-head">
      <div class="head-side start">
        <button v-if="prevNodeItem" type="button" class="step-pill prev-pill" :aria-label="`Etapa anterior: ${prevNodeItem.title}`" @click="playerStore.prevNode()">
          <span class="chev" aria-hidden="true">‹</span> <span class="pill-name">{{ prevNodeItem.title }}</span>
        </button>
      </div>
      <Transition name="title-fade" mode="out-in">
      <div :key="node.id" class="head-center">
        <h1 class="stage-title"><span class="stage-num" aria-hidden="true">{{ nodeIndex + 1 }}</span><span>{{ node.title }}</span></h1>
        <div class="progress">
          <div class="progress-txt"><span>{{ done }} de {{ total }} concluídos</span><strong>{{ pct }}%</strong></div>
          <div class="bar"><div class="fill" :class="{ full: pct === 100 }" :style="{ width: pct + '%' }"></div></div>
        </div>
      </div>
      </Transition>
      <div class="head-side end">
        <button v-if="nextNode" type="button" class="step-pill next-pill" :aria-label="`Próxima etapa: ${nextNode.title}`" @click="playerStore.nextNode()">
          <span class="pill-name">{{ nextNode.title }}</span> <span class="chev" aria-hidden="true">›</span>
        </button>
      </div>
    </div>

    <div class="cols">
      <div class="col-list">
        <CardList @completed="onCardCompleted" />
        <DailyAdvice />
      </div>

      <section class="col-main">
        <PracticeToolbar class="toolbar-desktop" @practice="onPractice" />

        <CardForm v-if="playerStore.editingCardId" :key="playerStore.editingCardId" />
        <CardDetail v-else-if="playerStore.activeExercise" />

        <details v-if="node.id === 'vocalizes'" class="module">
          <summary>Afinador e vocalizes (microfone)</summary>
          <div class="module-body">
            <VocalizePitchModule />
          </div>
        </details>

      </section>
    </div>

    <!-- Barra de prática fixa no mobile: legível com o aparelho no suporte -->
    <div class="mobile-bar">
      <button type="button" class="mb-arrow" aria-label="Exercício anterior" @click="selectRelative(-1)">‹</button>
      <button type="button" class="mb-play" :class="{ on: practicing }" :aria-label="practicing ? 'Pausar prática' : 'Praticar este exercício'" @click="practiceFromBar">
        <span class="mb-time">{{ timerLabel }}</span>
        <span class="mb-txt">
          <strong>{{ practicing ? 'Pausar' : 'Praticar' }}</strong>
          <small>{{ cardPos }} de {{ total }} · {{ playerStore.activeExercise?.name ?? '' }}</small>
        </span>
      </button>
      <button type="button" class="mb-arrow" aria-label="Próximo exercício" @click="selectRelative(1)">›</button>
    </div>
    <UndoToast />
  </main>
</template>

<style scoped>
.stage { flex: 1; min-width: 0; padding: 24px 28px 40px; display: flex; flex-direction: column; gap: 28px; overflow-y: auto; }
.stage-head { display: grid; grid-template-columns: 1fr minmax(0, 600px) 1fr; align-items: center; gap: 16px; }
.head-side { display: flex; min-width: 0; }
.head-side.start { justify-content: flex-start; }
.head-side.end { justify-content: flex-end; }
.title-fade-enter-active, .title-fade-leave-active { transition: opacity .18s ease; }
.title-fade-enter-from, .title-fade-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) { .title-fade-enter-active, .title-fade-leave-active { transition: none; } }
.head-center { min-width: 0; text-align: center; display: flex; flex-direction: column; align-items: center; }
.stage-title { display: flex; align-items: center; justify-content: center; gap: 14px; text-align: left; }
.stage-num {
  width: 56px; height: 56px; flex: none; border-radius: 999px; border: 3px solid var(--accent); background: #17160C; color: var(--accent);
  display: inline-flex; align-items: center; justify-content: center; font-family: var(--font-display); font-weight: 700; font-size: var(--fs-display-sm);
  box-shadow: 0 0 18px rgba(255, 229, 0, .35);
}
h1 { margin-top: 2px; font-family: var(--font-display); font-size: var(--fs-display); font-weight: 700; letter-spacing: -0.03em; line-height: 1.05; color: #fff; text-wrap: balance; }
.progress { width: 100%; max-width: 480px; margin-top: 14px; }
.progress-txt { display: flex; justify-content: space-between; align-items: baseline; font-size: var(--fs-label); color: var(--text-muted); margin-bottom: 6px; }
.progress-txt strong { font-family: var(--font-display); font-size: var(--fs-lead); color: var(--text); font-variant-numeric: tabular-nums; }
.bar { height: 8px; border-radius: 99px; background: var(--line); }
.fill { height: 8px; border-radius: 99px; background: var(--accent); transition: width .4s; }
.fill.full { background: var(--ok); }
.step-pill {
  height: 48px; min-width: 0; max-width: 220px; padding: 0 16px; border-radius: 999px; background: var(--surface-2); border: 1px solid #383E63;
  color: var(--text); display: flex; align-items: center; gap: 8px; font-size: var(--fs-body); font-weight: 500;
}
.step-pill:hover { border-color: var(--accent); }
.pill-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chev { font-size: 22px; flex: none; }
.cols { display: flex; flex-wrap: wrap; gap: 20px; align-items: flex-start; }
.col-list { flex: 1 1 320px; max-width: 380px; display: flex; flex-direction: column; gap: 20px; }
.col-main { flex: 999 1 420px; min-width: 0; display: flex; flex-direction: column; gap: 14px; }
.module { border-radius: 14px; background: var(--surface-1); border: 1px solid var(--line-3); }
.module summary { cursor: pointer; padding: 14px 16px; min-height: 44px; font-weight: 600; color: var(--purple-soft); list-style-position: inside; }
.module-body { padding: 0 12px 12px; }
.toolbar-desktop { position: sticky; top: 0; z-index: 30; }
.mobile-bar { display: none; }

@media (max-width: 900px) {
  .stage { padding: 16px 16px calc(112px + env(safe-area-inset-bottom)); gap: 14px; overflow: visible; }
  .stage-head { grid-template-columns: 1fr; }
  .head-side { display: none; }
  h1 { font-size: var(--fs-display-sm); }
  .stage-title { justify-content: flex-start; }
  .stage-num { width: 48px; height: 48px; font-size: 24px; }
  .progress { max-width: none; }
  .col-list { max-width: none; }
  .toolbar-desktop { position: static; }
  .mobile-bar {
    display: flex; justify-content: space-between; gap: 8px; position: fixed; left: 0; right: 0; bottom: 0; z-index: 40;
    padding: 12px 16px calc(14px + env(safe-area-inset-bottom)); background: var(--surface-0); border-top: 1px solid var(--line);
  }
  .mb-arrow { width: 52px; height: 64px; flex: none; border-radius: 14px; background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text); font-size: 24px; }
  .mb-play {
    flex: 1; min-width: 0; height: 64px; display: flex; align-items: center; gap: 12px; padding: 0 14px; border-radius: 14px; border: 0;
    background: var(--accent); color: var(--surface-0); text-align: left;
  }
  .mb-play.on { background: var(--surface-2); color: var(--accent); box-shadow: inset 0 0 0 2px var(--accent); }
  .mb-time { font-family: var(--font-display); font-weight: 700; font-size: 26px; font-variant-numeric: tabular-nums; flex: none; }
  .mb-txt { min-width: 0; display: flex; flex-direction: column; line-height: 1.2; }
  .mb-txt strong { font-size: var(--fs-title); }
  .mb-txt small { font-size: var(--fs-label); opacity: .85; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* Prática primeiro, lista depois, dica por último (dica vive dentro da coluna da lista) */
  .cols { flex-direction: column; align-items: stretch; }
  .col-main { order: -1; flex: none; }
  .col-list { flex: none; }
}
</style>
