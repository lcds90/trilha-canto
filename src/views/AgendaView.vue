<script setup lang="ts">
import { linkBlock } from '@/lib/trailLink'
import { eventIdOf } from '@/lib/training'
import { computed, onBeforeUnmount, ref, watch, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  addDays, addMonths, addWeeks, addMinutes, endOfWeek, format, isSameMonth, isSameYear, parseISO, startOfWeek, isValid, subDays,
} from 'date-fns'
import { ptBR } from 'date-fns/locale'
import type { AgendaEvent, SessionRecord } from '@/types'
import type { SlotScope } from '@/lib/calendarApi'
import { useCalendarStore } from '@/stores/calendar'
import { useSessionsStore } from '@/stores/sessions'
import { useUndo } from '@/composables/useUndo'
import AgendaCalendar from '@/components/agenda/AgendaCalendar.vue'
import AgendaClock from '@/components/agenda/AgendaClock.vue'
import SlotForm from '@/components/agenda/SlotForm.vue'
import LogoFigure from '@/components/LogoFigure.vue'
import RecurrenceScopeDialog from '@/components/agenda/RecurrenceScopeDialog.vue'
import AgendaList from '@/components/agenda/AgendaList.vue'
import { useTrailsStore } from '@/stores/trails'
import { addSong, repertoireStage, toggleSong } from '@/lib/repertoire'
import { useAppPrefs } from '@/composables/useAppPrefs'
import EventDetail from '@/components/agenda/EventDetail.vue'
import TrainingForm from '@/components/training/TrainingForm.vue'

/** Aba Agenda: calendário animado com os horários de treino sincronizados com o Google Agenda. */
type ViewKind = 'day' | 'week' | 'month'
const route = useRoute()
const router = useRouter()
const calendar = useCalendarStore()
const sessions = useSessionsStore()
const trails = useTrailsStore()
const { offerUndo } = useUndo()

// A visualização de entrada vem do Perfil (padrão: Dia · Relógio)
const preferred = useAppPrefs().agendaView.value
const view = ref<ViewKind>(preferred === 'week' || preferred === 'month' ? preferred : 'day')
const dateFromRoute = (): Date => {
  const q = route.query.data
  const d = typeof q === 'string' ? parseISO(q) : null
  return d && isValid(d) ? d : new Date()
}
const date = ref(dateFromRoute())
/** Formato da visão do dia: relógio de 24 h ou grade de horas. */
type DayFormat = 'clock' | 'grid'
const dayFormat = ref<DayFormat>(preferred === 'day-grid' ? 'grid' : 'clock')
const showClock = computed(() => view.value === 'day' && dayFormat.value === 'clock')
// No celular, sete colunas não cabem texto: semana e mês viram lista (a grade segue montada, é ela que carrega o período)
const mobileMq = typeof window !== 'undefined' ? window.matchMedia?.('(max-width: 768px)') : undefined
const isMobile = ref(!!mobileMq?.matches)
const onMq = (e: MediaQueryListEvent) => { isMobile.value = e.matches }
mobileMq?.addEventListener?.('change', onMq)
onBeforeUnmount(() => mobileMq?.removeEventListener?.('change', onMq))
const showList = computed(() => isMobile.value && view.value !== 'day')
const detail = ref<AgendaEvent | null>(null)
const cal = ref<InstanceType<typeof AgendaCalendar> | null>(null)
const range = ref<{ from: Date; to: Date } | null>(null)
const sessionList = ref<SessionRecord[]>([])
const actionError = ref<string | null>(null)
const busy = ref(false)
const newBtn = ref<HTMLButtonElement | null>(null)

const dayEvents = computed(() => calendar.events)
const connected = computed(() => calendar.tokenState === 'connected')
const readonly = computed(() => !connected.value || calendar.offline)

