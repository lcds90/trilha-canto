<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { noteHighlights, sumByNote, useStreakStore } from '@/stores/streak'
import { useRoutineStore } from '@/stores/routine'
import { useAuthStore } from '@/stores/auth'
import { fillName, phrasesForDay } from '@/data/streakPhrases'
import { getLocalDayISO } from '@/lib/date'

/**
 * Ofensiva: modal centralizado com calendário mensal navegável e o detalhe
 * do dia selecionado (etapas concluídas, tempo e a sequência a que pertence).
 * Setas movem o dia, PageUp/PageDown trocam o mês, Esc fecha.
 */
const emit = defineEmits<{ (e: 'close'): void }>()
const streakStore = useStreakStore()
const routineStore = useRoutineStore()

const todayISO = getLocalDayISO()
const selected = ref(todayISO)
// Etapas com a lista de cards aberta; tudo começa fechado e fecha ao trocar de dia
const expanded = ref(new Set<string>())
watch(selected, () => { expanded.value = new Set() })
function toggleStage(id: string) {
  const next = new Set(expanded.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  expanded.value = next
}
const viewYear = ref(Number(todayISO.slice(0, 4)))
const viewMonth = ref(Number(todayISO.slice(5, 7)) - 1)

const dialogEl = ref<HTMLElement | null>(null)
const gridEl = ref<HTMLElement | null>(null)
let prevOverflow = ''
const closing = ref(false)
const reduceMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
function close() {
  if (closing.value) return
  if (reduceMotion) return emit('close')
  closing.value = true
  setTimeout(() => emit('close'), 180)
}

// Frase de incentivo: 3 por dia, alterna a cada abertura do modal
const authStore = useAuthStore()
const PHRASE_KEY = 'trilha-canto-streak-phrase'
const phrase = (() => {
  const firstName = authStore.user?.displayName?.split(' ')[0] ?? ''
  const day = phrasesForDay(todayISO)
  let n = 0
  try {
    const prev = JSON.parse(localStorage.getItem(PHRASE_KEY) ?? 'null') as { date: string; n: number } | null
    if (prev?.date === todayISO) n = (prev.n + 1) % day.length
    localStorage.setItem(PHRASE_KEY, JSON.stringify({ date: todayISO, n }))
  } catch { /* sem storage: fica na primeira do dia */ }
  return fillName(day[n]!, firstName)
})()

// Chama: ao passar o mouse (ou tocar) solta foguinhos e foguetes
type Spark = { id: number; emoji: string; x: number; rot: number; delay: number; dur: number }
const sparks = ref<Spark[]>([])
let sparkId = 0
let sparkCooldown = 0
function burst() {
  if (reduceMotion || streakStore.currentStreak === 0) return
  const now = Date.now()
  if (now < sparkCooldown) return
  sparkCooldown = now + 1400
  const batch: Spark[] = Array.from({ length: 9 }, (_, i) => ({
    id: ++sparkId,
    emoji: i % 3 === 2 ? '🚀' : '🔥',
    x: Math.round((Math.random() - 0.5) * 120),
    rot: Math.round((Math.random() - 0.5) * 70),
    delay: Math.round(Math.random() * 450),
    dur: 2200 + Math.round(Math.random() * 900),
  }))
  sparks.value.push(...batch)
  const ids = new Set(batch.map(b => b.id))
  setTimeout(() => { sparks.value = sparks.value.filter(sp => !ids.has(sp.id)) }, 3700)
}

const records = computed(() => new Map(streakStore.history.map(r => [r.date, r])))
const firstISO = computed(() => streakStore.history[0]?.date ?? todayISO)

function parse(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y!, m! - 1, d!)
}
function addDays(iso: string, n: number) {
  const d = parse(iso)
  d.setDate(d.getDate() + n)
  return getLocalDayISO(d)
}

// Sequência (dias consecutivos praticados) que contém cada dia praticado
const runOf = computed(() => {
  const map = new Map<string, { start: string; end: string; length: number }>()
  const dates = streakStore.history.map(r => r.date).sort()
  let i = 0
  while (i < dates.length) {
    let j = i
    while (j + 1 < dates.length && addDays(dates[j]!, 1) === dates[j + 1]) j++
    const run = { start: dates[i]!, end: dates[j]!, length: j - i + 1 }
    for (let k = i; k <= j; k++) map.set(dates[k]!, run)
    i = j + 1
  }
  return map
})

