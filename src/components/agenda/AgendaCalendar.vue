<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { VueCal } from 'vue-cal'
import 'vue-cal/style'
import gsap from 'gsap'
import type { AgendaEvent } from '@/types'
import { agendaOf, fromVueCalChange, toVueCalEvent } from '@/lib/agendaAdapter'
import AgendaEventCard from './AgendaEventCard.vue'

/**
 * Grade da agenda (vue-cal v5). Único componente, junto com agendaAdapter.ts, que conhece a vue-cal.
 * Animações GSAP: entrada em cascata ao carregar uma janela, escala ao criar, pulso verde ao concluir
 * e saída (`animateOut`) antes de remover. Com prefers-reduced-motion só há fades.
 */
const props = withDefaults(defineProps<{
  events: AgendaEvent[]
  view: 'day' | 'week' | 'month'
  date: Date
  /** Estado da sessão por `calendarId::id` do evento. */
  statusById?: Record<string, 'done' | 'missed'>
  /** Desabilita criar/mover (offline). */
  readonly?: boolean
}>(), { statusById: () => ({}), readonly: false })

const emit = defineEmits<{
  (e: 'range', from: Date, to: Date): void
  (e: 'create', start: Date, end: Date): void
  (e: 'move', ev: AgendaEvent, start: Date, end: Date): void
  (e: 'open', ev: AgendaEvent): void
}>()

const root = ref<HTMLElement | null>(null)
const cal = ref<{ view?: { scrollToTime: (m: number) => void } } | null>(null)
const now = ref(new Date())
const reduce = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
let ctx: gsap.Context | null = null
let clock: ReturnType<typeof setInterval> | undefined

// Eventos mantidos na grade enquanto a exclusão é confirmada e a saída anima
const leaving = ref<Map<string, AgendaEvent>>(new Map())
const vcEvents = computed(() => {
  const inProps = new Set(props.events.map(key))
  const extra = [...leaving.value].filter(([id]) => !inProps.has(id)).map(([, e]) => e)
  return [...props.events, ...extra].map(toVueCalEvent)
})
const editable = computed(() => (props.readonly ? false : { drag: true, resize: true, create: true, delete: false }))
const key = (e: AgendaEvent) => `${e.calendarId}::${e.id}`
const sig = (e: AgendaEvent) => `${e.calendarId}|${e.title}|${e.start.getTime()}`

function cardEl(id: string): HTMLElement | null {
  return root.value?.querySelector<HTMLElement>(`.ag-card[data-ev-id="${CSS.escape(id)}"]`)?.closest<HTMLElement>('.vuecal__event') ?? null
}

// --- Animações -------------------------------------------------------------
let rangeKey = ''
let animatedKey = ''
let known = new Map<string, string>() // id -> assinatura
let doneIds = new Set<string>()

function staggerIn(els: HTMLElement[]) {
  if (!els.length) return
  ctx?.add(() => {
    gsap.from(els, reduce
      ? { opacity: 0, duration: 0.25, stagger: 0.02, clearProps: 'opacity' }
      : { opacity: 0, y: 8, duration: 0.35, stagger: 0.03, ease: 'power2.out', clearProps: 'opacity,transform' })
  })
}
function scaleIn(el: HTMLElement) {
  ctx?.add(() => {
    gsap.from(el, reduce
      ? { opacity: 0, duration: 0.25, clearProps: 'opacity' }
      : { opacity: 0, scale: 0.9, duration: 0.3, ease: 'back.out(1.6)', clearProps: 'opacity,transform' })
  })
}
function pulse(el: HTMLElement) {
  const card = el.querySelector<HTMLElement>('.ag-card') ?? el
  ctx?.add(() => {
    gsap.fromTo(card,
      { boxShadow: '0 0 0 0 rgba(34,197,94,0.75)' },
      { boxShadow: reduce ? '0 0 0 0 rgba(34,197,94,0)' : '0 0 0 14px rgba(34,197,94,0)', duration: reduce ? 0.2 : 0.7, ease: 'power2.out', clearProps: 'boxShadow' })
  })
}

