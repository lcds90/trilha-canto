<script setup lang="ts">
import { computed } from 'vue'
import {
  addDays, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, isToday, startOfDay, startOfMonth, startOfWeek,
} from 'date-fns'
import { ptBR } from 'date-fns/locale'
import type { AgendaEvent } from '@/types'

/**
 * Semana e mês no celular. Semana: os sete dias em lista, cada horário com nome e hora.
 * Mês: calendário com um ponto por horário e, embaixo, a lista do dia escolhido.
 */
const props = defineProps<{
  events: AgendaEvent[]
  view: 'week' | 'month'
  date: Date
  statusById: Record<string, 'done' | 'missed'>
}>()
const emit = defineEmits<{ (e: 'open', ev: AgendaEvent): void; (e: 'select', day: Date): void }>()

const WEEK = { weekStartsOn: 1 } as const
const key = (e: AgendaEvent) => `${e.calendarId}::${e.id}`
function eventsOn(day: Date): AgendaEvent[] {
  const from = startOfDay(day), to = addDays(from, 1)
  return props.events.filter((e) => e.start < to && e.end > from).sort((a, b) => a.start.getTime() - b.start.getTime())
}
const days = computed(() => {
  const month = props.view === 'month'
  const first = startOfWeek(month ? startOfMonth(props.date) : props.date, WEEK)
  const last = endOfWeek(month ? endOfMonth(props.date) : props.date, WEEK)
  return eachDayOfInterval({ start: first, end: last }).map((d) => ({ d, events: eventsOn(d) }))
})
const listed = computed(() => (props.view === 'week' ? days.value : days.value.filter((x) => isSameDay(x.d, props.date))))
const heading = (d: Date) => format(d, "EEEE, d", { locale: ptBR })
const label = (d: Date, n: number) =>
  `${format(d, "d 'de' MMMM", { locale: ptBR })}, ${n ? `${n} ${n === 1 ? 'horário' : 'horários'}` : 'sem horários'}`
</script>

<template>
  <div class="al">
    <div v-if="view === 'month'" class="al-month" role="group" aria-label="Dias do mês">
      <span v-for="x in days.slice(0, 7)" :key="`w${x.d.getDay()}`" class="al-wd" aria-hidden="true">{{ format(x.d, 'EEEEEE', { locale: ptBR }) }}</span>
      <button
        v-for="x in days"
        :key="x.d.getTime()"
        type="button"
        class="al-day"
        :class="{ out: !isSameMonth(x.d, date), today: isToday(x.d), on: isSameDay(x.d, date) }"
        :aria-pressed="isSameDay(x.d, date)"
        :aria-label="label(x.d, x.events.length)"
        @click="emit('select', x.d)"
      >
        <span>{{ x.d.getDate() }}</span>
        <span class="al-dots" aria-hidden="true">
          <i v-for="e in x.events.slice(0, 3)" :key="key(e)" :style="{ background: e.color }" />
          <b v-if="x.events.length > 3">+</b>
        </span>
      </button>
    </div>

    <section v-for="x in listed" :key="x.d.getTime()" class="al-sec" :class="{ today: isToday(x.d), free: !x.events.length && view === 'week' }">
      <h2>{{ heading(x.d) }}<span v-if="isToday(x.d)"> · hoje</span></h2>
      <p v-if="!x.events.length" class="al-empty">Sem horários</p>
      <ul v-else>
        <li v-for="e in x.events" :key="key(e)">
          <button type="button" class="al-ev" :class="{ personal: !e.editable }" @click="emit('open', e)">
            <span class="al-time"><b>{{ format(e.start, 'HH:mm') }}</b><small>{{ format(e.end, 'HH:mm') }}</small></span>
            <i :style="{ background: e.color }" aria-hidden="true" />
            <span class="al-title">{{ e.title || 'Sem título' }}</span>
            <span v-if="statusById[key(e)]" class="al-st" :class="{ ok: statusById[key(e)] === 'done' }">{{ statusById[key(e)] === 'done' ? 'Feito' : 'Perdido' }}</span>
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.al { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 4px; }
.al > * { flex: none; }
.al-month { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 2px; margin-bottom: 8px; }
.al-wd { text-align: center; padding: 4px 0; font-size: var(--fs-caption); font-weight: 600; color: var(--text-muted); }
.al-wd::first-letter { text-transform: uppercase; }
.al-day { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; min-height: 46px; padding: 0; border: 1px solid transparent; border-radius: 10px; background: transparent; color: var(--text); font-family: var(--font-display); font-weight: 600; font-variant-numeric: tabular-nums; cursor: pointer; }
.al-day.out { color: var(--text-dim); }
.al-day.today { color: var(--accent-ink); font-weight: 700; }
.al-day.on { background: var(--surface-2); border-color: var(--text-muted); }
.al-dots { display: flex; align-items: center; gap: 3px; height: 8px; }
.al-dots i { width: 6px; height: 6px; border-radius: 50%; }
.al-dots b { font-size: 10px; line-height: 1; color: var(--text-muted); }
h2 { margin: 12px 0 4px; font-family: var(--font-display); font-size: var(--fs-body); font-weight: 600; color: var(--text-muted); }
h2::first-letter { text-transform: uppercase; }
.al-sec.today h2 { color: var(--accent-ink); }
ul { list-style: none; margin: 0; padding: 0; }
li { border-top: 1px solid var(--line); }
.al-sec.free { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 40px; border-top: 1px solid var(--line); }
.al-sec.free h2 { margin: 0; }
.al-sec.free .al-empty { border: 0; padding: 0; }
.al-empty { margin: 0; padding: 6px 0; border-top: 1px solid var(--line); color: var(--text-dim); font-size: var(--fs-label); }
.al-ev { display: grid; grid-template-columns: 52px 10px minmax(0, 1fr) auto; align-items: center; gap: 12px; width: 100%; min-height: 56px; padding: 8px 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.al-time { display: flex; flex-direction: column; align-items: flex-end; font-family: var(--font-display); font-variant-numeric: tabular-nums; }
.al-time b { font-size: 16px; color: var(--text-strong); }
.al-time small { font-size: var(--fs-caption); color: var(--text-muted); }
.al-ev i { width: 10px; height: 10px; border-radius: 50%; }
.al-title { overflow-wrap: anywhere; font-size: 16px; }
.al-ev.personal .al-title { color: var(--text-muted); }
.al-st { font-size: var(--fs-caption); font-weight: 700; color: var(--text-muted); }
.al-st.ok { color: var(--ok-ink); }
.al-ev:focus-visible, .al-day:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; border-radius: 10px; }
</style>
