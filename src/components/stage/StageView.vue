<script setup lang="ts">
import { useCardDone } from '@/composables/useCardDone'
import AnimatedNumber from '@/components/AnimatedNumber.vue'
import { reducedMotion } from '@/composables/useCardStagger'
import { useKeyboardCapture } from '@/composables/useKeyboardCapture'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import gsap from 'gsap'
import { usePlayerStore } from '@/stores/player'
import { useRoutineStore } from '@/stores/routine'
import { useTrailsStore } from '@/stores/trails'
import { useMetronomeStore } from '@/stores/metronome'
import { useVoiceCoach } from '@/composables/useVoiceCoach'
import DailyAdvice from '@/components/DailyAdvice.vue'
import VocalizePitchModule from '@/components/VocalizePitchModule.vue'
import CardList from './CardList.vue'
import LibraryTab from './LibraryTab.vue'
import { useDailySuggestions } from '@/composables/useDailySuggestions'
import CardDetail from './CardDetail.vue'
import CardForm from './CardForm.vue'
import PracticeToolbar from './PracticeToolbar.vue'
import { usePractice } from '@/composables/usePractice'

const props = defineProps<{ shortcutsOpen: boolean }>()
const emit = defineEmits<{ (e: 'update:shortcutsOpen', v: boolean): void }>()

const playerStore = usePlayerStore()
const isCantoTrail = computed(() => useTrailsStore().activeTrail?.instrument === 'canto')
const routineStore = useRoutineStore()
const metronome = useMetronomeStore()
const voiceCoach = useVoiceCoach()
const { practicing, timerLabel, togglePractice } = usePractice()
// Posição entre os cards ativos (arquivados não contam)
const cardPos = computed(() => liveIdx.value.indexOf(playerStore.activeExerciseIndex ?? 0) + 1 || 1)

function practiceFromBar(ev: MouseEvent) {
  togglePractice()
  onPractice(ev)
  // Ao iniciar (não ao pausar), leva o vídeo do card para o topo da tela
  if (practicing.value) {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const video = document.querySelector<HTMLElement>('[data-practice-video]')
    if (video) {
      // O header é sticky e cobre o topo: desconta a altura real dele
      const header = document.querySelector<HTMLElement>('.app-header')
      video.style.scrollMarginTop = `${(header?.offsetHeight ?? 0) + 12}px`
      video.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
    }
  }
}

const node = computed(() => playerStore.activeNode)

// Guias "Rotina" | "Sugestões" do painel (Sugestões inclui a biblioteca, via chips) da etapa (última escolha lembrada)
useDailySuggestions()
const savedTab = localStorage.getItem('stage-tab')
const stageTab = ref<'routine' | 'suggestions'>(savedTab === 'suggestions' || savedTab === 'library' ? 'suggestions' : 'routine')
watch(stageTab, t => localStorage.setItem('stage-tab', t))
const showSuggestions = computed(() => stageTab.value === 'suggestions' && !playerStore.routineEditing)
const nodeIndex = computed(() => playerStore.activeNodeIndex ?? 0)
const nextNode = computed(() => routineStore.nodes[nodeIndex.value + 1] ?? null)
const prevNodeItem = computed(() => routineStore.nodes[nodeIndex.value - 1] ?? null)
// Índices (na lista completa) dos cards não arquivados
const liveIdx = computed(() => (node.value?.exercises ?? []).flatMap((e, i) => (e.archived ? [] : [i])))
const total = computed(() => liveIdx.value.length)
const done = computed(() => node.value?.exercises.filter(e => e.completed && !e.archived).length ?? 0)

// No mobile a lista completa fica recolhida: a trilha segmentada do progresso é a navegação entre cards
// Lista aberta por padrão; navegar pelas setas reabre se estiver recolhida
const listOpen = ref(true)
// `listShown` segue `listOpen`, mas no celular só recolhe depois da animação
const listShown = ref(true)
const listEl = ref<HTMLElement | null>(null)
watch(listOpen, async open => {
  const el = listEl.value
  const animate = el && !reducedMotion() && window.matchMedia?.('(max-width: 900px)').matches
  if (el) gsap.killTweensOf(el)
  if (!animate) { listShown.value = open; return }
  const tween = { duration: 0.3, ease: 'power3.inOut', overflow: 'hidden' }
  const clearProps = 'height,opacity,overflow'
  if (open) {
    listShown.value = true
    await nextTick()
    gsap.fromTo(el, { height: 0, opacity: 0, overflow: 'hidden' }, { ...tween, height: 'auto', opacity: 1, clearProps })
  } else {
    gsap.to(el, { ...tween, height: 0, opacity: 0, onComplete: () => { listShown.value = false; gsap.set(el, { clearProps }) } })
  }
})