const monthLabel = computed(() => {
  const s = new Date(viewYear.value, viewMonth.value, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
  return s.charAt(0).toUpperCase() + s.slice(1)
})
const monthPracticed = computed(() => {
  const prefix = `${viewYear.value}-${String(viewMonth.value + 1).padStart(2, '0')}`
  return streakStore.history.filter(r => r.date.startsWith(prefix)).length
})
const canPrev = computed(() => {
  const f = parse(firstISO.value)
  return viewYear.value * 12 + viewMonth.value > f.getFullYear() * 12 + f.getMonth()
})
const canNext = computed(() => {
  const t = parse(todayISO)
  return viewYear.value * 12 + viewMonth.value < t.getFullYear() * 12 + t.getMonth()
})

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const cells = computed(() => {
  const first = new Date(viewYear.value, viewMonth.value, 1)
  const daysInMonth = new Date(viewYear.value, viewMonth.value + 1, 0).getDate()
  const out: Array<null | { iso: string; day: number; practiced: boolean; future: boolean; runL: boolean; runR: boolean }> = []
  for (let i = 0; i < first.getDay(); i++) out.push(null)
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = getLocalDayISO(new Date(viewYear.value, viewMonth.value, d))
    const practiced = records.value.has(iso)
    out.push({
      iso, day: d, practiced,
      future: iso > todayISO,
      // Liga visualmente dias seguidos praticados (sem atravessar a quebra de semana)
      runL: practiced && records.value.has(addDays(iso, -1)) && (out.length % 7) !== 0,
      runR: practiced && records.value.has(addDays(iso, 1)) && (out.length % 7) !== 6 && d < daysInMonth,
    })
  }
  return out
})

function select(iso: string) {
  if (iso > todayISO) return
  selected.value = iso
  const d = parse(iso)
  viewYear.value = d.getFullYear()
  viewMonth.value = d.getMonth()
}
function shiftMonth(n: number) {
  const d = new Date(viewYear.value, viewMonth.value + n, 1)
  viewYear.value = d.getFullYear()
  viewMonth.value = d.getMonth()
  // Mantém a seleção dentro do mês visível
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  const day = Math.min(parse(selected.value).getDate(), last)
  const iso = getLocalDayISO(new Date(d.getFullYear(), d.getMonth(), day))
  selected.value = iso > todayISO ? todayISO : iso
}

// ============ AFINADOR: ÚLTIMOS 30 DIAS ============
/** Notas mais acertadas e com mais dificuldade somando os últimos 30 dias. */
const tuner30 = computed(() => {
  const days = Object.entries(streakStore.tunerStats).filter(([d]) => d > addDays(todayISO, -30)).map(([, v]) => v)
  return noteHighlights(sumByNote(days))
})