watch(() => route.query.data, () => { date.value = dateFromRoute() })
/** Único gatilho de carga (@range): dia/semana = janela da semana; mês = grade visível inteira. */
function loadVisible(from: Date, to: Date) {
  if (view.value === 'month') void calendar.loadRange(from, to)
  else void calendar.loadWindow(date.value)
}

// Selos de feito/perdido por evento
const statusById = computed(() => {
  const out: Record<string, 'done' | 'missed'> = {}
  const cid = calendar.trailCalendarId
  if (!cid) return out
  for (const s of sessionList.value) {
    const eventId = eventIdOf(s)
    if (!eventId) continue
    // Qualquer treino gravado é feito; o "Perdido" do mesmo horário não o apaga
    if (s.status !== 'missed') out[`${cid}::${eventId}`] = 'done'
    else out[`${cid}::${eventId}`] ??= 'missed'
  }
  return out
})

let rangeSeq = 0
let rangeTimer: ReturnType<typeof setTimeout> | undefined
async function loadSessions() {
  if (!range.value) return
  const seq = ++rangeSeq
  try {
    // Um dia antes: o horário que atravessa a meia-noite tem o registro no dia em que começou
    const list = await sessions.sessionsForRange(format(subDays(range.value.from, 1), 'yyyy-MM-dd'), format(range.value.to, 'yyyy-MM-dd'))
    if (seq === rangeSeq) sessionList.value = list
  } catch (err) {
    console.error('Falha ao ler as sessões do período', err)
  }
}
// Treino enviado, corrigido ou excluído
watch(() => sessions.revision, () => { void loadSessions() })
/** Só a mudança do período visível lê sessões (cota do Spark), com debounce. */
function onRange(from: Date, to: Date) {
  range.value = { from, to }
  loadVisible(from, to)
  if (rangeTimer) clearTimeout(rangeTimer)
  rangeTimer = setTimeout(() => { void loadSessions() }, 300)
}

// --- Cabeçalho -----------------------------------------------------------------
const title = computed(() => {
  const d = date.value
  if (view.value === 'day') return format(d, "EEEE, d 'de' MMMM 'de' yyyy", { locale: ptBR })
  if (view.value === 'month') return format(d, "MMMM 'de' yyyy", { locale: ptBR })
  const a = startOfWeek(d, { weekStartsOn: 1 })
  const b = endOfWeek(d, { weekStartsOn: 1 })
  if (isSameMonth(a, b)) return `${format(a, 'd')} – ${format(b, "d 'de' MMMM 'de' yyyy", { locale: ptBR })}`
  if (isSameYear(a, b)) return `${format(a, "d 'de' MMM", { locale: ptBR })} – ${format(b, "d 'de' MMM 'de' yyyy", { locale: ptBR })}`
  return `${format(a, "d 'de' MMM 'de' yyyy", { locale: ptBR })} – ${format(b, "d 'de' MMM 'de' yyyy", { locale: ptBR })}`
})
function shift(dir: 1 | -1) {
  const d = date.value
  date.value = view.value === 'day' ? addDays(d, dir) : view.value === 'week' ? addWeeks(d, dir) : addMonths(d, dir)
}
const VIEWS: { id: ViewKind; label: string }[] = [
  { id: 'day', label: 'Dia' }, { id: 'week', label: 'Semana' }, { id: 'month', label: 'Mês' },
]

// --- Formulário, escopo e ações ---------------------------------------------------------
const form = ref<{ start: Date; end: Date; event: AgendaEvent | null } | null>(null)
const pending = ref<((scope: SlotScope) => Promise<void>) | null>(null)

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : 'Não foi possível concluir a ação.'
}
async function guarded(fn: () => Promise<void>): Promise<boolean> {
  busy.value = true
  actionError.value = null
  try { await fn(); return true } catch (err) { actionError.value = messageOf(err); return false } finally { busy.value = false }
}
/** Pergunta o escopo só em evento recorrente; senão executa direto. */
function withScope(ev: AgendaEvent, run: (scope: SlotScope) => Promise<void>) {
  if (ev.recurringEventId) pending.value = run
  else void run('one')
}
function onPick(scope: SlotScope) {
  const run = pending.value
  pending.value = null
  if (run) void run(scope)
}