/** Segura o evento na grade (mesmo após a remoção otimista) até `release` decidir. */
function hold(ev: AgendaEvent) {
  leaving.value = new Map(leaving.value).set(key(ev), ev)
}
/** ok: fade + escala e depois solta; falha: limpa o estilo e solta (a store já restaurou o evento). */
function release(ev: AgendaEvent, ok: boolean): Promise<void> {
  const id = key(ev)
  const drop = () => { const m = new Map(leaving.value); m.delete(id); leaving.value = m }
  const el = cardEl(id)
  if (!ok || !el || !ctx) {
    if (el) gsap.set(el, { clearProps: 'opacity,transform' })
    drop()
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    ctx!.add(() => {
      gsap.to(el, { opacity: 0, scale: reduce ? 1 : 0.9, duration: 0.2, ease: 'power1.in', onComplete: () => { drop(); resolve() } })
    })
  })
}
defineExpose({ hold, release })

async function syncAnimations() {
  await nextTick()
  await nextTick()
  const next = new Map(props.events.map((e) => [key(e), sig(e)]))
  const doneNow = new Set(Object.entries(props.statusById).filter(([, s]) => s === 'done').map(([k]) => k))
  const firstOfWindow = animatedKey !== rangeKey && next.size > 0
  if (firstOfWindow) {
    animatedKey = rangeKey
    staggerIn([...next.keys()].map(cardEl).filter((x): x is HTMLElement => !!x))
  } else {
    const removedSigs = new Set([...known].filter(([id]) => !next.has(id)).map(([, s]) => s))
    for (const [id, s] of next) {
      if (known.has(id) || removedSigs.has(s)) continue // novo de verdade (tmp- vira id real não conta)
      const el = cardEl(id)
      if (el && known.size) scaleIn(el)
    }
  }
  for (const id of doneNow) {
    if (!doneIds.has(id) && known.has(id)) {
      const el = cardEl(id)
      if (el) pulse(el)
    }
  }
  known = next
  doneIds = doneNow
}
watch(() => [props.events, props.statusById], () => { void syncAnimations() }, { deep: false })

// --- vue-cal -----------------------------------------------------------------
function onRange(v: { start: Date; end: Date; extendedStart?: Date; extendedEnd?: Date }) {
  const from = v.extendedStart ?? v.start
  const to = v.extendedEnd ?? v.end
  rangeKey = `${from.getTime()}|${to.getTime()}|${props.view}`
  emit('range', from, to)
  void syncAnimations()
}
function onReady({ view }: { view: { start: Date; end: Date; extendedStart?: Date; extendedEnd?: Date } }) {
  onRange(view)
  scrollToMorning()
}

// Dia e semana abrem nas 07:00. Escondida (Relógio ou lista) a grade não rola, então repete quando volta a aparecer.
let scrollTimer: ReturnType<typeof setTimeout> | undefined
let resize: ResizeObserver | undefined
function scrollToMorning() {
  if (scrollTimer) clearTimeout(scrollTimer)
  // espera a transição de visão da vue-cal terminar
  scrollTimer = setTimeout(() => { if (props.view !== 'month') cal.value?.view?.scrollToTime(7 * 60) }, 320)
}
watch(() => props.view, scrollToMorning)

