<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { addMinutes, differenceInMinutes, format } from 'date-fns'
import type { AgendaEvent, Instrument } from '@/types'
import { INSTRUMENTS } from '@/types'
import { useTrailsStore } from '@/stores/trails'
import { OFFLINE_MSG } from '@/stores/calendar'
import { buildRrule, RRULE_DAYS, type RruleDay } from '@/lib/rrule'
import { repertoireStage } from '@/lib/repertoire'
import { trapTab } from '@/composables/useFocusTrap'

/**
 * Diálogo de horário de treino: cria (sem `event`) ou edita (com `event`).
 * Quem chama decide o escopo de recorrência e fala com a store; aqui só há o formulário.
 */
const props = defineProps<{ start: Date; end: Date; event?: AgendaEvent | null; error?: string | null; busy?: boolean; offline?: boolean; suspended?: boolean }>()
const emit = defineEmits<{
  (e: 'submit', v: { trailId: string; title: string; start: Date; end: Date; rrule?: string; songs: { ids: string[]; names: string[] } }): void
  (e: 'delete'): void
  (e: 'cancel'): void
}>()

const trails = useTrailsStore()
const options = computed(() =>
  INSTRUMENTS.flatMap((i: { id: Instrument }) => trails.visibleByInstrument(i.id)),
)
const DAY_LABEL: Record<RruleDay, string> = { MO: 'Seg', TU: 'Ter', WE: 'Qua', TH: 'Qui', FR: 'Sex', SA: 'Sáb', SU: 'Dom' }

const trailId = ref(props.event?.trailId ?? options.value[0]?.id ?? '')
const date = ref(format(props.start, 'yyyy-MM-dd'))
const time = ref(format(props.start, 'HH:mm'))
const duration = ref(Math.min(180, Math.max(15, Math.round(differenceInMinutes(props.end, props.start) / 15) * 15)) || 30)
const kind = ref<'none' | 'weekly' | 'daily'>('none')
const days = ref<RruleDay[]>([RRULE_DAYS[(props.start.getDay() + 6) % 7]!])
const durations = Array.from({ length: 12 }, (_, i) => (i + 1) * 15)
const first = ref<HTMLSelectElement | null>(null)
const dialog = ref<HTMLElement | null>(null)
const isEdit = computed(() => !!props.event)
const weeklyNeedsDay = computed(() => !isEdit.value && kind.value === 'weekly' && days.value.length === 0)
const canSave = computed(() => !!trailId.value && !!date.value && !!time.value && !weeklyNeedsDay.value && !props.busy && !props.offline)
const shownError = computed(() => props.error ?? (props.offline ? OFFLINE_MSG : null))
const opener = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null

// A regra original não vem no AgendaEvent: ao editar, a repetição fica como está (só "Nenhuma" cria nova).
if (props.event) kind.value = 'none'

// Músicas que o horário já leva: as marcadas da etapa Repertório e as novas digitadas aqui
const stage = computed(() => {
  const t = trails.trails.find((x) => x.id === trailId.value)
  return t ? repertoireStage(t) : null
})
const songs = computed(() => stage.value?.exercises ?? [])
const picked = ref<string[]>([])
const fresh = ref<string[]>([])
const songName = ref('')
const songInput = ref<HTMLInputElement | null>(null)
watch(trailId, () => { picked.value = []; fresh.value = [] })
function addName() {
  const n = songName.value.trim()
  if (n && !fresh.value.includes(n)) fresh.value.push(n)
  songName.value = ''
}

// Toque fora só fecha se nada mudou
const snapshot = () => JSON.stringify([trailId.value, date.value, time.value, duration.value, kind.value, days.value, picked.value, fresh.value, songName.value])
const initial = snapshot()
function onBackdrop() {
  if (snapshot() === initial) emit('cancel')
}