function reconnect() {
  actionError.value = null
  calendar.reconnect().catch((e: unknown) => { actionError.value = messageOf(e) })
}
function connect() {
  actionError.value = null
  calendar.connect().catch((e: unknown) => { actionError.value = messageOf(e) })
}
/** Caminho de teclado: abre o formulário na próxima meia hora cheia. */
function newSlot() {
  const n = new Date()
  // Na lista do mês o dia escolhido é o ponto de partida
  if (showList.value && view.value === 'month') n.setFullYear(date.value.getFullYear(), date.value.getMonth(), date.value.getDate())
  const start = new Date(n.getFullYear(), n.getMonth(), n.getDate(), n.getHours(), n.getMinutes() < 30 ? 30 : 60)
  onCreate(start, addMinutes(start, 30))
}
function onCreate(start: Date, end: Date) {
  if (readonly.value) return
  actionError.value = null
  form.value = { start, end, event: null }
}
let detailOpener: HTMLElement | null = null
function onOpen(ev: AgendaEvent) {
  detailOpener = document.activeElement as HTMLElement | null
  detail.value = ev
}
/** Treino que cumpre o evento (o "Perdido" não conta). */
const recordOf = (ev: AgendaEvent) =>
  ev.calendarId === calendar.trailCalendarId
    ? sessionList.value.find((s) => s.status !== 'missed' && eventIdOf(s) === ev.id)
    : undefined
const training = ref<{ event: AgendaEvent; record?: SessionRecord } | null>(null)
function openTraining(ev: AgendaEvent, record?: SessionRecord) {
  detail.value = null
  training.value = { event: ev, record }
}
async function closeTraining() {
  training.value = null
  await nextTick()
  detailOpener?.focus()
}
/** Começa o treino da trilha do horário e vai para o Foco; sem trilha, a escolha é lá. */
async function onStart(ev: AgendaEvent) {
  detail.value = null
  const trailId = ev.trailId
  if (trailId) {
    const ok = await guarded(async () => {
      trails.activate(trailId)
      await sessions.switchTo(trailId)
    })
    if (!ok) return
  }
  void router.push('/foco')
}
function onEdit(ev: AgendaEvent) {
  detail.value = null
  actionError.value = null
  form.value = { start: ev.start, end: ev.end, event: ev }
}
function onMove(ev: AgendaEvent, start: Date, end: Date) {
  withScope(ev, (scope) => guarded(() => calendar.moveSlot(ev, start, end, scope)).then(() => undefined))
}

type Picks = { ids: string[]; names: string[] }
/** Liga ao horário recém-criado as músicas escolhidas no formulário. */
function linkSongs(trailId: string, ev: AgendaEvent, { ids, names }: Picks) {
  const trail = trails.trails.find((t) => t.id === trailId)
  const stage = trail && repertoireStage(trail)
  if (!trail || !stage || !(ids.length || names.length)) return
  const marked = ids.reduce((nodes, id) => toggleSong(nodes, stage.id, id, ev), trail.nodes)
  trails.updateNodes(trail.id, names.reduce((nodes, name) => addSong(nodes, stage.id, { name }, ev), marked))
}

/** Descrição com o link que abre o app na trilha do horário. */
const linkFor = (trailId: string, current?: string) =>
  linkBlock(trails.trails.find((t) => t.id === trailId)?.name ?? 'Treino', trailId, current)