/** Evento (Date da vue-cal) -> AgendaEvent original. */
interface Raw { start?: unknown; end?: unknown; agenda?: AgendaEvent }
function onEventClick({ event }: { event: Raw }) {
  const ag = agendaOf(event)
  if (ag) emit('open', ag)
}
function onDrop({ event }: { event: Raw }) {
  const ag = agendaOf(event)
  if (ag?.editable && !props.readonly) {
    const { start, end } = fromVueCalChange(event, ag)
    if (start.getTime() !== ag.start.getTime() || end.getTime() !== ag.end.getTime()) emit('move', ag, start, end)
  }
  return false // quem aplica a mudança é a store (props.events)
}
function onResizeEnd({ event }: { event: Raw }) {
  onDrop({ event })
  return false
}
// O clique que sucede um arrasto de criação não pode sobrescrever o intervalo arrastado
let suppressClick = false
let suppressTimer: ReturnType<typeof setTimeout> | undefined
function onCreate({ event, resolve }: { event: Raw; resolve: (v: boolean) => void }) {
  resolve(false)
  suppressClick = true
  if (suppressTimer) clearTimeout(suppressTimer)
  suppressTimer = setTimeout(() => { suppressClick = false }, 300)
  if (props.readonly) return
  const { start, end } = fromVueCalChange(event, { start: new Date(), end: new Date(Date.now() + 1800000) } as AgendaEvent)
  emit('create', start, end)
}
function onCellClick({ cell, cursor, e }: { cell: { start: Date }; cursor?: { date: Date }; e: Event }) {
  if (suppressClick || props.readonly || (e.target as HTMLElement | null)?.closest('.vuecal__event')) return
  let start: Date
  if (props.view === 'month' || !cursor?.date) {
    start = new Date(cell.start)
    start.setHours(9, 0, 0, 0)
  } else {
    start = new Date(cursor.date)
    start.setMinutes(Math.floor(start.getMinutes() / 15) * 15, 0, 0)
  }
  emit('create', start, new Date(start.getTime() + 30 * 60000))
}

onMounted(() => {
  ctx = gsap.context(() => {}, root.value ?? undefined)
  clock = setInterval(() => { now.value = new Date() }, 30000)
  if (typeof ResizeObserver !== 'undefined' && root.value) {
    let hidden = true
    resize = new ResizeObserver(([entry]) => {
      const nowHidden = !entry?.contentRect.height
      if (hidden && !nowHidden) scrollToMorning()
      hidden = nowHidden
    })
    resize.observe(root.value)
  }
})
onBeforeUnmount(() => {
  if (clock) clearInterval(clock)
  if (suppressTimer) clearTimeout(suppressTimer)
  if (scrollTimer) clearTimeout(scrollTimer)
  resize?.disconnect()
  ctx?.revert()
  ctx = null
})
</script>

<template>
  <div ref="root" class="ag-cal" :class="`v-${view}`">
    <VueCal
      ref="cal"
      locale="pt-br"
      :views="['day', 'week', 'month']"
      :view="view"
      :view-date="date"
      :selected-date="date"
      :events="vcEvents"
      :editable-events="editable"
      :snap-to-interval="15"
      :time-step="60"
      :time-cell-height="56"
      :events-on-month-view="true"
      :click-to-navigate="false"
      :title-bar="false"
      :views-bar="false"
      :today-button="false"
      :current-time-label="false"
      :event-create-min-drag="8"
      @ready="onReady"
      @view-change="onRange"
      @cell-click="onCellClick"
      @event-click="onEventClick"
      @event-dblclick="() => {}"
      @event-drop="onDrop"
      @event-resize-end="onResizeEnd"
      @event-create="onCreate"
    >
      <template #event="{ event }">
        <AgendaEventCard
          v-if="agendaOf(event)"
          :event="agendaOf(event)!"
          :status="statusById[`${agendaOf(event)!.calendarId}::${agendaOf(event)!.id}`] ?? null"
          :now="now"
          :compact="view === 'month'"
          tabindex="0"
          @keydown.enter.prevent="onEventClick({ event })"
          @keydown.space.prevent.stop="onEventClick({ event })"
        />
      </template>
    </VueCal>
  </div>
</template>

