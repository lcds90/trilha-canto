<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { differenceInMinutes, format, isSameDay } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import type { AgendaEvent, LoggedCard, SessionRecord } from '@/types'
import { useTrailsStore } from '@/stores/trails'
import { useCalendarStore } from '@/stores/calendar'
import { trapTab } from '@/composables/useFocusTrap'
import { useClock } from '@/composables/useClock'
import EventSongs from './EventSongs.vue'
import { withAppBlock } from '@/lib/training'

/** Detalhes de um horário (de treino ou pessoal): folha no celular, diálogo no desktop. */
const props = defineProps<{ event: AgendaEvent; status?: 'done' | 'missed' | null; editable: boolean; record?: SessionRecord }>()
const emit = defineEmits<{ (e: 'edit'): void; (e: 'close'): void; (e: 'start'): void; (e: 'register'): void; (e: 'correct'): void }>()

const now = useClock()
// Iniciar só no horário de treino em andamento (eventos pessoais não são treino); vale mesmo sem o Google
const live = computed(() => props.event.editable && props.event.start <= now.value && now.value < props.event.end)

const trails = useTrailsStore()
const calendar = useCalendarStore()
const trail = computed(() => trails.trails.find((t) => t.id === props.event.trailId)?.name ?? null)
const canRegister = computed(() => !props.record && props.event.editable && !!trail.value && props.event.start <= now.value)
// O que foi feito, por etapa
const done = computed(() => {
  const out = new Map<string, LoggedCard[]>()
  for (const c of props.record?.cards ?? []) out.set(c.stage, [...(out.get(c.stage) ?? []), c])
  return [...out]
})
const agenda = computed(() => calendar.calendars.find((c) => c.id === props.event.calendarId)?.summary ?? null)

const day = computed(() => format(props.event.start, "EEEE, d 'de' MMMM", { locale: ptBR }))
const time = computed(() => {
  const r = props.record
  if (r?.realStart && r.realEnd) return `${format(r.realStart, 'HH:mm')} – ${format(r.realEnd, 'HH:mm')}`
  const { start, end } = props.event
  const to = isSameDay(start, end) ? format(end, 'HH:mm') : format(end, "d MMM, HH:mm", { locale: ptBR })
  return `${format(start, 'HH:mm')} – ${to}`
})
const duration = computed(() => {
  const m = differenceInMinutes(props.event.end, props.event.start)
  const h = Math.floor(m / 60), rest = m % 60
  return h ? `${h} h${rest ? ` ${rest} min` : ''}` : `${rest} min`
})
// A descrição do Google pode vir em HTML: mostramos só o texto, sem o trecho que o app mantém
const notes = computed(() => {
  const raw = withAppBlock(props.event.description, null)
  if (!raw) return ''
  const html = raw.replace(/<br\s*\/?>|<\/(p|li|div)>/gi, '\n')
  return new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() ?? ''
})

const dialog = ref<HTMLElement | null>(null)
const closeBtn = ref<HTMLButtonElement | null>(null)
const opener = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null
function onKey(e: KeyboardEvent) {
  e.stopPropagation() // nenhuma tecla chega aos atalhos globais
  if (e.key === 'Escape') { e.preventDefault(); emit('close') }
  trapTab(e, dialog.value)
}
onMounted(() => { window.addEventListener('keydown', onKey, true); closeBtn.value?.focus() })
onUnmounted(() => { window.removeEventListener('keydown', onKey, true); opener?.focus?.() })
</script>

<template>
  <Teleport to="body">
    <div class="ed-back" @click.self="emit('close')">
      <div ref="dialog" class="ed" role="dialog" aria-modal="true" aria-labelledby="ed-t">
        <header>
          <i class="ed-dot" :style="{ background: event.color }" aria-hidden="true" />
          <h3 id="ed-t">{{ event.title || 'Sem título' }}</h3>
          <button v-if="editable" type="button" class="ed-icon" aria-label="Editar horário" v-tooltip="'Editar horário'" @click="emit('edit')">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4Z" /><path d="m13.500 6.500 4 4" /></svg>
          </button>
          <button ref="closeBtn" type="button" class="ed-icon" aria-label="Fechar" @click="emit('close')">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </header>
        <div class="ed-cols">
        <div class="ed-info">
        <p class="ed-time">{{ time }}<small v-if="record"> · {{ record.minutes }} min treinados</small></p>
        <p class="ed-day">{{ day }}<template v-if="!record"> · {{ duration }}</template></p>
        <div v-if="done.length" class="ed-done">
          <template v-for="[stage, cards] in done" :key="stage">
            <h4>{{ stage }}</h4>
            <ul>
              <li v-for="c in cards" :key="c.cardId">{{ c.name }}<span v-if="c.times > 1"> ×{{ c.times }}</span></li>
            </ul>
          </template>
        </div>
        <dl>
          <template v-if="status"><dt>Sessão</dt><dd :class="{ ok: status === 'done' }">{{ status === 'done' ? 'Feito' : 'Perdido' }}</dd></template>
          <template v-if="trail"><dt>Trilha</dt><dd>{{ trail }}</dd></template>
          <template v-if="agenda"><dt>Agenda</dt><dd>{{ agenda }}</dd></template>
          <template v-if="event.recurringEventId"><dt>Repetição</dt><dd>Faz parte de uma série</dd></template>
          <template v-if="event.location"><dt>Local</dt><dd>{{ event.location }}</dd></template>
          <template v-if="notes"><dt>Descrição</dt><dd class="ed-notes">{{ notes }}</dd></template>
        </dl>
        </div>
        <EventSongs :event="event" @leave="emit('close')" />
        </div>
        <!-- Só as ações do treino; fechar e editar o horário ficam no topo -->
        <div v-if="record || canRegister || live" class="ed-actions">
          <button v-if="record" type="button" class="ed-btn" @click="emit('correct')">Corrigir treino</button>
          <button v-if="canRegister" type="button" class="ed-btn" :class="{ primary: !live }" @click="emit('register')">Registrar treino</button>
          <button v-if="live" type="button" class="ed-btn primary" @click="emit('start')">Iniciar treino</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.ed-back { animation: ed-fade .22s ease-out; position: fixed; inset: 0; z-index: 1200; display: grid; place-items: center; padding: 16px; background: var(--scrim); }