function toggle(d: RruleDay) {
  days.value = days.value.includes(d) ? days.value.filter((x) => x !== d) : [...days.value, d]
}
function submit() {
  if (!canSave.value) return
  const t = trails.trails.find((x) => x.id === trailId.value)
  const [y, m, d] = date.value.split('-').map(Number)
  const [hh, mm] = time.value.split(':').map(Number)
  const start = new Date(y!, m! - 1, d, hh, mm)
  const rrule = isEdit.value ? undefined : buildRrule({ kind: kind.value, days: days.value })
  addName() // o que ficou digitado também entra
  emit('submit', { trailId: trailId.value, title: t?.name ?? props.event?.title ?? 'Treino', start, end: addMinutes(start, duration.value), rrule, songs: { ids: picked.value, names: fresh.value } })
}
function onKey(e: KeyboardEvent) {
  e.stopPropagation() // nenhuma tecla chega aos atalhos globais
  // o stopPropagation acima impede @keydown no campo: o Enter da música é tratado aqui
  if (e.key === 'Enter' && e.target === songInput.value) { e.preventDefault(); addName() }
  if (e.key === 'Escape' && !props.suspended) { e.preventDefault(); emit('cancel') }
  if (!props.suspended) trapTab(e, dialog.value) // com o diálogo de escopo aberto por cima, quem prende o foco é ele
}
onMounted(() => { window.addEventListener('keydown', onKey, true); first.value?.focus() })
onUnmounted(() => { window.removeEventListener('keydown', onKey, true); opener?.focus?.() })
</script>

<template>
  <Teleport to="body">
    <div class="sf-back" @click.self="onBackdrop">
      <form ref="dialog" class="sf" role="dialog" aria-modal="true" aria-labelledby="sf-t" @submit.prevent="submit">
        <h3 id="sf-t">{{ isEdit ? 'Editar horário' : 'Novo horário de treino' }}</h3>

        <label class="sf-f">
          <span>Trilha</span>
          <select ref="first" v-model="trailId" required>
            <option v-for="t in options" :key="t.id" :value="t.id">{{ t.name }}</option>
          </select>
        </label>

        <div class="sf-row">
          <label class="sf-f"><span>Data</span><input v-model="date" type="date" required /></label>
          <label class="sf-f"><span>Início</span><input v-model="time" type="time" step="900" required /></label>
        </div>

        <label class="sf-f">
          <span>Duração</span>
          <select v-model.number="duration">
            <option v-for="d in durations" :key="d" :value="d">{{ d }} min</option>
          </select>
        </label>

        <fieldset v-if="!isEdit" class="sf-f sf-rep">
          <legend>Repetição</legend>
          <div class="sf-seg" role="radiogroup" aria-label="Repetição">
            <label v-for="o in [['none', 'Nenhuma'], ['weekly', 'Dias da semana'], ['daily', 'Diária']] as const" :key="o[0]" :class="{ on: kind === o[0] }">
              <input v-model="kind" type="radio" name="sf-kind" :value="o[0]" />{{ o[1] }}
            </label>
          </div>
          <div v-if="kind === 'weekly'" class="sf-days">
            <button v-for="d in RRULE_DAYS" :key="d" type="button" class="sf-day" :class="{ on: days.includes(d) }" :aria-pressed="days.includes(d)" @click="toggle(d)">{{ DAY_LABEL[d] }}</button>
          </div>
          <p v-if="weeklyNeedsDay" class="sf-hint" role="status">Escolha ao menos um dia da semana.</p>
        </fieldset>

        <fieldset v-if="!isEdit && stage" class="sf-f">
          <legend>Músicas (opcional)</legend>
          <ul v-if="songs.length || fresh.length" class="sf-songs">
            <li v-for="c in songs" :key="c.id"><label><input v-model="picked" type="checkbox" :value="c.id" /><span>{{ c.name }}</span></label></li>
            <li v-for="n in fresh" :key="n"><label><input type="checkbox" checked @change="fresh = fresh.filter((x) => x !== n)" /><span>{{ n }}</span></label></li>
          </ul>
          <div class="sf-add">
            <input ref="songInput" v-model="songName" aria-label="Nova música" placeholder="Nova música" maxlength="120" enterkeyhint="done" />
            <button type="button" class="sf-btn" :disabled="!songName.trim()" @click="addName">Adicionar</button>
          </div>
        </fieldset>

        <p v-if="shownError" class="sf-err" role="alert">{{ shownError }}</p>

        <div class="sf-actions">
          <button v-if="isEdit" type="button" class="sf-btn danger" :disabled="busy || offline" @click="emit('delete')">Excluir</button>
          <span class="sf-sp" />
          <button type="button" class="sf-btn ghost" @click="emit('cancel')">Cancelar</button>
          <button type="submit" class="sf-btn primary" :disabled="!canSave">{{ isEdit ? 'Salvar' : 'Criar' }}</button>
        </div>
      </form>
    </div>
  </Teleport>