// ============ DETALHE DO DIA ============
const detail = computed(() => {
  const iso = selected.value
  const rec = records.value.get(iso)
  const titles = new Map(routineStore.nodes.map(n => [n.id, n.title]))
  const done = new Set(rec?.completedNodes ?? [])
  // Cards concluídos no dia, agrupados por etapa (só existe em registros a partir da v1.24)
  const cards = new Map(Object.entries(rec?.cards ?? {}))
  const stages = routineStore.nodes.map(n => ({ id: n.id, title: n.title, done: done.has(n.id), cards: cards.get(n.id) ?? [] }))
  // Etapas que existiam no dia mas não existem mais na rotina
  for (const id of done) if (!titles.has(id)) stages.push({ id, title: id, done: true, cards: cards.get(id) ?? [] })
  const run = runOf.value.get(iso)
  return {
    rec,
    stages,
    doneCount: stages.filter(s => s.done).length,
    // Registros antigos somavam a rotina inteira: o tempo deles não é confiável
    duration: rec?.durationFromCards ? fmtDuration(rec.totalDuration) : null,
    cardCount: Object.values(rec?.cards ?? {}).reduce((n, c) => n + c.length, 0),
    // Afinador: estatística extra do dia (não conta a ofensiva)
    tuner: streakStore.tunerStats[iso],
    tunerNotes: noteHighlights(streakStore.tunerStats[iso]?.byNote ?? {}),
    run,
    dayOfRun: run ? Math.round((parse(iso).getTime() - parse(run.start).getTime()) / 86400000) + 1 : 0,
  }
})
const dayTitle = computed(() => {
  if (selected.value === todayISO) return 'Hoje'
  if (selected.value === addDays(todayISO, -1)) return 'Ontem'
  const s = parse(selected.value).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  return s.charAt(0).toUpperCase() + s.slice(1)
})
const daySub = computed(() =>
  selected.value === todayISO || selected.value === addDays(todayISO, -1)
    ? parse(selected.value).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
    : '',
)
/** 25 min · 1 h · 7 h 02 */
function fmtDuration(sec: number): { value: string; unit: string } | null {
  const min = Math.round(sec / 60)
  if (min <= 0) return null
  if (min < 60) return { value: String(min), unit: 'min' }
  const h = Math.floor(min / 60), m = min % 60
  return m ? { value: `${h} h ${String(m).padStart(2, '0')}`, unit: '' } : { value: String(h), unit: 'h' }
}
function fmtShort(iso: string) {
  return parse(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '')
}
function cellLabel(c: { iso: string; practiced: boolean; future: boolean }) {
  const date = parse(c.iso).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  return `${date}: ${c.future ? 'ainda não chegou' : c.practiced ? 'praticou' : 'sem prática'}`
}

// ============ TECLADO ============
function onKeydown(e: KeyboardEvent) {
  e.stopPropagation()
  if (e.key === 'Escape') { e.preventDefault(); return close() }
  const inGrid = gridEl.value?.contains(document.activeElement)
  const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
  if (inGrid && e.key in moves) {
    e.preventDefault()
    const next = addDays(selected.value, moves[e.key]!)
    if (next <= todayISO) { select(next); focusSelected() }
  } else if (e.key === 'PageUp' && canPrev.value) { e.preventDefault(); shiftMonth(-1); focusSelected() }
  else if (e.key === 'PageDown' && canNext.value) { e.preventDefault(); shiftMonth(1); focusSelected() }
}
async function focusSelected() {
  await nextTick()
  gridEl.value?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true })
}
onMounted(async () => {
  window.addEventListener('keydown', onKeydown, true)
  prevOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  await nextTick()
  focusSelected()
})
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown, true)
  document.body.style.overflow = prevOverflow
})

const streak = computed(() => streakStore.currentStreak)
const plural = (n: number) => (n === 1 ? 'dia' : 'dias')
</script>

