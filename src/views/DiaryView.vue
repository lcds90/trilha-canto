<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { format, parseISO, subDays } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import type { Instrument, JournalEntry, SessionRecord } from '@/types'
import { useSessionsStore } from '@/stores/sessions'
import { useTrailsStore } from '@/stores/trails'
import { useUndo } from '@/composables/useUndo'
import { getLocalDayISO } from '@/lib/date'
import { filterJournal, type JournalItem } from '@/lib/journalFilter'
import JournalEntryCard from '@/components/diary/JournalEntryCard.vue'

const sessions = useSessionsStore()
const trails = useTrailsStore()
const router = useRouter()
const { offerUndo } = useUndo()

const INSTRUMENTS: Array<{ id: Instrument | 'all'; label: string }> = [
  { id: 'all', label: 'Todos' }, { id: 'canto', label: 'Canto' }, { id: 'violao', label: 'Violão' },
  { id: 'piano', label: 'Piano' }, { id: 'teoria', label: 'Teoria' },
]

const entries = ref<JournalEntry[]>([])
const stored = ref<SessionRecord[]>([])
const next = ref<string | null>(null)
const loading = ref(true)
const error = ref('')
const instrument = ref<Instrument | 'all'>('all')
const trailId = ref<string | 'all'>('all')
const query = ref('')

async function load(cursor: string | null) {
  loading.value = true
  error.value = ''
  try {
    const page = await sessions.loadJournal(cursor)
    entries.value = cursor ? [...entries.value, ...page.items] : page.items
    next.value = page.next
    const today = getLocalDayISO()
    const oldest = entries.value.length ? entries.value[entries.value.length - 1]!.date : getLocalDayISO(subDays(new Date(), 90))
    // sessões sem anotação: da data mais antiga já carregada (ou 90 dias) até hoje
    const from = page.next ? oldest : oldest < getLocalDayISO(subDays(new Date(), 90)) ? oldest : getLocalDayISO(subDays(new Date(), 90))
    stored.value = await sessions.sessionsForRange(from, today)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Não foi possível carregar o diário.'
  } finally {
    loading.value = false
  }
}
onMounted(() => { void load(null) })

const hasFilters = computed(() => instrument.value !== 'all' || trailId.value !== 'all' || !!query.value.trim())
function clearFilters() { instrument.value = 'all'; trailId.value = 'all'; query.value = '' }

const items = computed<JournalItem[]>(() => {
  const bySession = new Map(stored.value.map((s) => [s.id, s]))
  const out: JournalItem[] = entries.value.map((entry) => ({ entry, session: entry.sessionId ? bySession.get(entry.sessionId) ?? null : null }))
  const owned = new Set(entries.value.map((e) => e.sessionId))
  for (const s of stored.value) {
    if (s.status === 'missed' || owned.has(s.id)) continue
    out.push({ entry: null, session: s })
  }
  return out
})
const filtered = computed(() => filterJournal(items.value, { instrument: instrument.value, trailId: trailId.value, query: query.value }))

const dateOf = (i: JournalItem) => i.entry?.date ?? i.session!.date
const groups = computed(() => {
  const sorted = [...filtered.value].sort((a, b) =>
    dateOf(b).localeCompare(dateOf(a)) || (b.entry?.updatedAt ?? b.session?.plannedStart ?? 0) - (a.entry?.updatedAt ?? a.session?.plannedStart ?? 0))
  const out: Array<{ date: string; label: string; items: JournalItem[] }> = []
  for (const it of sorted) {
    const d = dateOf(it)
    let g = out[out.length - 1]
    if (!g || g.date !== d) { g = { date: d, label: format(parseISO(d), "EEEE, d 'de' MMMM 'de' yyyy", { locale: ptBR }), items: [] }; out.push(g) }
    g.items.push(it)
  }
  return out
})

const trailOptions = computed(() => {
  const ids = new Set(items.value.map((i) => i.entry?.trailId ?? i.session?.trailId).filter((x): x is string => !!x))
  return [...ids].map((id) => ({ id, name: trailName(id) ?? id }))
})
function trailName(id: string | null): string | null {
  return id ? trails.trails.find((t) => t.id === id)?.name ?? null : null
}

function keyOf(it: JournalItem) { return it.entry?.id ?? `s-${it.session!.id}` }

function applyEntry(e: JournalEntry) {
  entries.value = [e, ...entries.value.filter((x) => x.id !== e.id)]
  stored.value = stored.value.map((s) => (s.id === e.sessionId ? { ...s, journalId: e.id, mood: e.mood } : s))
}

/** Rejeita em erro: o cartão mantém o editor aberto e mostra a mensagem. */
async function onSave(it: JournalItem, p: { text: string; mood: number | null }) {
  error.value = ''
  const saved = await sessions.saveJournal({ sessionId: it.entry?.sessionId ?? it.session?.id ?? null, text: p.text, mood: p.mood, id: it.entry?.id })
  applyEntry(saved)
}