<style scoped>
.ag-cal { flex: 1; min-height: 0; display: flex; flex-direction: column; position: relative; }
.ag-cal :deep(.vuecal) {
  flex: 1; min-height: 0; height: 100%;
  --vuecal-primary-color: var(--accent-ink);
  --vuecal-secondary-color: transparent;
  --vuecal-base-color: var(--text);
  --vuecal-contrast-color: var(--bg);
  --vuecal-border-color: var(--line-strong);
  --vuecal-header-color: var(--text-muted);
  --vuecal-event-color: var(--text);
  --vuecal-event-border-color: transparent;
  --vuecal-border-radius: 14px;
  --vuecal-transition-duration: .28s;
  background: color-mix(in srgb, var(--surface-1) 78%, transparent);
  border: 1px solid var(--line); border-radius: 14px; color: var(--text); font-family: inherit;
  backdrop-filter: blur(10px); overflow: hidden;
}
.ag-cal :deep(.vuecal__header), .ag-cal :deep(.vuecal__weekdays-headings) { background: transparent; color: var(--text-muted); border-color: var(--line); }
.ag-cal :deep(.vuecal__weekday) { font-size: var(--fs-label); font-weight: 600; letter-spacing: .02em; color: var(--text-muted); }
.ag-cal :deep(.vuecal__weekday-day:first-letter) { text-transform: uppercase; }
.ag-cal :deep(.vuecal__weekday-date), .ag-cal :deep(.vuecal__cell-date) { background: transparent !important; }
.ag-cal :deep(.vuecal__cell--today:before) { background-color: color-mix(in srgb, var(--accent) 7%, transparent) !important; }
.ag-cal :deep(.vuecal__weekday--today .vuecal__weekday-date), .ag-cal :deep(.vuecal__cell--today .vuecal__cell-date) { background: var(--accent) !important; color: var(--on-accent) !important; border-radius: 999px; }
.ag-cal :deep(.vuecal__weekday--today) { color: var(--accent-ink); }
.ag-cal :deep(.vuecal__cell), .ag-cal :deep(.vuecal__time-cell), .ag-cal :deep(.vuecal__scrollable), .ag-cal :deep(.vuecal__body) { background: transparent; color: var(--text); }
.ag-cal :deep(.vuecal__cell--today) { background: color-mix(in srgb, var(--accent) 6%, transparent); }
.ag-cal :deep(.vuecal__cell--out-of-range), .ag-cal :deep(.vuecal__cell--disabled) { color: var(--text-dim); opacity: .6; }
.ag-cal :deep(.vuecal__cell-date) { color: var(--text-muted); font-weight: 600; }
.ag-cal :deep(.vuecal__cell--today .vuecal__cell-date) { color: var(--accent-ink); }
.ag-cal :deep(.vuecal__time-cell) { color: var(--text-dim); font-size: var(--fs-caption); font-variant-numeric: tabular-nums; }
.ag-cal :deep(.vuecal__now-line) { color: var(--accent); }
.ag-cal :deep(.vuecal__cell--selected:before) { background-color: color-mix(in srgb, var(--text-muted) 12%, transparent); }
.ag-cal :deep(.vuecal__event) { background: transparent; border: 0; padding: 0; color: inherit; border-radius: 8px; }
.ag-cal :deep(.vuecal__event-details) { height: 100%; width: 100%; padding: 0; }
.ag-cal :deep(.vuecal__event--dragging) { opacity: .85; box-shadow: 0 10px 28px rgb(0 0 0 / .4); }
.ag-cal :deep(.vuecal__event--dragging-ghost) { opacity: .35; }
.ag-cal :deep(.vuecal__event-resizer) { height: 8px; cursor: ns-resize; }
/* No Dia há uma coluna só: destacar "hoje" pintaria a grade inteira (a linha do agora já diz) */
.ag-cal.v-day :deep(.vuecal__cell--today), .ag-cal.v-day :deep(.vuecal__cell--selected) { background: transparent; }
.ag-cal.v-day :deep(.vuecal__cell--today:before), .ag-cal.v-day :deep(.vuecal__cell--selected:before) { background-color: transparent !important; }
.ag-cal.v-month :deep(.vuecal__event) { position: relative; margin-bottom: 2px; }
@media (max-width: 768px) { .ag-cal :deep(.vuecal) { border-radius: 10px; } }
@media (prefers-reduced-motion: reduce) { .ag-cal :deep(*) { --vuecal-transition-duration: .01s; } }
</style>
