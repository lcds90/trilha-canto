<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import type { SessionRecord } from '@/types'
import { useCalendarStore } from '@/stores/calendar'
import { useSessionsStore } from '@/stores/sessions'
import { todayTimeline, type TimelineState } from '@/lib/schedule'
import { getLocalDayISO } from '@/lib/date'
import LogoFigure from '@/components/LogoFigure.vue'

/** Agenda de hoje: botão na linha do Foco; a lista abre por cima do palco. */
const props = defineProps<{ now: Date }>()
const calendar = useCalendarStore()
const sessions = useSessionsStore()

const records = ref<SessionRecord[]>([])
const open = ref(false)
const root = ref<HTMLElement | null>(null)

// Captura + stopPropagation: o Esc fecha só a lista, não a edição que estiver atrás
function onKey(e: KeyboardEvent) {
  if (!open.value || e.key !== 'Escape') return
  e.stopPropagation()
  open.value = false
}
function onPointer(e: PointerEvent) {
  if (open.value && !root.value?.contains(e.target as Node)) open.value = false
}
onMounted(() => {
  document.addEventListener('keydown', onKey, true)
  document.addEventListener('pointerdown', onPointer, true)
})
onUnmounted(() => {
  document.removeEventListener('keydown', onKey, true)
  document.removeEventListener('pointerdown', onPointer, true)
})

const busy = ref(false)
const failed = ref(false)
// Chamada direta no toque: a janela do Google só abre dentro do gesto
function connect() {
  busy.value = true
  failed.value = false
  const action = calendar.tokenState === 'needsReconnect' ? calendar.reconnect() : calendar.connect()
  action.catch(() => { failed.value = true }).finally(() => { busy.value = false })
}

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
  <section ref="root" class="tl" aria-label="Hoje">
    <template v-if="calendar.tokenState === 'connected' || items.length">
      <button type="button" class="head" :aria-expanded="open" @click="open = !open">
        Hoje <span class="count">({{ items.length }})</span>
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
    <template v-else-if="calendar.tokenState !== 'unavailable'">
      <button type="button" class="connect" :disabled="busy" @click="connect">
        <LogoFigure icon="agenda" :size="20" class="connect-icon" />
        {{ calendar.tokenState === 'needsReconnect' ? 'Reconectar agenda' : 'Conectar Google Agenda' }}
      </button>
      <p v-if="failed" class="error" role="alert">Não foi possível conectar. Tente de novo.</p>
    </template>
  </section>
</template>

<style scoped>
.tl { position: relative; font-size: var(--fs-label); }
.head { display: flex; align-items: center; gap: 6px; font: inherit; font-weight: 600; color: var(--text-soft); background: none; border: 0; padding: 0 4px; min-height: 40px; cursor: pointer; }
.count { font-variant-numeric: tabular-nums; color: var(--text-muted); }
.chev { transition: transform .15s ease-out; }
.chev.open { transform: rotate(180deg); }
@media (prefers-reduced-motion: reduce) { .chev { transition: none; } }
.list { position: absolute; top: calc(100% + 6px); left: 0; z-index: 25; width: min(360px, calc(100vw - 24px)); max-height: 50dvh; overflow-y: auto; list-style: none; margin: 0; padding: 8px; display: flex; flex-direction: column; gap: 4px; text-align: left; border-radius: 14px; background: var(--surface-1); border: 1px solid var(--line-2); box-shadow: var(--shadow-pop); }
.row { display: flex; align-items: center; gap: 10px; padding: 6px 10px; border-radius: 10px; background: var(--surface-2); }
.time { font-variant-numeric: tabular-nums; color: var(--text-muted); }
.title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text); }
.badge { font-size: var(--fs-caption); font-weight: 700; padding: 1px 8px; border-radius: 999px; background: var(--surface-2); color: var(--text-soft); }
.badge.done { background: color-mix(in srgb, var(--ok) 22%, transparent); color: var(--ok); }
.badge.partial { background: color-mix(in srgb, var(--ok) 22%, transparent); color: var(--ok-ink); }
/* No celular a lista se ancora na barra inteira, para não sair pela direita */
@media (max-width: 640px) { .tl { position: static; } .list { top: 100%; left: 12px; } }
.badge.now { background: var(--accent); color: var(--on-accent); }
.empty { color: var(--text-muted); padding: 4px 2px; }
.connect { min-height: 40px; display: inline-flex; align-items: center; gap: 10px; color: var(--text-dim); font: inherit; font-size: .8rem; background: none; border: 0; padding: 0 4px; cursor: pointer; }
.connect:not(:disabled):hover { color: var(--text); text-decoration: underline; text-underline-offset: 3px; }
.connect:hover:not(:disabled) .connect-icon { color: var(--text); }
.connect:disabled { opacity: .6; cursor: default; }
.error { margin: 0; color: var(--text-soft); font-size: var(--fs-caption); }
.connect-icon { color: var(--text-dim); }
</style>