async function onDelete(it: JournalItem) {
  if (!it.entry) return
  error.value = ''
  try {
    const gone = await sessions.deleteJournal(it.entry.id)
    entries.value = entries.value.filter((x) => x.id !== gone.id)
    stored.value = stored.value.map((s) => (s.journalId === gone.id ? { ...s, journalId: null, mood: null } : s))
    offerUndo('Anotação excluída', () => {
      sessions.saveJournal({ sessionId: gone.sessionId, text: gone.text, mood: gone.mood, id: gone.id })
        .then(applyEntry)
        .catch((e) => { error.value = e instanceof Error ? e.message : 'Não foi possível desfazer.' })
    })
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Não foi possível excluir a anotação.'
  }
}

function open(it: JournalItem) {
  void router.push({ path: '/agenda', query: { data: dateOf(it) } })
}
</script>

<template>
  <section class="diary" aria-labelledby="diary-h">
    <h1 id="diary-h">Diário</h1>
    <div class="filters">
      <div class="chips" role="group" aria-label="Instrumento">
        <button
          v-for="i in INSTRUMENTS" :key="i.id" type="button" class="chip" :class="{ on: instrument === i.id }"
          :aria-pressed="instrument === i.id" @click="instrument = i.id"
        >{{ i.label }}</button>
      </div>
      <select v-model="trailId" class="ctl" aria-label="Trilha">
        <option value="all">Todas as trilhas</option>
        <option v-for="t in trailOptions" :key="t.id" :value="t.id">{{ t.name }}</option>
      </select>
      <input v-model="query" class="ctl" type="search" placeholder="Buscar nas anotações" aria-label="Buscar nas anotações" />
    </div>
    <div v-if="error" class="err" role="alert">
      <span>{{ error }}</span>
      <button type="button" class="retry" :disabled="loading" @click="load(null)">Tentar de novo</button>
    </div>
    <p v-if="loading && !entries.length" class="muted">Carregando…</p>
    <template v-else-if="!groups.length && !error">
      <p v-if="hasFilters" class="muted">Nenhuma anotação com esses filtros. <button type="button" class="linkbtn" @click="clearFilters">Limpar filtros</button></p>
      <p v-else class="muted">Nenhuma anotação ainda. Ao encerrar um treino você pode registrar como foi.</p>
    </template>
    <div v-for="g in groups" :key="g.date" class="day">
      <h2>{{ g.label }}</h2>
      <ul>
        <JournalEntryCard
          v-for="it in g.items" :key="keyOf(it)" :entry="it.entry" :session="it.session"
          :trail-name="trailName(it.entry?.trailId ?? it.session?.trailId ?? null)"
          :save="(p) => onSave(it, p)" @open="open(it)" @delete="onDelete(it)"
        />
      </ul>
    </div>
    <button v-if="next" type="button" class="more" :disabled="loading" @click="load(next)">Carregar mais</button>
  </section>
</template>

<style scoped>
.diary { flex: 1; min-height: 0; overflow-y: auto; padding: 16px; color: var(--text); display: flex; flex-direction: column; gap: 12px; }
.diary h1 { font-family: var(--font-display); font-size: var(--fs-title-lg); font-weight: 600; margin: 0; }
.filters { display: flex; flex-direction: column; gap: 8px; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { display: inline-flex; align-items: center; min-height: 40px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--line-strong); background: transparent; color: var(--text-soft); font: inherit; cursor: pointer; }
.chip.on { background: var(--surface-2); border-color: var(--text-muted); color: var(--text-strong); }
.ctl { min-height: 40px; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--surface-2); color: var(--text); font: inherit; }
.day h2 { font-size: var(--fs-body); font-weight: 600; color: var(--text-muted); text-transform: capitalize; margin: 8px 0; }
.day ul { display: flex; flex-direction: column; gap: 8px; margin: 0; padding: 0; }
.muted { color: var(--text-muted); font-size: var(--fs-body); }
.err { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; color: var(--text-soft); font-size: var(--fs-body); }
.retry { min-height: 40px; padding: 0 16px; border-radius: 999px; border: 1px solid var(--line-strong); background: var(--surface-2); color: var(--text-strong); font: inherit; font-weight: 600; cursor: pointer; }
.linkbtn { min-height: 40px; padding: 0 4px; border: 0; background: none; color: var(--text-strong); font: inherit; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.retry:focus-visible, .linkbtn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.more { align-self: center; min-height: 40px; padding: 0 16px; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--surface-2); color: var(--text); font: inherit; cursor: pointer; }
.ctl::placeholder { color: var(--text-muted); opacity: 1; }
.chip:focus-visible, .more:focus-visible, .ctl:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
@media (min-width: 768px) {
  .diary { padding: 24px; max-width: 760px; margin: 0 auto; width: 100%; }
  .filters { flex-direction: row; flex-wrap: wrap; align-items: center; }
}
</style>
