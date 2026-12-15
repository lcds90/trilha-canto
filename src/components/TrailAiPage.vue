<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import FullPage from '@/components/FullPage.vue'
import AiQuotaHint from '@/components/AiQuotaHint.vue'
import { useTrailsStore } from '@/stores/trails'
import { usePlayerStore } from '@/stores/player'
import { useAIUsageStore } from '@/stores/aiUsage'
import { createTrail } from '@/lib/trails'
import StageListEditor from '@/components/StageListEditor.vue'
import { applyDrafts, newDraft, type StageDraft } from '@/lib/stages'
import { fillVideos, generateTrail, MAX_NEED_CHARS, normalizeGeneratedTrail, type TrailLevel } from '@/lib/trailAi'
import { searchLibrary } from '@/lib/librarySearch'
import { useVideoLibrary } from '@/composables/useVideoLibrary'
import { INSTRUMENTS } from '@/types'
import type { Instrument, MediaItem, RoadmapNode } from '@/types'
import { INSTRUMENT_ICONS } from '@/lib/instrumentIcons'

/**
 * "Criar trilha com IA": foco (instrumento ativo | Teoria), necessidade, nível e ritmo →
 * Gemini gera etapas/cards; vídeos vêm da biblioteca existente. Sem seção de visibilidade.
 * A cota (AiQuotaHint) bloqueia a geração com ≥90% do limite diário ou minuto cheio.
 */
const emit = defineEmits<{ (e: 'close'): void; (e: 'created'): void }>()

const trails = useTrailsStore()
const player = usePlayerStore()
const usage = useAIUsageStore()
const { lib, favorites } = useVideoLibrary()

const focusOptions = computed<Instrument[]>(() => trails.activeInstrument === 'teoria' ? ['teoria'] : [trails.activeInstrument, 'teoria'])
const focus = ref<Instrument>(trails.activeInstrument)
const need = ref('')
const level = ref<TrailLevel>('iniciante')
const minutes = ref<10 | 20 | 30>(20)

const SUGGESTIONS: Record<Instrument, string[]> = {
  canto: ['Alcançar notas agudas', 'Mais fôlego nas frases', 'Afinação', 'Voz mais firme'],
  violao: ['Trocas de acorde mais rápidas', 'Batidas e ritmo', 'Pestana', 'Dedilhado'],
  teoria: ['Ler partitura', 'Reconhecer intervalos', 'Montar acordes', 'Campo harmônico'],
  piano: ['Independência das mãos', 'Escalas mais limpas', 'Ler partitura no teclado', 'Acompanhar com acordes'],
}
const LEVELS: { id: TrailLevel; label: string }[] = [
  { id: 'iniciante', label: 'Iniciante' }, { id: 'intermediario', label: 'Intermediário' }, { id: 'avancado', label: 'Avançado' },
]
const label = (i: Instrument) => INSTRUMENTS.find(x => x.id === i)?.label ?? i

function addSuggestion(s: string) {
  const cur = need.value.trim()
  need.value = (cur ? `${cur}, ${s.toLowerCase()}` : s).slice(0, MAX_NEED_CHARS)
}

const loading = ref(false)
const error = ref('')
const preview = ref<{ name: string; nodes: RoadmapNode[] } | null>(null)

async function searchVideo(q: string): Promise<MediaItem | null> {
  const v = searchLibrary(lib.value, { query: q, favorites: favorites.value, stageTitles: {} })[0]
  return v ? { id: `media-${v.videoId}-${Date.now().toString(36)}`, type: 'video', url: `https://www.youtube.com/watch?v=${v.videoId}`, title: v.title, duration: v.duration } : null
}

// Quem define as etapas: a IA, a pessoa, ou a IA sugere e a pessoa ajusta antes dos cards
type Mode = 'auto' | 'mine' | 'suggest'
const MODES: { id: Mode; label: string }[] = [
  { id: 'auto', label: 'IA decide' }, { id: 'mine', label: 'Eu defino' }, { id: 'suggest', label: 'IA sugere, eu ajusto' },
]
const mode = ref<Mode>('auto')
const stages = ref<StageDraft[]>([newDraft()])
const suggested = ref(false)
watch(mode, () => { stages.value = [newDraft()]; suggested.value = false; preview.value = null })
watch(focus, () => { stages.value = stages.value.map(d => ({ ...d, items: [] })); preview.value = null })
/** Pedindo só a sugestão de etapas (primeira chamada do modo "sugere") */
const suggesting = computed(() => mode.value === 'suggest' && !suggested.value)
const showEditor = computed(() => mode.value === 'mine' || (mode.value === 'suggest' && suggested.value))
const actionLabel = computed(() => (suggesting.value ? 'Sugerir etapas' : showEditor.value ? 'Gerar cards' : 'Gerar trilha'))

