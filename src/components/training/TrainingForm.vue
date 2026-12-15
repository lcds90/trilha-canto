<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { format, isToday } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import type { AgendaEvent, LoggedCard, SessionRecord } from '@/types'
import { useSessionsStore } from '@/stores/sessions'
import { useTrailsStore } from '@/stores/trails'
import { trapTab } from '@/composables/useFocusTrap'
import { useUndo } from '@/composables/useUndo'
import { timeAfter } from '@/lib/training'

/** Registrar um treino que já aconteceu ou corrigir o registrado: horas e exercícios feitos. */
const props = defineProps<{ event: AgendaEvent; record?: SessionRecord }>()
const emit = defineEmits<{ (e: 'close'): void }>()
const sessions = useSessionsStore()
const trails = useTrailsStore()

const trailId = props.record?.trailId ?? props.event.trailId!
const base = props.record?.realStart ? new Date(props.record.realStart) : props.event.start
const now = new Date()
const start = ref(format(base, 'HH:mm'))
const end = ref(format(props.record?.realEnd ?? Math.min(props.event.end.getTime(), now.getTime()), 'HH:mm'))

const nodes = trails.trails.find((t) => t.id === trailId)?.nodes ?? []
const inTrail: LoggedCard[] = nodes.flatMap((n) => n.exercises.map((c) => ({ nodeId: n.id, cardId: c.id, name: c.name, stage: n.title, times: 1 })))
// Registros antigos só têm os ids dos cards
const given: LoggedCard[] = props.record
  ? props.record.cards ?? inTrail.filter((c) => props.record!.cardIds.includes(c.cardId))
  : isToday(base) ? sessions.pendingCards(trailId) : []
const known = new Map(given.map((c) => [c.cardId, c]))
// O que foi feito e saiu da trilha depois continua na lista
const options = [...inTrail.map((c) => known.get(c.cardId) ?? c), ...given.filter((c) => !inTrail.some((t) => t.cardId === c.cardId))]
const checked = ref(new Set(known.keys()))
const stages = computed(() => {
  const out = new Map<string, LoggedCard[]>()
  for (const c of options) out.set(c.stage, [...(out.get(c.stage) ?? []), c])
  return [...out]
})
function toggle(id: string) {
  const next = new Set(checked.value)
  if (!next.delete(id)) next.add(id)
  checked.value = next
}

const error = ref('')
const busy = ref(false)
const confirming = ref(false)
async function run(fn: () => Promise<unknown>) {
  if (busy.value) return
  error.value = ''
  busy.value = true
  try {
    await fn()
    emit('close')
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Não foi possível salvar o treino.'
  } finally {
    busy.value = false
  }
}
const stageOn = (cards: LoggedCard[]) => cards.filter((c) => checked.value.has(c.cardId)).length
function toggleStage(cards: LoggedCard[]) {
  const all = stageOn(cards) === cards.length
  const next = new Set(checked.value)
  for (const c of cards) {
    if (all) next.delete(c.cardId)
    else next.add(c.cardId)
  }
  checked.value = next
}

// Toque fora só fecha se nada mudou: um esbarrão não pode apagar o que foi preenchido
const snapshot = () => [start.value, end.value, ...[...checked.value].sort()].join('|')
const initial = snapshot()
function onBackdrop() {
  if (snapshot() === initial) emit('close')
}

function onSubmit() {
  if (!start.value || !end.value) { error.value = 'Informe o início e o fim.'; return }
  const [h, m] = start.value.split(':').map(Number)
  const from = new Date(base)
  from.setHours(h!, m!, 0, 0)
  const times = { start: from, end: timeAfter(from, end.value), cards: options.filter((c) => checked.value.has(c.cardId)) }
  void run(() => props.record
    ? sessions.editTraining(props.record.id, times)
    : sessions.registerTraining({ trailId, eventId: props.event.id, planned: { start: props.event.start, end: props.event.end }, ...times }))
}
let armedAt = 0
function onDelete() {
  if (!confirming.value) { confirming.value = true; armedAt = Date.now(); return }
  if (Date.now() - armedAt < 500) return // duplo toque não confirma
  void run(async () => {
    await sessions.deleteTraining(props.record!.id)
    useUndo().notify('Treino excluído')
  })
}

const dialog = ref<HTMLElement | null>(null)
function onKey(e: KeyboardEvent) {
  e.stopPropagation() // nenhuma tecla chega aos atalhos globais
  if (e.key === 'Escape') { e.preventDefault(); emit('close') }
  trapTab(e, dialog.value)
}
onMounted(() => { window.addEventListener('keydown', onKey, true); dialog.value?.querySelector('input')?.focus() })
onUnmounted(() => window.removeEventListener('keydown', onKey, true))
</script>