async function onSubmit(v: { trailId: string; title: string; start: Date; end: Date; rrule?: string; songs: Picks }) {
  const ev = form.value?.event
  if (!ev) {
    if (await guarded(async () => { const ev = await calendar.createSlot({ trailId: v.trailId, title: v.title, start: v.start, end: v.end, rrule: v.rrule, description: linkFor(v.trailId) }); linkSongs(v.trailId, ev, v.songs) })) form.value = null
    return
  }
  const timeChanged = v.start.getTime() !== ev.start.getTime() || v.end.getTime() !== ev.end.getTime()
  const trailChanged = v.trailId !== ev.trailId
  if (!timeChanged && !trailChanged) { form.value = null; return }
  withScope(ev, async (scope) => {
    const patch: { start?: Date; end?: Date; trailId?: string; title?: string; description?: string } = {}
    if (timeChanged) { patch.start = v.start; patch.end = v.end }
    if (trailChanged) { patch.trailId = v.trailId; patch.title = v.title; patch.description = linkFor(v.trailId, ev.description) }
    const ok = await guarded(() => calendar.editSlot(ev, patch, scope))
    if (ok) form.value = null
  })
}
function onDelete() {
  const ev = form.value?.event
  if (!ev) return
  withScope(ev, async (scope) => {
    cal.value?.hold(ev)
    const ok = await guarded(() => calendar.deleteSlot(ev, scope))
    if (ok) form.value = null
    await cal.value?.release(ev, ok)
    if (ok) newBtn.value?.focus()
    // Horário avulso volta com um toque; em série o escopo já foi confirmado no diálogo e recriar não restauraria a regra.
    if (ok && !ev.recurringEventId && ev.trailId) {
      const { trailId, title, start, end } = ev
      offerUndo('Horário excluído', () => { void guarded(async () => { await calendar.createSlot({ trailId, title, start, end }) }) })
    }
  })
}

onBeforeUnmount(() => { rangeSeq++; if (rangeTimer) clearTimeout(rangeTimer) })
</script>