async function generate() {
  if (loading.value || usage.isNearLimit || !usage.canCall) return
  loading.value = true
  error.value = ''
  usage.recordCall()
  try {
    const drafts = showEditor.value ? stages.value : null
    const titles = drafts?.map((d, i) => d.title.trim() || `Etapa ${i + 1}`)
    const raw = await generateTrail({ focus: focus.value, need: need.value, level: level.value, minutesPerDay: minutes.value, ...(titles ? { stages: titles } : {}) })
    const t = normalizeGeneratedTrail(raw, !!drafts)
    if (!t) { error.value = 'A IA não devolveu uma trilha válida. Tente de novo.'; return }
    if (suggesting.value) {
      stages.value = t.nodes.map(n => ({ ...newDraft(n.title), time: n.time }))
      suggested.value = true
      return
    }
    t.nodes = await fillVideos(t.nodes, searchVideo)
    if (drafts) {
      // Valem as etapas da pessoa; os cards gerados entram pela posição, depois os vinculados
      const { nodes } = applyDrafts([], drafts.map((d, i) => ({ ...d, time: d.time || (t.nodes[i]?.time ?? '') })), trails.items)
      t.nodes = nodes.map((n, i) => ({ ...n, exercises: [...(t.nodes[i]?.exercises ?? []), ...n.exercises] }))
    }
    preview.value = t
  } catch (e) {
    console.error(e)
    error.value = 'Não foi possível gerar a trilha agora. Tente de novo em instantes.'
  } finally {
    loading.value = false
  }
}

const saving = ref(false)
function save(edit: boolean) {
  const p = preview.value
  if (!p || saving.value) return
  saving.value = true
  const t = createTrail({ name: p.name, instrument: focus.value, origin: 'ai', nodes: p.nodes, aiPrompt: need.value.trim() })
  trails.add(t)
  trails.activate(t.id)
  player.activeNodeIndex = 0
  if (edit) player.editModeNodeId = t.nodes[0]?.id ?? null
  emit('created')
}

const cardCount = computed(() => preview.value?.nodes.reduce((a, n) => a + n.exercises.length, 0) ?? 0)
</script>

<template>
  <FullPage title="Criar trilha com IA" subtitle="Conte o que quer melhorar e a IA monta as etapas para você." back-label="Voltar" title-id="ta-title" width="read" autofocus="#ta-need" @close="emit('close')">
    <div class="ta">
      <section class="ta-sec">
        <h2 class="ta-h"><span class="ta-n">1</span> Foco</h2>
        <div class="ta-focus" role="radiogroup" aria-label="Foco">
          <button v-for="i in focusOptions" :key="i" type="button" role="radio" :aria-checked="focus === i" class="ta-card" :class="{ on: focus === i }" @click="focus = i">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="INSTRUMENT_ICONS[i]" /></svg>
            {{ label(i) }}
          </button>
        </div>
      </section>

      <section class="ta-sec">
        <h2 class="ta-h"><label for="ta-need"><span class="ta-n">2</span> O que você quer melhorar?</label></h2>
        <textarea id="ta-need" v-model="need" class="ta-text" rows="4" :maxlength="MAX_NEED_CHARS" placeholder="Ex.: quero cantar músicas mais agudas sem forçar a voz" />
        <div class="ta-row">
          <div class="ta-chips">
            <button v-for="s in SUGGESTIONS[focus]" :key="s" type="button" class="chip" @click="addSuggestion(s)">+ {{ s }}</button>
          </div>
          <span class="ta-count" aria-live="polite">{{ need.length }}/{{ MAX_NEED_CHARS }}</span>
        </div>
      </section>

      <section class="ta-sec">
        <h2 class="ta-h"><span class="ta-n">3</span> Nível e ritmo</h2>
        <div class="ta-seg" role="radiogroup" aria-label="Nível">
          <button v-for="l in LEVELS" :key="l.id" type="button" role="radio" :aria-checked="level === l.id" :class="{ on: level === l.id }" @click="level = l.id">{{ l.label }}</button>
        </div>
        <div class="ta-chips" role="radiogroup" aria-label="Minutos por dia">
          <button v-for="m in ([10, 20, 30] as const)" :key="m" type="button" role="radio" :aria-checked="minutes === m" class="chip" :class="{ on: minutes === m }" @click="minutes = m">{{ m }} min/dia</button>
        </div>
      </section>

      <section class="ta-sec">
        <h2 class="ta-h"><span class="ta-n">4</span> Etapas</h2>
        <div class="ta-chips" role="radiogroup" aria-label="Quem define as etapas">
          <button v-for="m in MODES" :key="m.id" type="button" role="radio" :aria-checked="mode === m.id" class="chip" :class="{ on: mode === m.id }" @click="mode = m.id">{{ m.label }}</button>
        </div>
        <StageListEditor v-if="showEditor" v-model="stages" :instrument="focus" />
      </section>

      <AiQuotaHint v-slot="{ disabled, title }">
        <button type="button" class="ta-gen" data-testid="ta-generate" :disabled="disabled || loading" :title="title" @click="generate">
          {{ loading ? 'Gerando…' : actionLabel }}
        </button>
      </AiQuotaHint>
      <p v-if="error" class="ta-err" role="alert">{{ error }}</p>

      <section v-if="preview" class="ta-prev" aria-label="Prévia gerada">
        <p class="ta-tag">PRÉVIA GERADA</p>
        <h3 class="ta-name">{{ preview.name }}</h3>
        <p class="ta-meta">{{ label(focus) }} · {{ preview.nodes.length }} etapas · {{ cardCount }} cards · {{ minutes }} min/dia</p>
        <ol class="ta-stages">
          <li v-for="n in preview.nodes" :key="n.id"><strong>{{ n.title }}</strong><span v-if="n.time"> · {{ n.time }}</span> <span class="ta-sub">— {{ n.exercises.map(e => e.name).join(', ') }}</span></li>
        </ol>
        <div class="ta-actions">
          <AiQuotaHint v-slot="{ disabled, title }">
            <button type="button" class="btn-ghost" :disabled="disabled || loading" :title="title" @click="generate">Gerar de novo</button>
          </AiQuotaHint>
          <button type="button" class="btn-ghost" :disabled="saving" @click="save(true)">Ajustar etapas manualmente</button>
        </div>
        <button type="button" class="ta-save" data-testid="ta-save" :disabled="saving" @click="save(false)">Salvar e ativar trilha</button>
      </section>
    </div>
  </FullPage>