.ed { width: min(420px, 100%); max-height: 85dvh; overflow: auto; padding: 22px; border-radius: 16px; background: var(--surface-1); border: 1px solid var(--line-2); box-shadow: var(--shadow-pop); color: var(--text); animation: ed-in .22s cubic-bezier(0.16, 1, 0.3, 1); }
@keyframes ed-fade { from { opacity: 0; } }
@keyframes ed-in { from { opacity: 0; transform: translateY(16px); } }
header { display: flex; align-items: flex-start; gap: 10px; }
.ed-dot { flex: none; width: 12px; height: 12px; margin-top: 7px; border-radius: 50%; }
.ed-icon { flex: none; display: grid; place-items: center; width: 40px; height: 40px; margin-top: -7px; border-radius: 10px; border: 0; background: transparent; color: var(--text-muted); cursor: pointer; }
.ed-icon:last-child { margin-right: -10px; margin-left: -6px; }
.ed-icon:hover { background: var(--surface-2); color: var(--text); }
.ed-icon:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
h3 { flex: 1; margin: 0; min-width: 0; overflow-wrap: anywhere; font-family: var(--font-display); font-size: var(--fs-title-lg); font-weight: 600; color: var(--text-strong); }
.ed-time { margin: 14px 0 0; font-family: var(--font-display); font-size: 2rem; font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1.1; color: var(--text-strong); }
.ed-day { margin: 4px 0 0; color: var(--text-muted); font-size: var(--fs-body); }
.ed-day::first-letter { text-transform: uppercase; }
dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 8px 16px; margin: 18px 0 0; padding-top: 16px; border-top: 1px solid var(--line-2); font-size: var(--fs-body); }
dl:empty { display: none; }
dt { color: var(--text-muted); }
dd { margin: 0; overflow-wrap: anywhere; }
dd.ok { color: var(--ok-ink); }
.ed-notes { white-space: pre-line; }
.ed-time small { font-size: var(--fs-body); font-weight: 600; color: var(--ok-ink); }
.ed-done { margin-top: 14px; }
.ed-done h4 { margin: 10px 0 4px; font-size: var(--fs-caption); font-weight: 600; color: var(--text-muted); }
.ed-done ul { list-style: none; margin: 0; padding: 0; font-size: var(--fs-body); }
.ed-done li { display: flex; gap: 8px; padding: 3px 0; overflow-wrap: anywhere; }
.ed-done li::before { content: ''; flex: none; width: 5px; height: 10px; margin: 3px 3px 0; border: solid var(--ok-ink); border-width: 0 2px 2px 0; transform: rotate(45deg); }
.ed-actions { position: sticky; bottom: -22px; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 10px; margin-top: 8px; padding: 12px 0; margin-bottom: -12px; background: var(--surface-1); }
.ed-btn { min-height: 44px; padding: 0 18px; border-radius: 10px; border: 1px solid var(--line-strong); background: transparent; color: var(--text); font: inherit; font-weight: 600; cursor: pointer; }
.ed-btn.primary { background: var(--accent); border-color: var(--accent); color: var(--on-accent); font-weight: 700; }
.ed-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
/* Desktop: informações à esquerda, músicas à direita */
@media (min-width: 769px) {
  .ed:has(.es.open) { width: min(860px, 100%); height: min(620px, 90dvh); max-height: none; display: flex; flex-direction: column; }
  .ed:has(.es.open) .ed-cols { flex: 1; min-height: 0; grid-template-rows: minmax(0, 1fr); }
  .ed-info { min-height: 0; overflow-y: auto; }
  .ed-cols :deep(.es.open) { min-height: 0; overflow-y: auto; }
  .ed-cols { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0 28px; }
  .ed:has(.es.open) .ed-cols { grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); }
  .ed-cols :deep(.es.open) { margin-top: 14px; padding: 0 0 0 28px; border-top: 0; border-left: 1px solid var(--line-2); }
  .ed-cols :deep(.es-list) { height: auto; flex: 1; min-height: 140px; }
}
@media (max-width: 768px) {
  .ed-back { place-items: end stretch; padding: 0; }
  .ed:has(.es.open) { height: 85dvh; }
  .ed { width: 100%; border-radius: 16px 16px 0 0; border-bottom: 0; padding-bottom: calc(18px + env(safe-area-inset-bottom)); }
  .ed-btn { flex: 1 1 0; }
  .ed-actions { bottom: calc(-18px - env(safe-area-inset-bottom)); }
}
@media (prefers-reduced-motion: reduce) { .ed-back, .ed { animation: none; } }
</style>
