<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import EmbeddedPage from '@/components/EmbeddedPage.vue'
import FullPage from '@/components/FullPage.vue'
import TrailCreatePage from '@/components/TrailCreatePage.vue'
import TrailAiPage from '@/components/TrailAiPage.vue'
import StagesDialog from '@/components/stage/StagesDialog.vue'
import { useTrailsStore } from '@/stores/trails'
import { useUndo } from '@/composables/useUndo'
import { INSTRUMENTS } from '@/types'
import type { Instrument, Trail } from '@/types'
import { INSTRUMENT_ICONS } from '@/lib/instrumentIcons'
import { availableDefaultTrails, createDefaultTrail } from '@/lib/trails'
import { TRAIL_TEMPLATES } from '@/data/trailTemplates'

/** "Minhas trilhas": lista, filtra por instrumento e gerencia as trilhas (padrão, IA e próprias). */
const props = defineProps<{ initialInstrument?: Instrument | null; embedded?: boolean }>()
const emit = defineEmits<{ (e: 'close'): void }>()
const router = useRouter()
// Embutida na aba Planos: sem Voltar; "sair" leva ao Foco com a trilha ativa
function leave() {
  if (props.embedded) void router.push('/foco')
  else emit('close')
}

const trails = useTrailsStore()
const { offerUndo } = useUndo()

const filter = ref<Instrument | 'all'>(props.initialInstrument ?? 'all')
watch(() => props.initialInstrument, i => { filter.value = i ?? 'all' })
const showHidden = ref(false)
const creating = ref(false)
const creatingAi = ref(false)
const menuFor = ref<string | null>(null)
const editingStages = ref<string | null>(null)
const renaming = ref<string | null>(null)
const renameValue = ref('')
const confirmRestore = ref<string | null>(null)

const instrumentLabel = (i: Instrument) => INSTRUMENTS.find(x => x.id === i)?.label ?? i
const visibleTrails = computed(() => trails.trails.filter(t => (showHidden.value || !t.hidden)
  && (filter.value === 'all' || t.instrument === filter.value)))
const countAll = computed(() => trails.trails.filter(t => showHidden.value || !t.hidden).length)
const offers = computed(() => availableDefaultTrails(trails.trails)
  .filter(k => filter.value === 'all' || TRAIL_TEMPLATES[k].instrument === filter.value))
const hasHidden = computed(() => trails.trails.some(t => t.hidden))
const isActive = (t: Trail) => trails.activeTrail?.id === t.id
const done = (t: Trail) => t.nodes.filter(n => n.completed).length
const pct = (t: Trail) => (t.nodes.length ? Math.round((done(t) / t.nodes.length) * 100) : 0)
const originTag = (t: Trail) => t.origin === 'default' ? 'Padrão' : t.origin === 'ai' ? 'Criada com IA' : 'Criada por você'

function activate(t: Trail) { trails.activate(t.id); leave() }
function startRename(t: Trail) { menuFor.value = null; renaming.value = t.id; renameValue.value = t.name }
function commitRename() {
  if (renaming.value) trails.rename(renaming.value, renameValue.value)
  renaming.value = null
}
function editStages(t: Trail) { menuFor.value = null; editingStages.value = t.id }
function duplicate(t: Trail) { menuFor.value = null; trails.duplicate(t.id) }
function toggleHidden(t: Trail) { menuFor.value = null; trails.hide(t.id, !t.hidden) }
function askRestore(t: Trail) { menuFor.value = null; confirmRestore.value = t.id }
function doRestore() {
  const id = confirmRestore.value
  confirmRestore.value = null
  if (!id) return
  const previous = trails.restore(id)
  offerUndo('Trilha restaurada ao padrão', () => trails.updateNodes(id, previous))
}
function del(t: Trail) {
  menuFor.value = null
  const removed = trails.remove(t.id)
  offerUndo(`Trilha "${removed.name}" excluída`, () => trails.add(removed))
}
function onDocClick(e: MouseEvent) {
  if (!(e.target as HTMLElement).closest('.tp-menu-wrap')) menuFor.value = null
}
onMounted(() => { document.addEventListener('click', onDocClick); trails.trailsPageRequest = null })
onUnmounted(() => document.removeEventListener('click', onDocClick))
</script>

