<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch } from 'vue'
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

const props = defineProps<{ shortcutsOpen: boolean }>()
const emit = defineEmits<{ (e: 'update:shortcutsOpen', v: boolean): void }>()

const playerStore = usePlayerStore()
const routineStore = useRoutineStore()
const metronome = useMetronomeStore()
const voiceCoach = useVoiceCoach()

const node = computed(() => playerStore.activeNode)
const nodeIndex = computed(() => playerStore.activeNodeIndex ?? 0)
const nextNode = computed(() => routineStore.nodes[nodeIndex.value + 1] ?? null)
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

function selectRelative(delta: number) {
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
  <main v-if="node" class="stage">
    <div class="stage-head">
      <button type="button" class="round prev" aria-label="Etapa anterior" :disabled="playerStore.isFirstNode" @click="playerStore.prevNode()">‹</button>
      <div class="titles">
        <div class="kicker">Etapa {{ nodeIndex + 1 }} · {{ node.time }} · escolha qualquer card para praticar</div>
        <h1>{{ node.title }}</h1>
      </div>
      <div class="progress">
        <div class="progress-txt"><span>{{ done }} de {{ total }} concluídos</span><strong>{{ pct }}%</strong></div>
        <div class="bar"><div class="fill" :class="{ full: pct === 100 }" :style="{ width: pct + '%' }"></div></div>
      </div>
      <button v-if="nextNode" type="button" class="next-pill" :aria-label="`Próxima etapa: ${nextNode.title}`" @click="playerStore.nextNode()">
        <span class="next-name">{{ nextNode.title }}</span> <span class="chev">›</span>
      </button>
    </div>

    <DailyAdvice />

    <div class="cols">
      <CardList class="col-list" @completed="onCardCompleted" />

      <section class="col-main">
        <CardForm v-if="playerStore.editingCardId" :key="playerStore.editingCardId" />
        <CardDetail v-else-if="playerStore.activeExercise" />

        <details v-if="node.id === 'vocalizes'" class="module">
          <summary>Afinador e vocalizes (microfone)</summary>
          <div class="module-body">
            <VocalizePitchModule />
          </div>
        </details>

        <PracticeToolbar class="toolbar-desktop" @practice="onPractice" />
      </section>
    </div>

    <!-- Barra fixa no mobile -->
    <div class="mobile-bar">
      <button type="button" class="mb-arrow" aria-label="Card anterior" @click="selectRelative(-1)">‹</button>
      <button type="button" class="mb-play" @click="playerStore.togglePlay(); onPractice($event)">{{ playerStore.isPlaying ? '❚❚ Pausar' : '▶ Praticar card' }}</button>
      <button type="button" class="mb-arrow" aria-label="Próximo card" @click="selectRelative(1)">›</button>
    </div>
  </main>
</template>

<style scoped>
.stage { flex: 1; min-width: 0; padding: 24px 28px 32px; display: flex; flex-direction: column; gap: 18px; overflow-y: auto; }
.stage-head { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; }
.round { width: 48px; height: 48px; flex: none; border-radius: 999px; background: var(--surface-2); border: 1px solid #383E63; color: var(--text); font-size: 22px; }
.round:disabled { background: #10132A; border-color: var(--line-2); color: #4A5078; }
.titles { flex: 1; min-width: 220px; }
.kicker { font-size: 13px; color: var(--text-muted); }
h1 { margin-top: 2px; font-family: var(--font-display); font-size: 30px; font-weight: 700; color: #fff; }
.progress { flex: none; width: 200px; }
.progress-txt { display: flex; justify-content: space-between; font-size: 13px; color: var(--text-muted); margin-bottom: 6px; }
.progress-txt strong { color: var(--accent); }
.bar { height: 8px; border-radius: 99px; background: var(--line); }
.fill { height: 8px; border-radius: 99px; background: var(--accent); transition: width .4s; }
.fill.full { background: var(--ok); }
.next-pill {
  height: 48px; flex: none; padding: 0 16px 0 18px; border-radius: 999px; background: var(--surface-2); border: 1px solid #383E63;
  color: var(--text); display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 500; max-width: 260px;
}
.next-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chev { font-size: 22px; }
.cols { display: flex; flex-wrap: wrap; gap: 20px; align-items: flex-start; }
.col-list { flex: 1 1 320px; max-width: 380px; }
.col-main { flex: 999 1 420px; min-width: 0; display: flex; flex-direction: column; gap: 14px; }
.module { border-radius: 14px; background: var(--surface-1); border: 1px solid var(--line-3); }
.module summary { cursor: pointer; padding: 14px 16px; min-height: 44px; font-weight: 600; color: var(--purple-soft); list-style-position: inside; }
.module-body { padding: 0 12px 12px; }
.mobile-bar { display: none; }

@media (max-width: 900px) {
  .stage { padding: 16px 16px 96px; gap: 14px; overflow: visible; }
  .prev, .next-pill { display: none; }
  h1 { font-size: 26px; }
  .progress { width: 100%; }
  .col-list { max-width: none; }
  .mobile-bar {
    display: flex; gap: 8px; position: fixed; left: 0; right: 0; bottom: 0; z-index: 40;
    padding: 12px 16px calc(14px + env(safe-area-inset-bottom)); background: var(--surface-0); border-top: 1px solid var(--line);
  }
  .mb-arrow { width: 52px; height: 52px; border-radius: 12px; background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text); font-size: 20px; }
  .mb-play { flex: 1; height: 52px; border-radius: 12px; border: 0; background: var(--accent); color: var(--surface-0); font-weight: 700; font-size: 16px; }
}
</style>