</template>

<style scoped>
.sf-back { position: fixed; inset: 0; z-index: 1200; display: grid; place-items: center; background: var(--scrim); backdrop-filter: blur(4px); padding: 16px; }
.sf { width: min(440px, 100%); max-height: 92dvh; overflow: auto; display: flex; flex-direction: column; gap: 14px; padding: 22px; border-radius: 16px; background: var(--surface-1); border: 1px solid var(--line-2); box-shadow: var(--shadow-pop); color: var(--text); animation: sf-in .18s ease-out; }
@keyframes sf-in { from { opacity: 0; transform: translateY(8px) scale(.98); } }
.sf > * { flex-shrink: 0; }
.sf h3 { margin: 0; font-family: var(--font-display); font-size: var(--fs-title); font-weight: 600; }
.sf-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.sf-f { display: flex; flex-direction: column; gap: 5px; border: 0; padding: 0; margin: 0; min-width: 0; }
.sf-f > span, .sf-f > legend { font-size: var(--fs-label); color: var(--text-muted); font-weight: 600; padding: 0; margin-bottom: 5px; }
.sf-songs { list-style: none; margin: 0 0 8px; padding: 0; max-height: 160px; overflow-y: auto; }
.sf-songs label { display: flex; align-items: center; gap: 10px; min-height: 40px; cursor: pointer; }
.sf-songs input { width: 18px; height: 18px; flex: none; accent-color: var(--text-muted); }
.sf-songs span { min-width: 0; overflow-wrap: anywhere; }
.sf-add { display: flex; gap: 8px; }
.sf-add input { flex: 1; min-width: 0; }
.sf select, .sf .sf-add input, .sf input[type='date'], .sf input[type='time'] { min-height: 40px; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--surface-2); color: var(--text); font: inherit; }
.sf select:focus-visible, .sf input:focus-visible, .sf-day:focus-visible, .sf-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.sf-seg { display: flex; gap: 6px; flex-wrap: wrap; }
.sf-seg label { position: relative; display: inline-flex; align-items: center; min-height: 40px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--line-strong); color: var(--text-muted); font-size: var(--fs-label); font-weight: 600; cursor: pointer; }
.sf-seg label.on { background: var(--surface-2); border-color: var(--text-muted); color: var(--text-strong); }
.sf-seg input { position: absolute; opacity: 0; inset: 0; cursor: pointer; }
.sf-seg label:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }
.sf-days { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; }
.sf-day { min-width: 44px; min-height: 40px; padding: 0 6px; border-radius: 10px; border: 1px solid var(--line-strong); background: transparent; color: var(--text-muted); font: inherit; font-size: var(--fs-label); font-weight: 600; cursor: pointer; }
.sf-day.on { background: var(--surface-2); border-color: var(--text-muted); color: var(--text-strong); }
.sf-hint { margin: 6px 0 0; color: var(--text-muted); font-size: var(--fs-label); }
.sf-err { margin: 0; padding: 8px 10px; border-radius: 10px; background: var(--danger-tint); border: 1px solid var(--danger-line); color: var(--danger); font-size: var(--fs-label); }
.sf-actions { display: flex; align-items: center; gap: 8px; margin-top: 4px; }
.sf-sp { flex: 1; }
.sf-btn { min-height: 40px; padding: 0 16px; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--surface-2); color: var(--text); font: inherit; font-weight: 600; cursor: pointer; }
.sf-btn.primary { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
.sf-btn.ghost { background: transparent; border-color: transparent; color: var(--text-muted); }
.sf-btn.danger { background: transparent; border-color: var(--danger-line); color: var(--danger); }
.sf-btn:disabled { opacity: .5; cursor: not-allowed; }
@media (prefers-reduced-motion: reduce) { .sf { animation: none; } }
</style>