<template>
  <Teleport to="body">
    <div class="tf-back" @click.self="onBackdrop">
      <form ref="dialog" class="tf" role="dialog" aria-modal="true" aria-labelledby="tf-t" novalidate @submit.prevent="onSubmit">
        <h3 id="tf-t">{{ record ? 'Corrigir treino' : 'Registrar treino' }}</h3>
        <p class="tf-day">{{ event.title }} · {{ format(base, "d 'de' MMMM", { locale: ptBR }) }}</p>
        <div class="tf-times">
          <label>Início <input v-model="start" type="time" required /></label>
          <label>Fim <input v-model="end" type="time" required /></label>
        </div>
        <div class="tf-list">
          <p v-if="!stages.length" class="tf-none">Esta trilha não tem exercícios.</p>
          <fieldset v-for="[stage, cards] in stages" :key="stage">
            <legend>{{ stage }}</legend>
            <button type="button" class="tf-all" :aria-label="`${stageOn(cards) === cards.length ? 'Desmarcar' : 'Marcar'} todos de ${stage}`" @click="toggleStage(cards)">{{ stageOn(cards) === cards.length ? 'Desmarcar etapa' : 'Marcar etapa' }} · {{ stageOn(cards) }}/{{ cards.length }}</button>
            <label v-for="c in cards" :key="c.cardId">
              <input type="checkbox" :checked="checked.has(c.cardId)" @change="toggle(c.cardId)" />
              {{ c.name }}<small v-if="c.times > 1">×{{ c.times }}</small>
            </label>
          </fieldset>
        </div>
        <p v-if="error" class="tf-err" role="alert">{{ error }}</p>
        <div class="tf-actions">
          <button v-if="record" type="button" class="tf-btn danger" :disabled="busy" @click="onDelete">{{ confirming ? 'Confirmar exclusão' : 'Excluir treino' }}</button>
          <button type="button" class="tf-btn" @click="emit('close')">Cancelar</button>
          <button type="submit" class="tf-btn primary" :disabled="busy">{{ record ? 'Salvar' : 'Registrar treino' }}</button>
        </div>
      </form>
    </div>
  </Teleport>
</template>

<style scoped>
.tf-back { position: fixed; inset: 0; z-index: 1210; display: grid; place-items: center; padding: 16px; background: var(--scrim); }
.tf { width: min(440px, 100%); max-height: 85dvh; display: flex; flex-direction: column; gap: 12px; padding: 22px; border-radius: 16px; background: var(--surface-1); border: 1px solid var(--line-2); box-shadow: var(--shadow-pop); color: var(--text); }
h3 { margin: 0; font-family: var(--font-display); font-size: var(--fs-title-lg); font-weight: 600; color: var(--text-strong); }
.tf-day, .tf-none { margin: 0; color: var(--text-muted); font-size: var(--fs-label); }
.tf-times { display: flex; flex-wrap: wrap; gap: 12px; }
.tf-times label { display: flex; align-items: center; gap: 8px; font-size: var(--fs-label); color: var(--text-muted); }
.tf-times input { min-height: 40px; padding: 0 10px; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--surface-2); color: var(--text); font: inherit; font-size: 16px; }
.tf-list { flex: 1; min-height: 80px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; }
fieldset { margin: 0; padding: 0; border: 0; }
legend { padding: 0 0 4px; font-size: var(--fs-caption); font-weight: 600; color: var(--text-muted); }
fieldset label { display: flex; align-items: center; gap: 10px; min-height: 40px; overflow-wrap: anywhere; cursor: pointer; font-size: var(--fs-body); }
fieldset input { flex: none; width: 18px; height: 18px; accent-color: var(--text-strong); }
small { color: var(--text-muted); }
.tf-all { min-height: 40px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--line-2); background: transparent; color: var(--text-soft); font: inherit; font-size: var(--fs-caption); font-weight: 600; cursor: pointer; }
.tf-all:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.tf-err { margin: 0; color: var(--danger); font-size: var(--fs-label); }
.tf-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 10px; }
.tf-btn { min-height: 44px; padding: 0 18px; border-radius: 10px; border: 1px solid var(--line-strong); background: transparent; color: var(--text); font: inherit; font-weight: 600; cursor: pointer; }
.tf-btn.primary { background: var(--accent); border-color: var(--accent); color: var(--on-accent); font-weight: 700; }
.tf-btn.danger { margin-right: auto; color: var(--danger); }
.tf-btn:disabled { opacity: 0.6; cursor: default; }
.tf-btn:focus-visible, input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
@media (max-width: 768px) { .tf-back { place-items: end stretch; padding: 0; } .tf { width: 100%; border-radius: 16px 16px 0 0; padding-bottom: calc(18px + env(safe-area-inset-bottom)); } .tf-btn.danger { order: 1; flex-basis: 100%; margin: 0; } .tf-btn:not(.danger) { flex: 1; } }
</style>