<template>
  <TrailCreatePage v-if="creating" :initial-instrument="filter === 'all' ? undefined : filter" @close="creating = false" @created="leave" />
  <TrailAiPage v-else-if="creatingAi" @close="creatingAi = false" @created="leave" />
  <component
    :is="embedded ? EmbeddedPage : FullPage"
    v-else
    :title="embedded ? 'Planos' : 'Trilhas'"
    subtitle="Escolha, crie e organize suas trilhas de prática."
    title-id="tp-title"
    v-bind="embedded ? {} : { backLabel: 'Voltar', width: 'read' }"
    @close="emit('close')"
  >
    <StagesDialog v-if="editingStages" full :trail-id="editingStages" @close="editingStages = null" />
    <div class="tp-filters" role="group" aria-label="Filtrar por instrumento">
      <button type="button" class="chip" :class="{ on: filter === 'all' }" :aria-pressed="filter === 'all'" @click="filter = 'all'">Todas · {{ countAll }}</button>
      <button v-for="i in INSTRUMENTS" :key="i.id" type="button" class="chip" :class="{ on: filter === i.id }" :aria-pressed="filter === i.id" @click="filter = i.id">{{ i.label }}</button>
      <label v-if="hasHidden" class="tp-hidden-toggle"><input v-model="showHidden" type="checkbox" /> Mostrar ocultas</label>
    </div>

    <p v-if="!visibleTrails.length" class="tp-empty">Nenhuma trilha aqui ainda. Crie uma nova abaixo.</p>
    <ul class="tp-list">
      <li v-for="t in visibleTrails" :key="t.id" class="tp-card" :class="{ active: isActive(t), hidden: t.hidden }" :data-trail="t.id">
        <svg class="tp-ico" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="INSTRUMENT_ICONS[t.instrument]" /></svg>
        <div class="tp-main">
          <div class="tp-name-row">
            <input v-if="renaming === t.id" v-model="renameValue" class="tp-rename" aria-label="Nome da trilha" autofocus @keydown.enter.prevent="commitRename" @keydown.esc.stop.prevent="renaming = null" @blur="commitRename" />
            <strong v-else class="tp-name">{{ t.name }}</strong>
            <span v-if="isActive(t)" class="badge b-active">ATIVA</span>
            <span class="badge" :class="t.origin === 'default' ? 'b-default' : t.origin === 'ai' ? 'b-ai' : 'b-own'">{{ originTag(t) }}</span>
            <span v-if="t.hidden" class="badge b-muted">Oculta</span>
          </div>
          <div class="tp-meta">{{ instrumentLabel(t.instrument) }} · {{ t.nodes.length }} {{ t.nodes.length === 1 ? 'etapa' : 'etapas' }} · hoje {{ done(t) }}/{{ t.nodes.length }}</div>
          <div class="tp-bar" :class="{ full: pct(t) === 100 }" role="progressbar" :aria-valuenow="pct(t)" aria-valuemin="0" aria-valuemax="100" :aria-label="`Progresso de hoje: ${done(t)} de ${t.nodes.length}`"><span :style="{ width: pct(t) + '%' }" /></div>
        </div>
        <button v-if="!isActive(t)" type="button" class="tp-activate" :disabled="t.hidden" @click="activate(t)">Ativar</button>
        <div class="tp-menu-wrap">
          <button type="button" class="tp-more" :aria-label="`Mais ações de ${t.name}`" aria-haspopup="menu" :aria-expanded="menuFor === t.id" @click.stop="menuFor = menuFor === t.id ? null : t.id"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg></button>
          <div v-if="menuFor === t.id" class="tp-menu" role="menu">
            <button type="button" role="menuitem" @click="editStages(t)">Editar etapas</button>
            <button type="button" role="menuitem" @click="startRename(t)">Renomear</button>
            <button type="button" role="menuitem" @click="duplicate(t)">Duplicar</button>
            <button v-if="t.origin === 'default'" type="button" role="menuitem" @click="toggleHidden(t)">{{ t.hidden ? 'Mostrar' : 'Ocultar' }}</button>
            <button v-if="t.origin === 'default'" type="button" role="menuitem" @click="askRestore(t)">Restaurar padrão</button>
            <button v-if="t.origin !== 'default'" type="button" role="menuitem" class="danger" @click="del(t)">Excluir</button>
          </div>
        </div>
      </li>
    </ul>

    <ul v-if="offers.length" class="tp-list tp-offers" aria-label="Trilhas disponíveis">
      <li v-for="k in offers" :key="k" class="tp-card" :data-offer="k">
        <svg class="tp-ico" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="INSTRUMENT_ICONS[TRAIL_TEMPLATES[k].instrument]" /></svg>
        <div class="tp-main">
          <div class="tp-name-row">
            <strong class="tp-name">{{ TRAIL_TEMPLATES[k].name }}</strong>
            <span class="badge b-new">Novo</span>
          </div>
          <div class="tp-meta">{{ instrumentLabel(TRAIL_TEMPLATES[k].instrument) }} · {{ TRAIL_TEMPLATES[k].nodes.length }} etapas</div>
        </div>
        <button type="button" class="tp-activate" @click="trails.add(createDefaultTrail(k))">Adicionar</button>
      </li>
    </ul>

    <div v-if="confirmRestore" class="tp-confirm" role="alertdialog" aria-label="Restaurar padrão">
      <div class="tp-confirm-box">
        <p>Restaurar esta trilha ao padrão? Suas edições nas etapas serão substituídas (dá para desfazer).</p>
        <div class="tp-confirm-actions">
          <button type="button" class="btn-ghost" @click="confirmRestore = null">Cancelar</button>
          <button type="button" class="btn-primary" @click="doRestore">Restaurar</button>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="tp-foot">
        <button type="button" class="btn-primary" @click="creatingAi = true">Criar com IA</button>
        <button type="button" class="btn-ghost" @click="creating = true">Criar do zero</button>
      </div>
    </template>
  </component>
