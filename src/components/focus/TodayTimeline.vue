<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import type { SessionRecord } from '@/types'
import { useCalendarStore } from '@/stores/calendar'
import { useSessionsStore } from '@/stores/sessions'
import { todayTimeline, type TimelineState } from '@/lib/schedule'
import { getLocalDayISO } from '@/lib/date'
import LogoFigure from '@/components/LogoFigure.vue'

/** Linha do tempo de hoje, recolhível no mobile. */
const props = defineProps<{ now: Date }>()
const calendar = useCalendarStore()
const sessions = useSessionsStore()

const records = ref<SessionRecord[]>([])
const open = ref(typeof window === 'undefined' || !window.matchMedia?.('(max-width: 768px)').matches)

async function load() {
  const day = getLocalDayISO(new Date())
  try { records.value = await sessions.sessionsForRange(day, day) } catch { /* offline: segue só com a agenda */ }
}
onMounted(load)
// Recarrega depois de um encerramento (a sessão ativa some)
watch(() => sessions.active, (a, prev) => { if (prev && !a) void load() })

const items = computed(() => {
  const day = getLocalDayISO(props.now)
  const today = calendar.trailEvents.filter((e) => getLocalDayISO(e.start) === day)
  return todayTimeline(today, records.value, props.now)
})

const LABEL: Record<TimelineState, string> = { done: 'Feito', partial: 'Parcial', missed: 'Perdido', now: 'Agora', upcoming: 'A seguir' }
</script>

<template>
  <section class="tl" aria-label="Hoje">
    <template v-if="calendar.tokenState === 'connected' || items.length">
      <button type="button" class="head" :aria-expanded="open" @click="open = !open">
        Hoje <span class="count">{{ items.length }}</span>
        <svg class="chev" :class="{ open }" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      <ol v-if="open" class="list">
        <li v-for="i in items" :key="i.event.id" class="row">
          <span class="time">{{ format(i.event.start, 'HH:mm', { locale: ptBR }) }}</span>
          <span class="title">{{ i.event.title }}</span>
          <span class="badge" :class="i.state">{{ LABEL[i.state] }}</span>
        </li>
        <li v-if="!items.length" class="empty">Nenhum horário hoje.</li>
      </ol>
    </template>
    <RouterLink v-else class="connect" to="/perfil#agenda">
      <LogoFigure icon="agenda" :size="20" class="connect-icon" />
      Conectar Google Agenda
    </RouterLink>
  </section>
</template>

<style scoped>
.tl { font-size: .85rem; }
.head { display: flex; align-items: center; gap: 8px; width: 100%; font: inherit; font-weight: 600; color: var(--text-soft); background: none; border: 0; padding: 4px 2px; min-height: 40px; cursor: pointer; text-align: left; }
.count { font-size: var(--fs-caption); padding: 0 6px; border-radius: 999px; background: var(--surface-2); }
.chev { margin-left: auto; transition: transform .15s ease-out; }
.chev.open { transform: rotate(180deg); }
@media (prefers-reduced-motion: reduce) { .chev { transition: none; } }
.list { list-style: none; margin: 4px 0 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.row { display: flex; align-items: center; gap: 10px; padding: 6px 10px; border-radius: 10px; background: var(--surface-1); border: 1px solid var(--line-2); }
.time { font-variant-numeric: tabular-nums; color: var(--text-muted); }
.title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text); }
.badge { font-size: var(--fs-caption); font-weight: 700; padding: 1px 8px; border-radius: 999px; background: var(--surface-2); color: var(--text-soft); }
.badge.done { background: color-mix(in srgb, var(--ok) 22%, transparent); color: var(--ok); }
.badge.partial { background: color-mix(in srgb, var(--ok) 22%, transparent); color: var(--ok-ink); }
.badge.now { background: var(--accent); color: var(--on-accent); }
.empty { color: var(--text-muted); padding: 4px 2px; }
.connect { display: inline-flex; align-items: center; gap: 10px; color: var(--text-dim); font-size: .8rem; }
.connect-icon { color: var(--text-dim); }
</style>