<template>
  <Teleport to="body">
    <div ref="dialogEl" class="backdrop" :class="{ closing }" role="dialog" aria-modal="true" aria-labelledby="streak-title" @click.self="close">
      <div class="modal">
        <header class="head">
          <div class="summary">
            <span class="flame-wrap" @mouseenter="burst" @click="burst">
              <span v-for="sp in sparks" :key="sp.id" class="spark" aria-hidden="true" :style="{ '--x': `${sp.x}px`, '--rot': `${sp.rot}deg`, animationDelay: `${sp.delay}ms`, animationDuration: `${sp.dur}ms` }">{{ sp.emoji }}</span>
            <svg class="flame" :class="{ lit: streak > 0 }" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22c4 0 7-2.7 7-7 0-3-1.6-5.4-3.3-7.2-.4 1.6-1.3 2.7-2.7 3.2.3-3.3-1-6.4-3.5-9-.1 3-1.4 5-3.1 6.9C4.9 10.4 5 12.4 5 15c0 4.3 3 7 7 7Z" /></svg>
            </span>
            <div>
              <h2 id="streak-title" :class="{ on: streak > 0 }"><span class="num">{{ streak }}</span> {{ streak === 1 ? 'dia de ofensiva' : 'dias de ofensiva' }}</h2>
              <p class="phrase">{{ phrase }}</p>
              <small>Recorde: {{ streakStore.longestStreak }} {{ plural(streakStore.longestStreak) }} · {{ streakStore.history.length }} {{ streakStore.history.length === 1 ? 'dia praticado' : 'dias praticados' }} no total</small>
            </div>
          </div>
          <button type="button" class="icon-btn" aria-label="Fechar ofensiva" @click="close">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </header>

        <div class="body">
          <section class="calendar" aria-label="Calendário de prática">
            <div class="month-nav">
              <button type="button" class="icon-btn" :disabled="!canPrev" aria-label="Mês anterior" @click="shiftMonth(-1)">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
              </button>
              <div class="month">
                <strong aria-live="polite">{{ monthLabel }}</strong>
                <small>{{ monthPracticed }} {{ monthPracticed === 1 ? 'dia praticado' : 'dias praticados' }}</small>
              </div>
              <button type="button" class="icon-btn" :disabled="!canNext" aria-label="Próximo mês" @click="shiftMonth(1)">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
              </button>
            </div>
            <div class="weekdays" aria-hidden="true"><span v-for="(w, i) in WEEKDAYS" :key="i">{{ w }}</span></div>
            <div ref="gridEl" class="grid" role="grid">
              <template v-for="(c, i) in cells" :key="c?.iso ?? `e${i}`">
                <span v-if="!c" class="cell empty" />
                <button
                  v-else
                  type="button"
                  role="gridcell"
                  class="cell"
                  :class="{ practiced: c.practiced, future: c.future, today: c.iso === todayISO, 'run-l': c.runL, 'run-r': c.runR }"
                  :aria-selected="c.iso === selected"
                  :aria-label="cellLabel(c)"
                  :tabindex="c.iso === selected ? 0 : -1"
                  :disabled="c.future"
                  @click="select(c.iso)"
                >{{ c.day }}</button>
              </template>
            </div>
            <button v-if="selected !== todayISO" type="button" class="link-btn" @click="select(todayISO); focusSelected()">Voltar para hoje</button>
          </section>

          <section class="day" aria-live="polite">
            <header class="day-head">
              <h3>{{ dayTitle }}</h3>
              <small v-if="daySub">{{ daySub }}</small>
            </header>

            <template v-if="detail.rec">
              <dl class="facts">
                <div><dt>Etapas</dt><dd><span class="num">{{ detail.doneCount }}</span>/{{ detail.stages.length }}</dd></div>
                <div v-if="detail.cardCount"><dt>Cards</dt><dd><span class="num">{{ detail.cardCount }}</span></dd></div>
                <div v-if="detail.duration"><dt title="Soma dos vídeos dos cards concluídos">Tempo</dt><dd>≈ <span class="num">{{ detail.duration.value }}</span> {{ detail.duration.unit }}</dd></div>
                <div v-if="detail.tuner && (detail.tuner.notes || detail.tuner.rounds)"><dt title="Notas certas no arpejo · barras completas no afinador">Afinador</dt><dd><span class="num">{{ detail.tuner.notes }}</span> notas · <span class="num">{{ detail.tuner.rounds }}</span> rodadas</dd></div>
                <div v-if="detail.run"><dt>Sequência</dt><dd>dia <span class="num">{{ detail.dayOfRun }}</span> de {{ detail.run.length }}</dd></div>
              </dl>
              <p v-if="detail.tunerNotes.best.length || detail.tunerNotes.hard.length" class="tuner-notes">
                <span v-if="detail.tunerNotes.best.length">Mais acertadas: <strong class="ok">{{ detail.tunerNotes.best.join(', ') }}</strong></span>
                <span v-if="detail.tunerNotes.hard.length">Dificuldade: <strong class="hard">{{ detail.tunerNotes.hard.join(', ') }}</strong></span>
              </p>
              <ul class="stages">
                <li v-for="s in detail.stages" :key="s.id" :class="{ done: s.done }">
                  <svg v-if="s.done" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
                  <span v-else class="dot" aria-hidden="true" />
                  <div class="stage-text">
                    <button
                      v-if="s.cards.length"
                      type="button"
                      class="stage-toggle"
                      :aria-expanded="expanded.has(s.id)"
                      :aria-controls="`cards-${s.id}`"
                      @click="toggleStage(s.id)"
                    >
                      <span class="stage-title">{{ s.title }}</span>
                      <span class="sr-only">{{ s.done ? 'concluída' : 'não feita' }}</span>
                      <span class="count">{{ s.cards.length }} {{ s.cards.length === 1 ? 'card' : 'cards' }}</span>
                      <svg class="chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                    </button>
                    <template v-else>
                      <span class="stage-title">{{ s.title }}</span>
                      <span class="sr-only">{{ s.done ? 'concluída' : 'não feita' }}</span>
                    </template>
                    <ul v-if="s.cards.length && expanded.has(s.id)" :id="`cards-${s.id}`" class="cards">
                      <li v-for="(c, i) in s.cards" :key="i">{{ c }}</li>
                    </ul>
                  </div>
                </li>
              </ul>
              <p v-if="detail.run && detail.run.length > 1" class="run-note">
                Sequência de {{ fmtShort(detail.run.start) }} a {{ detail.run.end === todayISO ? 'hoje' : fmtShort(detail.run.end) }}.
              </p>
            </template>
            <div v-else class="empty-day">
              <p v-if="selected === todayISO">Nenhuma etapa concluída ainda hoje. Conclua uma etapa para manter a ofensiva.</p>
              <p v-else-if="selected < firstISO">Antes do seu primeiro dia registrado.</p>
              <p v-else>Sem prática neste dia.</p>
            </div>
            <div v-if="tuner30.best.length || tuner30.hard.length" class="tuner-30">
              <h4>Afinador · últimos 30 dias</h4>
              <p v-if="tuner30.best.length">Mais acertadas: <strong class="ok">{{ tuner30.best.join(', ') }}</strong></p>
              <p v-if="tuner30.hard.length">Mais difíceis: <strong class="hard">{{ tuner30.hard.join(', ') }}</strong></p>
            </div>
          </section>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.backdrop { position: fixed; inset: 0; z-index: 200; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgb(8 8 22 / 0.55); backdrop-filter: blur(10px) saturate(1.1); -webkit-backdrop-filter: blur(10px) saturate(1.1); animation: backdrop-in .24s ease-out both; }
