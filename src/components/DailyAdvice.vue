<script setup lang="ts">
import { ref, watch, nextTick } from 'vue'
import { getDailyAdvice } from '@/lib/dailyAdvice'
import { useStreakStore } from '@/stores/streak'
import { useRoutineStore } from '@/stores/routine'
import { usePlayerStore } from '@/stores/player'

/**
 * Dica do dia como popover discreto ao lado do título da etapa.
 * A dica só é buscada quando o usuário abre o popover (economiza cota da IA)
 * e é rebuscada apenas se a etapa mudou desde a última abertura.
 */
const streakStore = useStreakStore()
const routineStore = useRoutineStore()
const playerStore = usePlayerStore()

const advice = ref<string>('Preparando a dica do dia…')
const loading = ref(false)
const open = ref(false)
const fetchedFor = ref<number | null>(null)
const btn = ref<HTMLButtonElement | null>(null)
const pop = ref<HTMLElement | null>(null)
const popId = `advice-pop-${Math.random().toString(36).slice(2, 8)}`

async function fetchAdvice() {
  loading.value = true
  advice.value = 'Preparando a dica do dia…'
  try {
    const node = playerStore.activeNode || null
    const todayCompleted = routineStore.isAllCompleted
    const streak = streakStore.currentStreak

    advice.value = await getDailyAdvice(node, streak, todayCompleted)
  } catch (err) {
    advice.value = 'Aqueça a voz, beba água e vamos começar a prática!'
  } finally {
    loading.value = false
  }
}

/** Posiciona o popover abaixo do botão, preso à viewport (no mobile ocupa a largura útil). */
function place() {
  const b = btn.value?.getBoundingClientRect()
  const p = pop.value
  if (!b || !p) return
  const margin = 12
  const vw = window.innerWidth
  const width = Math.min(340, vw - margin * 2)
  p.style.width = `${width}px`
  const left = Math.min(Math.max(margin, b.left + b.width / 2 - width / 2), vw - width - margin)
  p.style.left = `${left}px`
  p.style.top = `${b.bottom + 8}px`
}

function onToggle(e: Event) {
  open.value = (e as ToggleEvent).newState === 'open'
  if (!open.value) return
  nextTick(place)
  if (fetchedFor.value !== playerStore.activeNodeIndex) {
    fetchedFor.value = playerStore.activeNodeIndex
    fetchAdvice()
  }
}

// Trocar de etapa fecha a dica: o conteúdo antigo não vale mais.
watch(() => playerStore.activeNodeIndex, () => pop.value?.hidePopover?.())
</script>

<template>
  <button
    ref="btn"
    type="button"
    class="advice-btn"
    :class="{ on: open, done: playerStore.activeNode?.completed }"
    :popovertarget="popId"
    aria-label="Dica do dia"
    v-tooltip="'Dica do dia'"
  >
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M9 18h6M10 22h4" /><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.2 1 2V17h6v-.3c0-.8.4-1.5 1-2A7 7 0 0 0 12 2z" />
    </svg>
  </button>
  <div :id="popId" ref="pop" popover class="advice-pop" role="status" @toggle="onToggle">
    <strong class="advice-title" :class="{ done: playerStore.activeNode?.completed }">Dica do dia</strong>
    <p class="advice-body" :class="{ 'is-loading': loading }">{{ advice }}</p>
  </div>
</template>

<style scoped>
.advice-btn {
  width: 36px; height: 36px; flex: none; border-radius: 999px; display: inline-grid; place-items: center;
  background: transparent; border: 1px solid var(--line-2); color: var(--text-muted); cursor: pointer;
  transition: color .15s, border-color .15s, background .15s;
}
.advice-btn:hover, .advice-btn.on { color: var(--accent-ink); border-color: var(--accent-line); background: var(--accent-tint); }
.advice-btn.done:hover, .advice-btn.done.on { color: var(--ok-ink); border-color: var(--ok); background: var(--ok-tint); }
.advice-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

.advice-pop {
  position: fixed; inset: auto; margin: 0; padding: 14px 16px; border-radius: 14px;
  background: var(--surface-2); border: 1px solid var(--line-strong); color: var(--text-soft);
  box-shadow: 0 16px 40px rgba(0, 0, 0, .45); font-size: var(--fs-body); text-align: left;
}
.advice-title { display: block; margin-bottom: 4px; font-size: var(--fs-label); letter-spacing: .06em; text-transform: uppercase; color: var(--accent-ink); }
.advice-title.done { color: var(--ok-ink); }
.advice-body { margin: 0; line-height: 1.5; text-wrap: pretty; }
.advice-body.is-loading { animation: pulse 1.5s infinite; }

@keyframes pulse {
  0%, 100% { opacity: 0.5; }
  50% { opacity: 0.8; }
}
@media (prefers-reduced-motion: reduce) {
  .advice-body.is-loading { animation: none; }
  .advice-btn { transition: none; }
}
</style>
