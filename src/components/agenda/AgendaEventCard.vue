<script setup lang="ts">
import { computed } from 'vue'
import { format } from 'date-fns'
import type { AgendaEvent } from '@/types'
import { INSTRUMENT_ICONS } from '@/lib/instrumentIcons'
import { useTrailsStore } from '@/stores/trails'

/** Conteúdo do evento na grade: faixa da cor da agenda, título, ícone, horário e selo de estado. */
const props = defineProps<{
  event: AgendaEvent
  status?: 'done' | 'missed' | null
  now: Date
  compact?: boolean
}>()

const trails = useTrailsStore()
const instrument = computed(() => {
  const t = props.event.trailId ? trails.trails.find((x) => x.id === props.event.trailId) : null
  return t ? t.instrument : null
})
const live = computed(() => props.now >= props.event.start && props.now < props.event.end && !props.status)
const badge = computed(() => (props.status === 'done' ? 'Feito' : props.status === 'missed' ? 'Perdido' : live.value ? 'Agora' : ''))
const range = computed(() => `${format(props.event.start, 'HH:mm')} – ${format(props.event.end, 'HH:mm')}`)
</script>

<template>
  <div
    class="ag-card"
    :role="event.editable ? 'button' : undefined"
    :class="[{ personal: !event.editable, compact }, status ? `is-${status}` : '', { 'is-live': live }]"
    :style="{ '--ev-color': event.color }"
    :data-ev-id="`${event.calendarId}::${event.id}`"
  >
    <span class="ag-stripe" aria-hidden="true" />
    <div class="ag-body">
      <div class="ag-top">
        <svg v-if="instrument" class="ag-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="INSTRUMENT_ICONS[instrument]" /></svg>
        <span class="ag-title">{{ event.title }}</span>
        <span v-if="badge" class="ag-badge" :class="`b-${status ?? 'live'}`">{{ badge }}</span>
      </div>
      <div class="ag-time">{{ range }}</div>
    </div>
  </div>
</template>

<style scoped>
.ag-card {
  container-type: size; position: relative; width: 100%; height: 100%; min-height: 20px; display: flex; overflow: hidden; border-radius: 8px;
  background: color-mix(in srgb, var(--ev-color) 20%, var(--surface-1)); color: var(--text);
  border: 1px solid color-mix(in srgb, var(--ev-color) 38%, var(--line)); box-shadow: 0 1px 0 rgb(0 0 0 / 0.12);
  font-size: var(--fs-label); line-height: 1.2; cursor: pointer; transition: box-shadow .15s ease-out, border-color .15s ease-out;
}
.ag-card:hover { border-color: var(--ev-color); box-shadow: 0 4px 14px rgb(0 0 0 / 0.28); }
.ag-card:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.ag-card.personal { background: color-mix(in srgb, var(--ev-color) 9%, var(--surface-1)); border-color: var(--line); color: var(--text-muted); cursor: default; box-shadow: none; }
.ag-card.personal:hover { border-color: var(--line-strong); box-shadow: none; }
.ag-stripe { flex: none; width: 4px; background: var(--ev-color); }
.ag-card.personal .ag-stripe { opacity: 0.6; }
.ag-body { min-width: 0; flex: 1; padding: 3px 6px; display: flex; flex-direction: column; gap: 2px; }
.ag-top { display: flex; align-items: center; gap: 4px; min-width: 0; }
.ag-icon { flex: none; color: var(--ev-color); }
.ag-title { min-width: 0; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.ag-time { color: var(--text-muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
.ag-badge { flex: none; padding: 1px 6px; border-radius: 999px; font-size: 10px; font-weight: 700; letter-spacing: .02em; text-transform: uppercase; }
.b-done { background: var(--ok-tint); color: var(--ok-ink); border: 1px solid color-mix(in srgb, var(--ok) 45%, transparent); }
.b-missed { background: var(--danger-tint); color: var(--danger); border: 1px solid var(--danger-line); opacity: .85; }
.b-live { background: var(--accent-tint); color: var(--accent-ink); border: 1px solid var(--accent-line); }
.ag-card.is-done { border-color: color-mix(in srgb, var(--ok) 55%, var(--line)); }
.ag-card.is-missed { opacity: .72; }
.ag-card.is-live { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent) inset; }
.ag-card.compact { height: 22px; }
.ag-card.compact .ag-time { display: none; }
@container (max-height: 40px) { .ag-time { display: none; } .ag-body { justify-content: center; } }
@container (max-width: 90px) { .ag-badge { display: none; } }
@media (prefers-reduced-motion: reduce) { .ag-card { transition: none; } }
</style>