.modal { width: 100%; max-width: 720px; max-height: min(640px, calc(100dvh - 32px)); display: flex; flex-direction: column; border-radius: 18px; border: 1px solid var(--line-2); background: var(--bg, #080816); box-shadow: 0 24px 64px rgb(0 0 0 / 0.5); overflow: visible; /* os foguinhos saem pela borda; só .day rola */ animation: modal-in .32s cubic-bezier(0.16, 1, 0.3, 1) both; }
.backdrop.closing { animation: backdrop-out .18s ease-in both; }
.backdrop.closing .modal { animation: modal-out .18s ease-in both; }
@keyframes backdrop-in { from { opacity: 0; } }
@keyframes backdrop-out { to { opacity: 0; } }
@keyframes modal-in { from { opacity: 0; transform: translateY(12px) scale(.94); } }
@keyframes modal-out { to { opacity: 0; transform: translateY(8px) scale(.96); } }
@media (prefers-reduced-motion: reduce) { .backdrop, .modal { animation: none !important; } }

.head { position: relative; z-index: 1; flex: none; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 16px 16px 16px 20px; border-bottom: 1px solid var(--line-2); }
.summary { display: flex; align-items: center; gap: 12px; min-width: 0; }
.flame { flex: none; color: var(--text-dim); }
.flame.lit { color: #fb923c; fill: rgb(251 146 60 / 0.3); transform-origin: 50% 90%; animation: blaze 1.1s ease-in-out infinite; }
/* Chama do modal: mais viva que a do botão do topo */
@keyframes blaze {
  0%, 100% { transform: scale(1) rotate(0deg); filter: drop-shadow(0 0 2px rgb(251 146 60 / 0.35)); }
  25% { transform: scale(1.16, 1.26) rotate(-6deg); filter: drop-shadow(0 -2px 8px rgb(251 146 60 / 0.75)); }
  50% { transform: scale(0.94, 1.06) rotate(4deg); filter: drop-shadow(0 0 4px rgb(251 146 60 / 0.5)); }
  75% { transform: scale(1.1, 1.18) rotate(-3deg); filter: drop-shadow(0 -1px 7px rgb(250 204 21 / 0.6)); }
}
.flame-wrap { position: relative; flex: none; display: inline-flex; cursor: pointer; }
.spark { position: absolute; left: 50%; top: 0; font-size: 18px; line-height: 1; pointer-events: none; opacity: 0; animation: spark-up 2.4s cubic-bezier(0.22, 1, 0.36, 1) both; z-index: 5; }
@keyframes spark-up {
  0% { opacity: 0; transform: translate(-50%, 6px) scale(.4) rotate(0deg); }
  15% { opacity: 1; }
  100% { opacity: 0; transform: translate(calc(-50% + var(--x)), -110px) scale(1.1) rotate(var(--rot)); }
}
h2.on .num, h2.on { color: var(--ok-ink); }
@media (prefers-reduced-motion: reduce) { .flame.lit { animation: none; } .spark { display: none; } }
h2 { font-family: var(--font-display); font-size: var(--fs-title-lg); color: var(--text-strong); font-weight: 600; line-height: 1.15; }
h2 .num { font-weight: 700; }
.phrase { margin: 2px 0 4px; font-size: var(--fs-body); color: var(--text-soft); line-height: 1.35; text-wrap: pretty; }
.head small, .month small, .day-head small { font-size: var(--fs-label); color: var(--text-muted); }
.num { font-family: var(--font-display); font-weight: 700; font-variant-numeric: tabular-nums; color: var(--text-strong); }

.icon-btn { width: 44px; height: 44px; flex: none; display: inline-flex; align-items: center; justify-content: center; border-radius: 10px; background: transparent; border: 1px solid var(--line-strong); color: var(--text-soft); cursor: pointer; transition: background .15s, color .15s; }
.icon-btn:disabled { opacity: .35; cursor: default; }
@media (hover: hover) { .icon-btn:not(:disabled):hover { background: var(--surface-2); color: var(--text-strong); } }

/* Calendário fixo; só o detalhe do dia rola */
.body { flex: 1; min-height: 0; overflow: hidden; border-radius: 0 0 17px 17px; display: grid; grid-template-columns: minmax(0, 320px) minmax(0, 1fr); }
.calendar { padding: 18px 20px 20px; display: flex; flex-direction: column; gap: 10px; border-right: 1px solid var(--line-2); }
.month-nav { display: flex; align-items: center; gap: 8px; }
.month { flex: 1; display: flex; flex-direction: column; align-items: center; }
.month strong { font-family: var(--font-display); font-size: var(--fs-body); color: var(--text-strong); }
.weekdays, .grid { display: grid; grid-template-columns: repeat(7, 1fr); }
.weekdays span { text-align: center; font-size: var(--fs-caption); color: var(--text-muted); font-weight: 600; padding: 4px 0; }
.grid { row-gap: 4px; }
.cell { position: relative; aspect-ratio: 1; min-height: 38px; display: inline-flex; align-items: center; justify-content: center; border: 0; background: transparent; color: var(--text-soft); font-family: var(--font-display); font-variant-numeric: tabular-nums; font-size: var(--fs-label); font-weight: 600; border-radius: 10px; cursor: pointer; z-index: 0; }
.cell.empty { cursor: default; }
.cell.future { color: var(--text-dim); opacity: .45; cursor: default; }
.cell.practiced { color: var(--ok-ink); }
/* Fita verde ligando dias seguidos praticados */
.cell.practiced::before { content: ''; position: absolute; inset: 4px; border-radius: 10px; background: rgb(34 197 94 / 0.16); border: 1px solid rgb(34 197 94 / 0.4); z-index: -1; }
.cell.run-l::before { left: 0; border-top-left-radius: 0; border-bottom-left-radius: 0; border-left: 0; }
.cell.run-r::before { right: 0; border-top-right-radius: 0; border-bottom-right-radius: 0; border-right: 0; }
.cell.today { color: var(--text-strong); }
.cell.today::after { content: ''; position: absolute; bottom: 5px; width: 4px; height: 4px; border-radius: 50%; background: currentColor; }
.cell[aria-selected="true"] { box-shadow: inset 0 0 0 2px var(--text-strong); }
.cell:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
@media (hover: hover) { .cell:not(:disabled):not([aria-selected="true"]):hover { background: var(--surface-2); } }
.link-btn { align-self: center; min-height: 40px; padding: 0 12px; background: none; border: 0; color: var(--text-soft); font-size: var(--fs-label); font-weight: 600; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }

.day { padding: 20px 22px; display: flex; flex-direction: column; gap: 16px; min-width: 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: var(--line-strong) transparent; }
.day-head { display: flex; flex-direction: column; gap: 2px; }
h3 { font-family: var(--font-display); font-size: var(--fs-title, 1.15rem); color: var(--text-strong); font-weight: 600; }
.facts { display: flex; flex-wrap: wrap; gap: 8px 24px; margin: 0; }
.facts div { display: flex; flex-direction: column; gap: 2px; }
.facts dt { font-size: var(--fs-caption); color: var(--text-muted); font-weight: 600; }
.facts dd { margin: 0; color: var(--text-soft); font-size: var(--fs-body); }
.facts dd .num { font-size: 1.5rem; line-height: 1; }
.stages { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; border-top: 1px solid var(--line-2); }
.stages > li { display: flex; align-items: flex-start; gap: 10px; padding: 10px 2px; border-bottom: 1px solid var(--line); color: var(--text-muted); font-size: var(--fs-body); }
.stages > li.done { color: var(--text); }
.stages > li > svg, .stages > li > .dot { margin-top: 3px; }
.stages > li.done > svg { color: var(--ok); flex: none; }
.stage-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.stage-toggle { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 40px; margin: -10px 0; padding: 0; background: none; border: 0; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.stage-toggle:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 6px; }
.stage-title { flex: 1; min-width: 0; }
.count { font-size: var(--fs-label); color: var(--text-muted); font-variant-numeric: tabular-nums; }
.chev { flex: none; color: var(--text-muted); transition: transform .2s cubic-bezier(0.16, 1, 0.3, 1); }
.stage-toggle[aria-expanded="true"] .chev { transform: rotate(180deg); }
@media (hover: hover) { .stage-toggle:hover .chev, .stage-toggle:hover .count { color: var(--text-strong); } }
@media (prefers-reduced-motion: reduce) { .chev { transition: none; } }
.cards { margin-top: 12px !important; padding-bottom: 2px !important; }
.cards { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.cards li { font-size: var(--fs-label); color: var(--text-muted); overflow-wrap: anywhere; }
.dot { width: 16px; height: 16px; flex: none; display: inline-flex; align-items: center; justify-content: center; }
.dot::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: var(--line-strong); }
.run-note { margin: 0; font-size: var(--fs-label); color: var(--text-muted); }
.empty-day { padding: 4px 0; color: var(--text-muted); font-size: var(--fs-body); }
.empty-day p { margin: 0; max-width: 34ch; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

@media (max-width: 640px) {
  .backdrop { padding: 10px; }
  .modal { max-height: calc(100dvh - 20px); }
  .body { grid-template-columns: 1fr; grid-template-rows: auto minmax(0, 1fr); }
  .calendar { border-right: 0; border-bottom: 1px solid var(--line-2); padding: 14px 14px 12px; }
  .day { padding: 16px; }
}
.tuner-notes { margin: 8px 0 0; display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: var(--fs-label); color: var(--text-muted); }
.tuner-30 { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--line-3); font-size: var(--fs-label); color: var(--text-muted); }
.tuner-30 h4 { margin: 0 0 6px; font-size: var(--fs-caption); letter-spacing: .06em; text-transform: uppercase; color: var(--text-dim); }
.tuner-30 p { margin: 2px 0; }
.tuner-notes .ok, .tuner-30 .ok { color: var(--ok-ink); font-family: var(--font-display); }
.tuner-notes .hard, .tuner-30 .hard { color: var(--info); font-family: var(--font-display); }
</style>