<template>
  <section class="ag-view" aria-label="Agenda">
    <header class="ag-head">
      <div class="ag-nav">
        <button type="button" class="ag-ic" aria-label="Anterior" @click="shift(-1)">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
        </button>
        <button type="button" class="ag-today" @click="date = new Date()">Hoje</button>
        <button type="button" class="ag-ic" aria-label="Próximo" @click="shift(1)">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
        </button>
        <div v-if="view === 'day'" class="ag-seg ag-fmt" role="group" aria-label="Formato do dia">
          <button type="button" :class="{ on: dayFormat === 'clock' }" :aria-pressed="dayFormat === 'clock'" aria-label="Relógio" v-tooltip="'Relógio de 24 horas'" @click="dayFormat = 'clock'">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
            <span>Relógio</span>
          </button>
          <button type="button" :class="{ on: dayFormat === 'grid' }" :aria-pressed="dayFormat === 'grid'" aria-label="Grade" v-tooltip="'Grade de horas'" @click="dayFormat = 'grid'">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9.5h18M3 15h18M9 4v16" /></svg>
            <span>Grade</span>
          </button>
        </div>
      </div>
      <h1 class="ag-title" aria-live="polite">{{ title }}</h1>
      <div class="ag-tools">
        <span v-if="calendar.offline" class="ag-chip warn" role="status">offline</span>
        <button v-if="calendar.tokenState === 'needsReconnect'" type="button" class="ag-chip action" @click="reconnect">Reconectar agenda</button>
        <div class="ag-seg" role="group" aria-label="Visualização">
          <button v-for="v in VIEWS" :key="v.id" type="button" :class="{ on: view === v.id }" :aria-pressed="view === v.id" @click="view = v.id">{{ v.label }}</button>
        </div>
        <button ref="newBtn" type="button" class="ag-new" :disabled="readonly" aria-label="Novo horário" @click="newSlot">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          <span>Novo horário</span>
        </button>
        <RouterLink class="ag-ic" to="/perfil#agenda" aria-label="Preferências da agenda" title="Preferências da agenda">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
        </RouterLink>
      </div>
    </header>

    <p v-if="actionError && !form" class="ag-err" role="alert">{{ actionError }}</p>

    <div class="ag-stage">
      <AgendaClock
        v-if="showClock"
        :events="dayEvents"
        :date="date"
        :status-by-id="statusById"
        @open="onOpen"
      />
      <AgendaList
        v-if="showList"
        :events="calendar.events"
        :view="view === 'month' ? 'month' : 'week'"
        :date="date"
        :status-by-id="statusById"
        @open="onOpen"
        @select="date = $event"
      />
      <AgendaCalendar
        v-show="!showClock && !showList"
        ref="cal"
        :events="calendar.events"
        :view="view"
        :date="date"
        :status-by-id="statusById"
        :readonly="readonly"
        @range="onRange"
        @create="onCreate"
        @move="onMove"
        @open="onOpen"
      />
      <div v-if="calendar.tokenState === 'unavailable' || calendar.tokenState === 'disconnected'" class="ag-veil">
        <div class="ag-card-msg" role="status">
          <LogoFigure icon="agenda" :size="96" class="ag-card-icon" />
          <template v-if="calendar.tokenState === 'unavailable'">
            <p>Agenda indisponível neste ambiente.</p>
          </template>
          <template v-else>
            <p>Conecte o Google Agenda para ver sua rotina e marcar treinos.</p>
            <button type="button" class="ag-connect" @click="connect">Conectar Google Agenda</button>
          </template>
        </div>
      </div>
    </div>

    <EventDetail
      v-if="detail"
      :event="detail"
      :status="statusById[`${detail.calendarId}::${detail.id}`] ?? null"
      :editable="detail.editable && !readonly"
      :record="recordOf(detail)"
      @edit="onEdit(detail)"
      @start="onStart(detail)"
      @register="openTraining(detail)"
      @correct="openTraining(detail, recordOf(detail))"
      @close="detail = null"
    />
    <TrainingForm v-if="training" :event="training.event" :record="training.record" @close="closeTraining" />
    <SlotForm
      v-if="form"
      :start="form.start"
      :end="form.end"
      :event="form.event"
      :error="actionError"
      :busy="busy"
      :offline="calendar.offline"
      :suspended="!!pending"
      @submit="onSubmit"
      @delete="onDelete"
      @cancel="form = null"
    />
    <RecurrenceScopeDialog v-if="pending" @pick="onPick" @cancel="pending = null" />
  </section>
</template>