// Ao concluir a edição ("Pronto"), volta ao topo da lista para o primeiro exercício aparecer
watch(() => playerStore.routineEditing, async on => {
  const el = listEl.value
  if (on || !el) return
  await nextTick()
  // Desktop: só a lista rola. Celular: quem rola é a página, até o começo da lista
  if (window.matchMedia?.('(min-width: 901px)').matches) el.scrollTo({ top: 0 })
  else el.scrollIntoView({ block: 'start' })
})

// ============ LARGURA DA LISTA (só desktop) ============
// Arrastar a alça (ou setas do teclado) redimensiona a coluna; os cards se reorganizam em grade.
const LIST_MIN = 300
const LIST_MAX = 640
const LIST_DEFAULT = 360
const clampW = (w: number) => Math.round(Math.min(LIST_MAX, Math.max(LIST_MIN, w)))
const listWidth = ref(clampW(Number(localStorage.getItem('stage-list-width')) || LIST_DEFAULT))
const resizing = ref(false)
watch(listWidth, w => localStorage.setItem('stage-list-width', String(w)))
function startResize(e: PointerEvent) {
  const startX = e.clientX
  const startW = listWidth.value
  const el = e.currentTarget as HTMLElement
  el.setPointerCapture(e.pointerId)
  resizing.value = true
  const move = (ev: PointerEvent) => { listWidth.value = clampW(startW + ev.clientX - startX) }
  const up = () => {
    resizing.value = false
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', up)
    el.removeEventListener('pointercancel', up)
  }
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', up)
}
function resizeKey(e: KeyboardEvent) {
  const step = e.shiftKey ? 80 : 24
  const map: Record<string, number> = { ArrowLeft: listWidth.value - step, ArrowRight: listWidth.value + step, Home: LIST_MIN, End: LIST_MAX }
  if (!(e.key in map)) return
  e.preventDefault()
  e.stopPropagation() // não dispara os atalhos globais de setas
  listWidth.value = clampW(map[e.key]!)
}

// ============ MODO DE EDIÇÃO DA ROTINA ============
const locked = computed(() => playerStore.routineEditing && !playerStore.editingCardId)
// Ao entrar no modo: abre a lista (mobile) e rola até ela, para o usuário cair direto no contexto de edição
watch(
  () => playerStore.routineEditing,
  (on) => {
    if (!on) return
    listOpen.value = true
    nextTick(() => {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      document.getElementById('stage-list')?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
    })
  },
)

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