</template>

<style scoped>
.tp-filters { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 20px; }
.chip { min-height: 40px; padding: 0 16px; border-radius: 999px; border: 1px solid var(--line-strong); background: transparent; color: var(--text-soft); font: inherit; font-weight: 600; cursor: pointer; }
.chip.on { background: var(--surface-2); border-color: var(--text-muted); color: var(--text-strong); }
.chip:focus-visible, .tp-activate:focus-visible, .tp-more:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.tp-hidden-toggle { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; color: var(--text-soft); font-size: var(--fs-caption); }
.tp-empty { color: var(--text-muted); }
.tp-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
.tp-card { display: flex; align-items: center; gap: 16px; padding: 16px; border-radius: 16px; border: 1px solid var(--line-2); background: var(--surface-1, var(--surface-0)); }
.tp-card.active { border-color: var(--accent); }
.tp-card.hidden { opacity: .6; }
.tp-ico { flex: none; color: var(--text-soft); }
.tp-main { flex: 1; min-width: 0; }
.tp-name-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.tp-name { color: var(--text-strong); font-family: var(--font-display); font-size: 1.1rem; }
.tp-rename { font: inherit; padding: 4px 8px; border-radius: 8px; border: 1px solid var(--line-strong); background: var(--surface-0); color: var(--text-strong); }
.badge { padding: 2px 10px; border-radius: 999px; font-size: var(--fs-caption); font-weight: 700; border: 1px solid transparent; }
.b-active { background: var(--accent); color: var(--on-accent); }
.b-default { color: var(--text-soft); border-color: var(--line-strong); }
.b-ai { color: var(--purple-soft); border-color: var(--purple); }
.b-own { color: var(--text-soft); border-color: var(--line-strong); }
.b-new { background: var(--surface-2); color: var(--text-strong); border-color: var(--line-strong); }
.tp-offers { margin-top: 12px; }
.b-muted { color: var(--text-muted); border-color: var(--line-strong); }
.tp-meta { margin-top: 4px; color: var(--text-soft); font-size: var(--fs-caption); }
.tp-bar { margin-top: 8px; height: 6px; border-radius: 999px; background: var(--line-2); overflow: hidden; }
.tp-bar span { display: block; height: 100%; background: var(--accent); transition: width .3s; }
.tp-bar.full span { background: var(--ok); }
.tp-activate { min-height: 40px; padding: 0 16px; border-radius: 999px; border: 1px solid var(--line-strong); background: var(--surface-2); color: var(--text-strong); font: inherit; font-weight: 700; cursor: pointer; }
.tp-activate:disabled { opacity: .4; cursor: not-allowed; }
.tp-menu-wrap { position: relative; }
.tp-more { width: 44px; height: 44px; border-radius: 50%; border: 1px solid var(--line-strong); background: transparent; color: var(--text-soft); display: grid; place-items: center; cursor: pointer; }
.tp-menu { position: absolute; right: 0; top: 48px; z-index: 20; min-width: 180px; display: flex; flex-direction: column; padding: 6px; border-radius: 12px; border: 1px solid var(--line-strong); background: var(--surface-0); box-shadow: 0 12px 32px rgb(0 0 0 / .4); }
.tp-menu button { text-align: left; min-height: 40px; padding: 0 12px; border: 0; border-radius: 8px; background: transparent; color: var(--text-strong); font: inherit; cursor: pointer; }
.tp-menu button:hover { background: var(--surface-2); }
.tp-menu .danger { color: var(--danger); }
.tp-confirm { position: fixed; inset: 0; z-index: 250; display: grid; place-items: center; background: rgb(0 0 0 / .55); }
.tp-confirm-box { max-width: 420px; padding: 24px; border-radius: 16px; background: var(--surface-0); border: 1px solid var(--line-strong); color: var(--text-strong); }
.tp-confirm-actions, .tp-foot { display: flex; gap: 12px; justify-content: flex-end; }
.tp-foot { justify-content: center; }
.btn-primary, .btn-ghost { min-height: 44px; padding: 0 22px; border-radius: 999px; font: inherit; font-weight: 700; cursor: pointer; }
.btn-primary { background: var(--accent); border: 1px solid var(--accent); color: var(--on-accent); }
.btn-primary:disabled { opacity: .5; cursor: not-allowed; }
.btn-ghost { background: transparent; border: 1px solid var(--line-strong); color: var(--text-strong); }
@media (max-width: 560px) {
  /* Texto na largura toda; "Ativar" desce para não espremer o nome */
  .tp-card { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 8px 12px; }
  .tp-ico { grid-area: 1 / 1; }
  .tp-main { grid-area: 1 / 2; }
  .tp-menu-wrap { grid-area: 1 / 3; }
  .tp-activate { grid-area: 2 / 2 / auto / -1; justify-self: start; }
  .tp-foot { flex-direction: column; }
}
</style>