<style scoped>
.ag-view { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 12px; padding: 16px 20px; color: var(--text); }
.ag-head { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
.ag-nav { display: flex; align-items: center; gap: 6px; }
.ag-title { flex: 1; min-width: 180px; margin: 0; font-family: var(--font-display); font-size: var(--fs-title-lg); font-weight: 600; letter-spacing: -0.01em; }
.ag-title::first-letter { text-transform: uppercase; }
.ag-tools { display: flex; align-items: center; gap: 8px; margin-left: auto; }
.ag-fmt button { display: inline-flex; align-items: center; justify-content: center; }
.ag-fmt span { display: none; }
.ag-ic { display: inline-grid; place-items: center; width: 40px; height: 40px; border-radius: 10px; border: 1px solid var(--line-strong); background: color-mix(in srgb, var(--surface-1) 80%, transparent); color: var(--text-soft); cursor: pointer; transition: border-color .15s, transform .15s; }
.ag-ic:hover { border-color: var(--accent); color: var(--text-strong); }
.ag-ic:active { transform: scale(.94); }
.ag-new { height: 40px; padding: 0 14px; border-radius: 10px; border: 0; background: var(--accent); color: var(--on-accent); font: inherit; font-weight: 700; cursor: pointer; }
.ag-new svg { display: none; }
.ag-new:disabled { opacity: .5; cursor: not-allowed; }
.ag-new:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.ag-today { height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--line-strong); background: transparent; color: var(--text); font: inherit; font-weight: 600; cursor: pointer; }
.ag-today:hover { border-color: var(--accent); }
.ag-seg { display: inline-flex; padding: 3px; border-radius: 12px; border: 1px solid var(--line-strong); background: color-mix(in srgb, var(--surface-1) 80%, transparent); }
.ag-seg button:hover { color: var(--text); }
.ag-seg button { min-height: 34px; padding: 0 12px; border: 0; border-radius: 9px; background: transparent; color: var(--text-muted); font: inherit; font-size: var(--fs-label); font-weight: 600; cursor: pointer; transition: background .15s, color .15s; }
.ag-seg button.on { background: var(--surface-2); color: var(--text-strong); box-shadow: inset 0 0 0 1px var(--text-muted); }
.ag-chip { padding: 8px 12px; border-radius: 999px; font-size: var(--fs-label); font-weight: 700; border: 1px solid var(--line-strong); }
.ag-chip.warn { background: var(--surface-2); border-color: var(--line-strong); color: var(--text-soft); }
.ag-chip.action { background: var(--accent-tint); border-color: var(--accent-line); color: var(--accent-ink); font-family: inherit; cursor: pointer; }
.ag-err { margin: 0; padding: 8px 12px; border-radius: 10px; background: var(--danger-tint); border: 1px solid var(--danger-line); color: var(--danger); font-size: var(--fs-label); }
.ag-stage { position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; }
.ag-veil { position: absolute; inset: 0; display: grid; place-items: center; padding: 16px; border-radius: 14px; background: color-mix(in srgb, var(--bg) 55%, transparent); backdrop-filter: blur(2px); z-index: 5; }
.ag-card-msg { max-width: 380px; padding: 22px; text-align: center; border-radius: 16px; background: var(--surface-1); border: 1px solid var(--line-2); box-shadow: var(--shadow-pop); }
.ag-card-icon { margin: 0 auto 12px; color: var(--text-dim); }
.ag-card-msg p { margin: 0 0 14px; color: var(--text-soft); font-size: var(--fs-body); }
.ag-card-msg p:last-child { margin-bottom: 0; }
.ag-connect { padding: 10px 18px; border-radius: 10px; border: 0; background: var(--accent); color: var(--on-accent); font: inherit; font-weight: 700; cursor: pointer; }
.ag-ic:focus-visible, .ag-today:focus-visible, .ag-seg button:focus-visible, .ag-connect:focus-visible, .ag-chip.action:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
@media (max-width: 768px) {
  .ag-view { padding: 0 12px 8px; }
  .ag-head { position: sticky; top: 0; z-index: 6; padding-top: 12px; background: var(--bg); }
  .ag-head { gap: 8px; }
  .ag-title { order: -1; flex-basis: 100%; font-size: clamp(17px, 5.2vw, 20px); }
  /* Celular: uma linha só com Dia/Semana/Mês, "+" e preferências; alvos de 44px. */
  .ag-tools { flex: 1 1 100%; flex-wrap: wrap; }
  .ag-seg { flex: 1 1 0; min-width: 0; }
  .ag-seg button { flex: 1 1 0; min-height: 44px; padding: 0 12px; }
  .ag-ic, .ag-today { width: 44px; height: 44px; }
  /* Celular: o formato do dia divide a linha do "Hoje", por extenso */
  .ag-nav { flex: 1 1 100%; }
  .ag-nav .ag-fmt { flex: 1 1 0; min-width: 0; margin-left: 4px; padding: 0 2px; }
  .ag-fmt button { padding: 0 4px; min-height: 40px; }
  .ag-fmt svg { display: none; }
  .ag-fmt span { display: inline; }
  .ag-today { width: auto; }
  .ag-new { flex: none; display: inline-grid; place-items: center; width: 44px; height: 44px; padding: 0; }
  .ag-new svg { display: block; }
  .ag-new span { display: none; }
  .ag-chip.action { flex: 1 1 100%; min-height: 44px; display: inline-flex; align-items: center; justify-content: center; }
}
</style>