function onCardCompleted(ev: MouseEvent, isActive = true) {
  burst(ev, ['✅', '🌟', '👏', '✨'])
  // Marcar um card que não é o selecionado não deve tirar o usuário do card atual
  if (playerStore.autoAdvance && isActive) {
    const idx = playerStore.activeExerciseIndex ?? 0
    setTimeout(() => {
      const next = node.value?.exercises.findIndex((e, i) => i > idx && !e.completed && !e.archived) ?? -1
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

const doneTap = useCardDone()
function toggleActiveDone() {
  const n = node.value
  const c = playerStore.activeExercise
  if (n && c) doneTap(n.id, c)
}

// ============ ANIMAÇÃO DE NAVEGAÇÃO (↑ / ↓) ============
const stageRef = ref<HTMLElement | null>(null)
function animateNav(dir: number) {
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
    // A cascata dos cards ao trocar de etapa fica no `useCardStagger` das listas
  })
}

// Ao trocar de card (toque, setas ou auto-avanço): rola até o card ativo para orientar o usuário.
// No mobile ele fica centralizado na tela (acima da barra fixa); no desktop, só o mínimo para ficar visível.
watch(
  () => [playerStore.activeNodeIndex, playerStore.activeExerciseIndex],
  () => nextTick(() => {
    const card = stageRef.value?.querySelector('.card.selected')
    // Lista recolhida no mobile: nada a rolar, o detalhe do card continua à vista
    if (!card || !card.getClientRects().length) return
    // Usuário está vendo o vídeo do card: mantém essa visão em vez de pular para a listagem
    const video = document.querySelector<HTMLElement>('[data-practice-video]')
    if (video) {
      const r = video.getBoundingClientRect()
      const headerH = document.querySelector<HTMLElement>('.app-header')?.offsetHeight ?? 0
      if (r.height && r.bottom > headerH + r.height / 2 && r.top < window.innerHeight / 2) return
    }
    const mobile = window.matchMedia('(max-width: 900px)').matches
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    card.scrollIntoView({ block: mobile ? 'center' : 'nearest', behavior: smooth ? 'smooth' : 'auto' })
  }),
)

function selectRelative(delta: number) {
  listOpen.value = true
  const fromNode = playerStore.activeNodeIndex
  const fromCard = playerStore.activeExerciseIndex
  navigate(delta)
  if (playerStore.activeNodeIndex !== fromNode || playerStore.activeExerciseIndex !== fromCard)
    animateNav(Math.sign(delta))
}

function navigate(delta: number) {
  const len = node.value?.exercises.length ?? 0
  let i = (playerStore.activeExerciseIndex ?? 0) + delta
  // Pula arquivados na direção do movimento
  while (i >= 0 && i < len && node.value?.exercises[i]?.archived) i += Math.sign(delta) || 1
  if (i >= 0 && i < len) playerStore.selectCard(i)
  else if (delta > 0 && !playerStore.isLastNode) playerStore.nextNode()
  else if (delta < 0 && !playerStore.isFirstNode) {
    playerStore.prevNode()
    const last = (playerStore.activeNode?.exercises ?? []).reduce((acc, e, i) => (e.archived ? acc : i), 0)
    playerStore.selectCard(Math.max(0, last))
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
const keyboardCapture = useKeyboardCapture()
function onKeydown(e: KeyboardEvent) {
  // Teclado tocando notas no afinador: atalhos globais desativados
  if (keyboardCapture.captured.value) return
  const t = e.target as HTMLElement
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable) return
  if (e.key === 'Escape') {
    if (props.shortcutsOpen) emit('update:shortcutsOpen', false)
    else if (playerStore.editingCardId) playerStore.editingCardId = null
    else if (playerStore.routineEditing) playerStore.routineEditing = false
    return
  }
  // Modo de edição da rotina: só Esc (acima) sai; atalhos de prática ficam pausados
  if (playerStore.routineEditing && !playerStore.editingCardId) return
  // Formulário em tela cheia aberto: atalhos do player ficam pausados
  if (playerStore.editingCardId) return
  if (e.ctrlKey || e.metaKey || e.altKey) return
  switch (e.key.toLowerCase()) {
    case ' ':
      if (t.tagName === 'BUTTON' || t.tagName === 'A') return
      e.preventDefault()
      playerStore.togglePlay()
      break
    case 'arrowup':
      // Seta já usada por outro controle, ou diálogo na frente: não troca de card
      if (e.defaultPrevented || document.querySelector('[role="dialog"][aria-modal="true"]')) return
      e.preventDefault()
      selectRelative(-1)
      break
    case 'arrowdown':
      if (e.defaultPrevented || document.querySelector('[role="dialog"][aria-modal="true"]')) return
      e.preventDefault()
      selectRelative(1)
      break
    case 'c':
      toggleActiveDone()
      break
    case 'e':
      if (playerStore.activeExercise) playerStore.editingCardId = playerStore.activeExercise.id
      break
    case 's':
      // Mesmo botão do Foco: inicia o treino da trilha aberta ou encerra o que está em andamento
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return
      document.querySelector<HTMLButtonElement>('[data-training-toggle]')?.click()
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

/** Etapas onde o afinador faz sentido: 4 (Vocalizes) e 5 (Prática). */
const TUNER_STAGES = ['vocalizes', 'pratica']
</script>

<template>
  <main v-if="node" ref="stageRef" class="stage">
    <div class="stage-head">
      <div class="head-side start">
        <button v-if="prevNodeItem" type="button" class="step-pill prev-pill" :aria-label="`Etapa anterior: ${prevNodeItem.title}`" @click="playerStore.prevNode()">
          <span class="chev" aria-hidden="true">‹</span> <span :key="prevNodeItem.id" class="pill-name hop">{{ prevNodeItem.title }}</span>
        </button>
      </div>
      <Transition name="title-fade" mode="out-in">
      <div :key="node.id" class="head-center">
        <h1 class="stage-title"><span class="stage-num" :class="{ done: node.completed }" aria-hidden="true">{{ nodeIndex + 1 }}</span><span>{{ node.title }}</span><DailyAdvice v-if="!playerStore.routineEditing" /></h1>
        <div class="progress">
          <ol v-if="total" class="segs" :aria-label="`Exercícios da etapa: ${done} de ${total} concluídos`" aria-describedby="progress-tip">
            <template v-for="(ex, i) in node.exercises" :key="ex.id">
            <li v-if="!ex.archived">
              <button
                type="button"
                class="seg"
                :class="{ done: ex.completed, current: playerStore.activeExerciseIndex === i }"
                :aria-current="playerStore.activeExerciseIndex === i ? 'step' : undefined"
                :aria-label="`${i + 1}. ${ex.name}${ex.completed ? ', concluído' : ''}`"
                @click="selectRelative(i - (playerStore.activeExerciseIndex ?? 0))"
              ></button>
            </li>
            </template>
          </ol>
          <span v-if="total" id="progress-tip" role="tooltip" class="progress-tip">{{ done }} de {{ total }} concluídos</span>
        </div>
      </div>
      </Transition>
      <div class="head-side end">
        <button v-if="nextNode" type="button" class="step-pill next-pill" :aria-label="`Próxima etapa: ${nextNode.title}`" @click="playerStore.nextNode()">
          <span :key="nextNode.id" class="pill-name hop">{{ nextNode.title }}</span> <span class="chev" aria-hidden="true">›</span>
        </button>
      </div>
    </div>

    <div class="cols">
      <button type="button" class="list-toggle" :aria-expanded="listOpen" aria-controls="stage-list" @click="listOpen = !listOpen">
        <span><template v-if="listOpen">Recolher exercícios</template><template v-else>Ver todos os exercícios (<AnimatedNumber :value="total" />)</template></span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      <div id="stage-list" class="col-list" ref="listEl" :class="{ open: listShown }" :style="{ '--list-w': `${listWidth}px` }">
        <!-- Abas + cabeçalho da lista num único bloco fixo: um só fundo com blur, os cards passam por baixo.
             O cabeçalho do CardList é teleportado para #list-sticky-head. -->
        <div class="list-sticky">
        <div v-if="!playerStore.routineEditing" class="stage-tabs" role="tablist" aria-label="Conteúdo da etapa">
          <button id="tab-routine" type="button" role="tab" :aria-selected="!showSuggestions" aria-controls="panel-stage" @click="stageTab = 'routine'">Rotina</button>
          <button id="tab-sugg" type="button" role="tab" :aria-selected="showSuggestions" aria-controls="panel-stage" @click="stageTab = 'suggestions'">
            Acervo
          </button>
        </div>
        <div id="list-sticky-head"></div>
        </div>
        <div id="panel-stage" role="tabpanel" :aria-labelledby="showSuggestions ? 'tab-sugg' : 'tab-routine'" class="stage-panel">
          <LibraryTab v-if="showSuggestions" />
          <template v-else>
            <CardList @completed="onCardCompleted" />
          </template>
        </div>
      </div>

      <div
        class="list-resizer"
        :class="{ active: resizing }"
        role="separator"
        tabindex="0"
        aria-orientation="vertical"
        aria-controls="stage-list"
        aria-label="Largura da lista de exercícios"
        :aria-valuemin="LIST_MIN"
        :aria-valuemax="LIST_MAX"
        :aria-valuenow="listWidth"
        v-tooltip="'Arraste para ajustar a largura · duplo clique restaura'"
        @pointerdown.prevent="startResize"
        @keydown="resizeKey"
        @dblclick="listWidth = LIST_DEFAULT"
      ><span class="grip" aria-hidden="true"></span></div>

      <section class="col-main" :class="{ locked }">
        <button
          v-if="locked"
          type="button"
          class="lock-veil"
          aria-label="Sair do modo de edição da rotina"
          @click="playerStore.routineEditing = false"
        ><span class="lock-hint">Editando a rotina · toque aqui ou em Pronto para voltar</span></button>
        <!-- inert: no modo de edição, nada aqui recebe foco por Tab nem leitor de tela -->
        <div class="main-inner" :inert="locked">
        <template v-if="playerStore.editingCardId">
          <PracticeToolbar class="toolbar-desktop" @practice="onPractice" />
          <CardForm :key="playerStore.editingCardId" />
        </template>
        <!-- O CardDetail organiza o palco (toolbar + vídeo) e os painéis reordenáveis, incluindo o afinador -->
        <CardDetail v-else-if="playerStore.activeExercise" :show-tuner="isCantoTrail && TUNER_STAGES.includes(node.id)">
          <template #toolbar="{ section }"><PracticeToolbar class="toolbar-desktop" :section="section" @practice="onPractice" /></template>
          <template #tuner><VocalizePitchModule /></template>
        </CardDetail>
        <PracticeToolbar v-else class="toolbar-desktop" @practice="onPractice" />
        </div>
      </section>
    </div>

    <!-- Barra de prática fixa no mobile: legível com o aparelho no suporte -->
    <div v-if="!playerStore.routineEditing" class="mobile-bar">
      <button type="button" class="mb-arrow" aria-label="Exercício anterior" @click="selectRelative(-1)">‹</button>
      <button type="button" class="mb-play" :class="{ on: practicing, again: !practicing && playerStore.activeExercise?.completed }" :aria-label="practicing ? 'Pausar prática' : 'Praticar este exercício'" @click="practiceFromBar">
        <span class="mb-time">{{ timerLabel }}</span>
        <span class="mb-txt">
          <strong>{{ practicing ? 'Pausar' : playerStore.activeExercise?.completed ? 'Praticar novamente' : 'Praticar' }}</strong>
          <small>{{ cardPos }} de {{ total }}</small>
        </span>
      </button>
      <button type="button" class="mb-check" :class="{ done: playerStore.activeExercise?.completed }" :aria-label="playerStore.activeExercise?.completed ? 'Repetir exercício' : 'Marcar exercício como concluído'" @click="toggleActiveDone">{{ playerStore.activeExercise?.completed ? '+1' : '✓' }}</button>
      <button type="button" class="mb-arrow" aria-label="Próximo exercício" @click="selectRelative(1)">›</button>
    </div>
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
  width: 56px; height: 56px; flex: none; border-radius: 999px; border: 3px solid var(--accent); background: var(--accent-tint); color: var(--accent-ink);
  display: inline-flex; align-items: center; justify-content: center; font-family: var(--font-display); font-weight: 700; font-size: var(--fs-display-sm);
  box-shadow: 0 0 18px color-mix(in srgb, var(--accent) 35%, transparent);
}
.stage-num.done { border-color: var(--ok); background: var(--ok-tint); color: var(--ok-ink); box-shadow: 0 0 18px rgba(34, 197, 94, .35); }
h1 { margin-top: 2px; font-family: var(--font-display); font-size: var(--fs-display); font-weight: 700; letter-spacing: -0.03em; line-height: 1.05; color: var(--text-strong); text-wrap: balance; }
.progress { width: 100%; max-width: 480px; margin-top: 14px; }
.progress { position: relative; }
/* Contagem como tooltip: aparece ao passar o mouse ou focar um segmento */
.progress-tip {
  position: absolute; left: 50%; top: calc(100% + 4px); z-index: 20; transform: translateX(-50%); pointer-events: none; white-space: nowrap;
  padding: 6px 10px; border-radius: 8px; background: var(--surface-1); border: 1px solid var(--line-2); box-shadow: 0 6px 20px rgba(0, 0, 0, .25);
  -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px);
  font-size: var(--fs-label); font-weight: 600; color: var(--text-strong); font-variant-numeric: tabular-nums;
  opacity: 0; visibility: hidden; transition: opacity .14s ease, visibility .14s;
}
.progress:hover .progress-tip, .progress:focus-within .progress-tip { opacity: 1; visibility: visible; }
@media (prefers-reduced-motion: reduce) { .progress-tip { transition: none; } }
.step-pill {
  height: 48px; min-width: 0; max-width: 220px; padding: 0 16px; border-radius: 999px; background: var(--surface-2); border: 1px solid var(--line-strong);
  color: var(--text); display: flex; align-items: center; gap: 8px; font-size: var(--fs-body); font-weight: 500;
}
.step-pill:hover { border-color: var(--text-muted); }
.pill-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chev { font-size: 22px; flex: none; }
.cols { display: flex; flex-wrap: wrap; gap: 20px; align-items: flex-start; }
/* Abas e cabeçalho da lista ficam presos no topo enquanto a lista rola: um bloco só,
   fundo translúcido com blur para os cards não "vazarem" por trás. */
.list-sticky {
  position: sticky; top: 0; z-index: 3; display: flex; flex-direction: column; gap: 10px;
  padding: 0 0 10px;
  background: color-mix(in srgb, var(--bg) 82%, transparent);
  -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--line-3);
}
#list-sticky-head:empty { display: none; }
/* Acervo: busca e "Canais" são blocos separados */
#list-sticky-head:has(.channels) { display: flex; flex-direction: column; gap: 10px; }
.stage-tabs { display: flex; gap: 4px; padding: 4px; border-radius: 12px; background: var(--surface-1); border: 1px solid var(--line-3); }
.stage-tabs button { flex: 1; min-height: 40px; border-radius: 9px; background: transparent; border: 0; color: var(--text-soft); font-weight: 600; font-size: var(--fs-body); display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
.stage-tabs button[aria-selected="true"] { background: var(--accent-tint); color: var(--text-strong); box-shadow: inset 0 0 0 1px var(--accent); }
.stage-panel { display: flex; flex-direction: column; gap: 20px; }
.col-list { scroll-margin-top: 16px; flex: 1 1 320px; max-width: 380px; display: flex; flex-direction: column; gap: 20px; }
.col-main { flex: 999 1 420px; min-width: 0; display: flex; flex-direction: column; gap: 14px; position: relative; }
.main-inner { display: flex; flex-direction: column; gap: 14px; min-width: 0; transition: opacity .2s ease, filter .2s ease; }
/* Modo de edição da rotina: prática esmaecida e travada, para o contexto ficar na lista */
.col-main.locked .main-inner { opacity: .3; filter: blur(2px) saturate(.4); pointer-events: none; user-select: none; }
.lock-veil {
  position: absolute; inset: 0; z-index: 2; display: flex; align-items: flex-start; justify-content: center; padding-top: 120px;
  background: transparent; border: 0; border-radius: 16px; cursor: pointer;
}
.lock-hint {
  padding: 10px 16px; border-radius: 999px; background: var(--surface-2); border: 1px solid var(--accent-line);
  color: var(--text-soft); font-size: var(--fs-label); font-weight: 600;
}
@media (prefers-reduced-motion: reduce) { .main-inner { transition: none; } }
.module { border-radius: 14px; background: var(--surface-1); border: 1px solid var(--line-3); }
.module summary { cursor: pointer; padding: 14px 16px; min-height: 44px; font-weight: 600; color: var(--purple-soft); list-style-position: inside; }
.module-body { padding: 0 12px 12px; }
.mobile-bar { display: none; }
.list-resizer { display: none; }

/* Trilha segmentada + lista recolhível: mobile-first; no desktop a trilha fica mais baixa e a lista volta às duas colunas.
   Não há barra contínua de %: a etapa conclui com 1 card, então nada sugere "complete todos". */
.segs { display: flex; gap: 4px; list-style: none; margin: 0; padding: 0; }
.segs li { flex: 1; min-width: 0; }
.seg { width: 100%; height: 40px; padding: 0; border: 0; background: transparent; display: flex; align-items: center; cursor: pointer; }
.seg::before { content: ''; width: 100%; height: 8px; border-radius: 99px; background: var(--line); transition: background .2s, height .2s; }
.seg.done::before { background: var(--ok); }
.seg.current::before { height: 12px; background: var(--accent); box-shadow: 0 0 10px color-mix(in srgb, var(--accent) 35%, transparent); }
/* Selecionado + concluído: verde em vez de amarelo, destacado pela altura, aro verde e brilho verde. */
.seg.done.current::before { background: var(--ok); box-shadow: 0 0 0 2px var(--surface-0), 0 0 0 3px var(--ok), 0 0 10px rgba(34, 197, 94, .45); }
.seg:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 6px; }
.list-toggle {
  order: 1; min-height: 48px; width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 0 16px;
  border-radius: 14px; background: var(--surface-1); border: 1px solid var(--line-3); color: var(--text-soft); font-size: var(--fs-body); font-weight: 600;
}
.list-toggle svg { transition: transform .2s; }
.list-toggle[aria-expanded='true'] svg { transform: rotate(180deg); }
.col-list:not(.open) { display: none; }
@media (prefers-reduced-motion: reduce) { .seg::before, .list-toggle svg { transition: none; } }
/* Desktop: cabeçalho compacto, mais altura para a prática */
@media (min-width: 901px) {
  .stage { padding-top: 16px; gap: 18px; }
  .stage-title { gap: 12px; }
  .stage-num { width: 44px; height: 44px; border-width: 2px; font-size: 22px; box-shadow: 0 0 12px color-mix(in srgb, var(--accent) 30%, transparent); }
  h1 { font-size: var(--fs-display-sm); }
  .progress { margin-top: 4px; }
  .step-pill { height: 40px; padding: 0 14px; }
}
@media (min-width: 901px) {
  .list-toggle { display: none; }
  .seg { height: 20px; }
  .col-list:not(.open) { display: flex; }
  /* Largura ajustável pela alça; gap das colunas cai porque a alça ocupa o vão */
  .cols { gap: 0; flex-wrap: nowrap; }
  /* Teto duplo: 640px e metade da área, para a prática nunca ficar espremida em telas menores */
  .col-list { flex: 0 0 min(var(--list-w, 360px), 50%); max-width: none; }
  .col-main { flex: 1 1 0; }
  .list-resizer {
    display: flex; justify-content: center; flex: none; width: 20px; align-self: flex-start;
    position: sticky; top: 0; height: calc(100dvh - 64px - 52px);
    cursor: col-resize; touch-action: none; border-radius: 8px; outline: none;
  }
  .list-resizer .grip {
    width: 2px; height: 100%; border-radius: 2px; background: var(--line-3);
    transition: background .15s, width .15s;
  }
  .list-resizer:hover .grip, .list-resizer.active .grip { width: 4px; background: var(--accent); }
  .list-resizer:focus-visible .grip { width: 4px; background: var(--accent); box-shadow: 0 0 0 3px var(--accent-tint); }
  .stage:has(.list-resizer.active) { cursor: col-resize; user-select: none; }

  /* Lista longa rola sozinha: a prática (player) nunca sai de vista */
  .col-list {
    position: sticky; top: 0; align-self: flex-start;
    max-height: calc(100dvh - 64px - 52px); overflow-y: auto; overscroll-behavior: contain;
    padding-right: 4px; scrollbar-gutter: stable;
  }
  /* Palco preso à altura da janela: só a lista e a área de prática rolam */
  .stage { overflow: hidden; min-height: 0; padding-bottom: 24px; }
  .cols { flex: 1; min-height: 0; align-items: stretch; }
  .col-list { position: static; align-self: stretch; max-height: none; min-height: 0; }
  .list-resizer { position: static; align-self: stretch; height: auto; }
  .col-main { min-height: 0; }
  /* Sem scroll: o conteúdo encaixa na altura (o vídeo do CardDetail estica/encolhe).
     overflow auto fica só como rede de segurança para cartões com muitos marcadores/mídias. */
  .main-inner { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; }
  .main-inner::-webkit-scrollbar { display: none; }
}

@media (max-width: 900px) {
  .stage { padding: 16px 16px calc(112px + env(safe-area-inset-bottom)); gap: 14px; overflow: visible; }
  /* Quem rola é o .app-scroll, que já começa abaixo do AppHeader. Opaco e de ponta a ponta: nada aparece por trás */
  .list-sticky { top: -2px; margin-inline: -16px; padding: 8px 16px 10px; background: var(--bg); -webkit-backdrop-filter: none; backdrop-filter: none; }
  .stage-head { grid-template-columns: 1fr; }
  .head-side { display: none; }
  h1 { font-size: var(--fs-display-sm); }
  .stage-title { justify-content: flex-start; }
  .stage-num { width: 48px; height: 48px; font-size: 24px; }
  .progress { max-width: none; }
  .col-list { max-width: none; }
  .mobile-bar {
    display: flex; justify-content: space-between; gap: 8px; position: fixed; left: 0; right: 0; bottom: var(--tabbar-h, 0px); z-index: 40; transition: bottom .25s cubic-bezier(.16, 1, .3, 1);
    padding: 12px 16px calc(14px + env(safe-area-inset-bottom)); background: var(--surface-0); border-top: 1px solid var(--line);
  }
  .mb-arrow { width: 52px; height: 64px; flex: none; border-radius: 14px; background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text); font-size: 24px; }
  .mb-play {
    flex: 1; min-width: 0; height: 64px; display: flex; align-items: center; gap: 12px; padding: 0 14px; border-radius: 14px; border: 0;
    background: var(--accent); color: var(--on-accent); text-align: left;
  }
  .mb-check { width: 52px; height: 64px; flex: none; border-radius: 14px; background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text-muted); font-size: 24px; font-weight: 700; }
  .mb-check.done { background: var(--ok); border-color: var(--ok); color: var(--on-accent); }
  .mb-play.again { background: var(--ok-tint); color: var(--ok-ink); box-shadow: 0 0 0 1px var(--ok) inset; }
  .mb-play.on { background: var(--surface-2); color: var(--accent-ink); box-shadow: inset 0 0 0 2px var(--accent); }
  .mb-time { font-family: var(--font-display); font-weight: 700; font-size: 26px; font-variant-numeric: tabular-nums; flex: none; }
  .mb-txt { min-width: 0; display: flex; flex-direction: column; line-height: 1.2; }
  .mb-txt strong { font-size: var(--fs-title); }
  .mb-txt small { font-size: var(--fs-label); opacity: .85; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* Botão de prática fluido: tempo e texto encolhem com a largura disponível (ex.: Galaxy S23, 360px) */
  .mb-play { container-type: inline-size; justify-content: center; } /* grupo tempo+texto centralizado: sem sobra só à direita */
  .mb-txt strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  @container (max-width: 220px) {
    .mb-time { font-size: clamp(18px, 11cqi, 26px); }
    .mb-txt strong { font-size: clamp(13px, 7.5cqi, 17px); white-space: normal; line-height: 1.1; }
  }
  @media (max-width: 420px) {
    .mobile-bar { gap: 6px; padding-left: 10px; padding-right: 10px; }
    .mb-arrow, .mb-check { width: 42px; }
    .mb-play { gap: 10px; padding: 0 12px; }
  }
  /* Prática primeiro, lista depois (a dica do dia virou popover ao lado do título) */
  .cols { flex-direction: column; align-items: stretch; }
  .col-main { order: -1; flex: none; }
  /* Em edição, a lista vem primeiro e a prática esmaecida desce */
  .col-main.locked { order: 3; }
  .col-list { flex: none; order: 2; }
}
/* Pílulas de etapa: trocam deslizando e a seta aponta a direção ao passar o mouse */
.step-pill { transition: border-color .15s ease, background-color .15s ease, transform .12s ease-out; }
.step-pill:active { transform: scale(.97); }
.step-pill .chev { display: inline-block; transition: transform .2s cubic-bezier(0.16, 1, 0.3, 1); }
.prev-pill:hover .chev, .prev-pill:focus-visible .chev { transform: translateX(-3px); }
.next-pill:hover .chev, .next-pill:focus-visible .chev { transform: translateX(3px); }
/* Ao trocar de etapa só o texto da pílula dá um pulinho (a chave remonta o span) */
.pill-name.hop { animation: pill-hop .42s cubic-bezier(.16, 1, .3, 1); }
@keyframes pill-hop {
  0% { transform: translateY(0); }
  35% { transform: translateY(-4px); }
  100% { transform: translateY(0); }
}
@media (prefers-reduced-motion: reduce) {
  .step-pill .chev, .step-pill:active { transform: none !important; }
  .pill-name.hop { animation: none; }
}
</style>
