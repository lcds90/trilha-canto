<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { format } from 'date-fns'
import { useSessionsStore } from '@/stores/sessions'
import { useTrailsStore } from '@/stores/trails'
import { useSessionTracker } from '@/composables/useSessionTracker'
import { timeAfter, validateTimes } from '@/lib/training'

/**
 * Perguntas sobre o treino: iniciar, trocar de trilha ou encerrar um esquecido aberto.
 * Cartão no canto, sem prender o foco: o vídeo e o resto seguem funcionando.
 */
const sessions = useSessionsStore()
const trails = useTrailsStore()
const { forgotten, snooze } = useSessionTracker()

const nameOf = (id: string | undefined) => trails.trails.find((t) => t.id === id)?.name ?? 'treino'
const mode = computed(() => (forgotten.value && sessions.active ? 'forgotten' : sessions.prompt?.kind ?? null))
const trailId = computed(() => sessions.prompt?.trailId)
const marked = computed(() => (trailId.value ? sessions.pendingCards(trailId.value) : []))
const showMarked = ref(false)

const announce = computed(() => {
  if (mode.value === 'forgotten') return `O treino de ${nameOf(sessions.active?.trailId)} ainda está aberto.`
  if (mode.value === 'switch') return `Encerrar ${nameOf(sessions.active?.trailId)} e iniciar ${nameOf(trailId.value)}?`
  return mode.value ? `Iniciar o treino de ${nameOf(trailId.value)}?` : ''
})

// Explicação de primeira vez: some depois da primeira resposta
const HINT_KEY = 'trilha-musical-training-hint:v1'
const firstTime = ref(!localStorage.getItem(HINT_KEY))
function seenHint() {
  firstTime.value = false
  try { localStorage.setItem(HINT_KEY, '1') } catch { /* sem storage, a dica volta a aparecer */ }
}
function onDecline() {
  if (mode.value === 'start') seenHint()
  sessions.declinePrompt()
}

const error = ref('')
const end = ref('')
// Sugere a hora do último card marcado; sem nenhum, a pessoa informa
watch(mode, (m) => {
  error.value = ''
  showMarked.value = false
  const a = sessions.active
  end.value = m === 'forgotten' && a && a.lastActivity > a.realStart ? format(a.lastActivity, 'HH:mm') : ''
}, { immediate: true })

async function run(fn: () => unknown) {
  error.value = ''
  try { await fn() } catch (e) { error.value = e instanceof Error ? e.message : 'Não foi possível concluir.' }
}

const onStart = () => run(() => {
  const id = trailId.value
  if (!id) return
  trails.activate(id)
  sessions.start(id)
  seenHint()
})
const onSwitch = () => run(async () => {
  const id = trailId.value
  if (!id) return
  trails.activate(id)
  await sessions.switchTo(id)
})
const onFinish = () => run(async () => {
  const a = sessions.active
  if (!a) return
  if (!end.value) { error.value = 'Informe a hora em que terminou.'; return }
  const start = new Date(a.realStart)
  const at = timeAfter(start, end.value)
  const invalid = validateTimes(start, at, new Date())
  if (invalid) { error.value = invalid; return }
  await sessions.finish(at.getTime())
})
</script>

<template>
  <!-- A região viva fica sempre montada: é o que faz o leitor de tela anunciar a pergunta -->
  <p class="sr-only" aria-live="polite">{{ announce }}</p>
  <Transition name="prompt">
    <section v-if="mode" class="tp" role="region" aria-label="Treino">
      <template v-if="mode === 'forgotten'">
        <p class="q">O treino de {{ nameOf(sessions.active?.trailId) }} ainda está aberto. A que horas terminou?</p>
        <input v-model="end" class="time" type="time" aria-label="Hora de término" />
        <div class="actions">
          <button type="button" class="btn primary" @click="onFinish">Encerrar treino</button>
          <button type="button" class="btn" @click="snooze">Ainda estou treinando</button>
        </div>
      </template>
      <template v-else-if="mode === 'switch'">
        <p class="q">Encerrar {{ nameOf(sessions.active?.trailId) }} e iniciar {{ nameOf(trailId) }}?</p>
        <div class="actions">
          <button type="button" class="btn primary" @click="onSwitch">Encerrar e iniciar</button>
          <button type="button" class="btn" @click="sessions.declinePrompt()">Agora não</button>
        </div>
      </template>
      <template v-else>
        <p class="q">Iniciar o treino de {{ nameOf(trailId) }}?</p>
        <p v-if="firstTime" class="hint">Marcar um exercício não liga o relógio. Inicie para contar o tempo e toque em "Encerrar treino" no fim.</p>
        <button type="button" class="link" :aria-expanded="showMarked" @click="showMarked = !showMarked">Ver o que marquei ({{ marked.length }})</button>
        <ul v-if="showMarked" class="marked">
          <li v-for="c in marked" :key="c.cardId">{{ c.name }}<span v-if="c.times > 1"> ×{{ c.times }}</span></li>
        </ul>
        <div class="actions">
          <button type="button" class="btn primary" @click="onStart">Iniciar treino</button>
          <button type="button" class="btn ghost" @click="onDecline">Agora não</button>
        </div>
      </template>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
    </section>
  </Transition>
</template>

<style scoped>
.tp {
  position: fixed; right: 16px; top: calc(72px + env(safe-area-inset-top)); z-index: 310;
  width: min(400px, calc(100vw - 32px)); padding: 16px; border-radius: 16px; display: flex; flex-direction: column; gap: 12px;
  background: var(--surface-1); border: 1px solid var(--line-2); box-shadow: var(--shadow-pop); color: var(--text);
}
.hint { margin: 0; font-size: var(--fs-label); color: var(--text-muted); text-wrap: pretty; }
.q { margin: 0; font-size: var(--fs-body); font-weight: 600; }
.marked { margin: 0; padding: 0 0 0 18px; max-height: 30dvh; overflow-y: auto; font-size: var(--fs-label); color: var(--text-soft); }
.time { align-self: flex-start; min-height: 40px; padding: 0 10px; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--surface-2); color: var(--text); font: inherit; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; }
.btn { min-height: 40px; padding: 0 16px; border-radius: 999px; border: 1px solid var(--line-2); background: var(--surface-2); color: var(--text); font: inherit; font-size: var(--fs-label); font-weight: 500; cursor: pointer; }
.btn.primary { background: var(--accent); color: var(--on-accent); border-color: transparent; font-weight: 700; }
.btn.ghost { background: transparent; color: var(--text-muted); }
.btn:focus-visible, .time:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.link { align-self: flex-start; min-height: 40px; margin: -8px 0; padding: 0; border: 0; background: transparent; color: var(--text-soft); font: inherit; font-size: var(--fs-label); font-weight: 600; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.link:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.err { margin: 0; color: var(--danger); font-size: var(--fs-label); }
.prompt-enter-active, .prompt-leave-active { transition: opacity .2s ease-out, transform .25s cubic-bezier(.16, 1, .3, 1); }
.prompt-enter-from, .prompt-leave-to { opacity: 0; transform: translateY(-12px); }
/* No topo: embaixo ficam os botões de marcar, o Praticar e o metrônomo */
@media (max-width: 900px) { .tp { right: 12px; width: calc(100vw - 24px); top: calc(8px + env(safe-area-inset-top)); } }
.sr-only { position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@media (prefers-reduced-motion: reduce) { .prompt-enter-active, .prompt-leave-active { transition: opacity .15s; } }
</style>