</template>

<style scoped>
.ta { display: grid; gap: 24px; max-width: 640px; }
.ta-sec { display: grid; gap: 10px; }
.ta-h { margin: 0; font-size: 1rem; color: var(--text-strong); display: flex; align-items: center; gap: 8px; }
.ta-n { display: inline-grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: var(--surface-0); border: 1px solid var(--line-strong); font-size: .8rem; }
.ta-focus { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; }
.ta-card { min-height: 64px; display: flex; align-items: center; gap: 10px; padding: 0 16px; border-radius: 14px; border: 1px solid var(--line-strong); background: var(--surface-0); color: var(--text-soft); font: inherit; font-weight: 600; cursor: pointer; }
.ta-card.on { border-color: var(--text-muted); background: var(--surface-2); color: var(--text-strong); box-shadow: 0 0 0 1px var(--text-muted) inset; }
.ta-text { width: 100%; box-sizing: border-box; padding: 12px 14px; border-radius: 12px; border: 1px solid var(--line-strong); background: var(--surface-0); color: var(--text-strong); font: inherit; resize: vertical; }
.ta-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.ta-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.ta-count { color: var(--text-muted); font-size: .8rem; font-variant-numeric: tabular-nums; white-space: nowrap; }
.chip { min-height: 40px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--line-strong); background: transparent; color: var(--text-soft); font: inherit; cursor: pointer; }
/* Escolha marcada é neutra: o amarelo fica para a ação */
.chip.on { background: var(--surface-2); border-color: var(--text-muted); color: var(--text-strong); font-weight: 700; }
.ta-seg { display: inline-flex; border: 1px solid var(--line-strong); border-radius: 999px; overflow: hidden; width: fit-content; }
.ta-seg button { min-height: 40px; padding: 0 16px; border: 0; background: transparent; color: var(--text-soft); font: inherit; font-weight: 600; cursor: pointer; }
.ta-seg button.on { background: var(--surface-2); color: var(--text-strong); font-weight: 700; }
.ta-gen { min-height: 48px; width: 100%; border-radius: 999px; border: 0; background: #7c3aed; color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
.ta-gen:disabled, .btn-ghost:disabled { opacity: .5; cursor: not-allowed; }
.ta-err { margin: 0; color: #f87171; }
.ta-prev { display: grid; gap: 10px; padding: 18px; border-radius: 16px; border: 1px solid rgba(139, 92, 246, .45); background: rgba(139, 92, 246, .08); }
.ta-tag { margin: 0; font-size: .72rem; letter-spacing: .08em; font-weight: 700; color: #c4b5fd; }
.ta-name { margin: 0; font-size: 1.2rem; color: var(--text-strong); }
.ta-meta, .ta-sub { color: var(--text-muted); font-size: .85rem; margin: 0; }
.ta-stages { margin: 0; padding-left: 20px; display: grid; gap: 6px; color: var(--text-soft); }
.ta-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: flex-start; }
.btn-ghost { min-height: 40px; padding: 0 16px; border-radius: 999px; border: 1px solid var(--line-strong); background: transparent; color: var(--text-soft); font: inherit; font-weight: 600; cursor: pointer; }
.ta-save { min-height: 48px; border-radius: 999px; border: 0; background: var(--accent); color: #1a1500; font: inherit; font-weight: 700; cursor: pointer; }
:is(.ta-card, .chip, .ta-seg button, .ta-gen, .btn-ghost, .ta-save, .ta-text):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
</style>
