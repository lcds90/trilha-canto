<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { usePlayerStore } from '@/stores/player'
import { useRoutineStore } from '@/stores/routine'
import { useTrailsStore } from '@/stores/trails'
import { useUndo } from '@/composables/useUndo'
import { norm } from '@/lib/libraryPure'
import { useVideoLibrary } from '@/composables/useVideoLibrary'
import { useDailySuggestions } from '@/composables/useDailySuggestions'
import { routineCards, searchLibrary, toHistory, withRoutine, withToday } from '@/lib/librarySearch'
import { toggleFavorite } from '@/lib/ytLibrary'
import { isAdmin, watchChannels, type Channel } from '@/lib/ytCuration'
import SuggestionsTab from './SuggestionsTab.vue'
import VideoCard from './VideoCard.vue'
import AnimatedNumber from '@/components/AnimatedNumber.vue'
import { useCardStagger } from '@/composables/useCardStagger'
import { fadeEnter, fadeLeave, leaveCard } from '@/composables/listMotion'

/**
 * Guia "Acervo" da etapa, lista única: "Sugestões de hoje" (`SuggestionsTab`) e o histórico.
 * Buscar ou ligar "Salvos" (marcados + na rotina) junta tudo em "Resultados".
 */

const playerStore = usePlayerStore()
const routineStore = useRoutineStore()
const trails = useTrailsStore()
const { offerUndo } = useUndo()
const { lib, favorites, ready } = useVideoLibrary()
const { daily } = useDailySuggestions()
const admin = isAdmin()

const node = computed(() => playerStore.activeNode)
const cards = computed(() => routineCards(routineStore.nodes))
const saved = computed(() => new Set([...favorites.value, ...cards.value.keys()]))
const stageTitles = computed(() => Object.fromEntries(routineStore.nodes.map(n => [n.id, n.title])))
const today = computed(() => (node.value && daily.value?.sections[node.value.id]) || [])

const input = ref('')
const query = ref('')
let t: ReturnType<typeof setTimeout> | undefined
watch(input, v => { clearTimeout(t); t = setTimeout(() => (query.value = v.trim()), 150) })
const onlyStage = ref(true)
const onlyFav = ref(false)
const filtering = computed(() => onlyFav.value || !!query.value)
const watching = ref<string | null>(null)

// Etapa sem canal na curadoria e sem vídeo no acervo: busca e histórico somem; fica só o convite a adicionar canal
const channels = ref<Channel[]>([])
onUnmounted(watchChannels(l => (channels.value = l)))
const locked = computed(() => {
  if (trails.library.some(i => i.instrument === trails.activeInstrument)) return false
  const id = node.value?.id
  if (!id) return false
  if (channels.value.some(c => c.active && c.sections.includes(id))) return false
  return !searchLibrary(lib.value, { query: '', stage: id, favorites: favorites.value, includePending: admin, stageTitles: {} }).length
})
watch(locked, l => { if (l) { input.value = ''; query.value = ''; onlyFav.value = false } }, { immediate: true })

const stageName = computed(() => node.value?.title ?? 'esta etapa')
const allStagesTip = computed(() => onlyStage.value
  ? `Incluir vídeos das outras etapas, não só de ${stageName.value}`
  : `Mostrando todas as etapas. Desligue para ver só ${stageName.value}`)
const pool = computed(() => {
  const base = node.value ? withToday(lib.value, today.value, node.value.id) : lib.value
  return onlyFav.value ? withRoutine(base, routineStore.nodes) : base
})
const results = computed(() => {
  const found = searchLibrary(pool.value, {
    query: query.value,
    stage: onlyStage.value ? node.value?.id ?? null : null,
    favoritesOnly: onlyFav.value,
    favorites: saved.value,
    includePending: admin,
    stageTitles: stageTitles.value,
  })
  return filtering.value ? found : toHistory(found, new Set(today.value.map(v => v.videoId)))
})
const shown = computed(() => results.value.slice(0, 60))

// Um player por vez: sai quando a etapa ou o modo muda, ou quando o card deixa a lista
watch([() => node.value?.id, filtering, onlyStage], () => (watching.value = null))
const viewKey = computed(() => JSON.stringify([node.value?.id, onlyFav.value, onlyStage.value, query.value]))
watch(shown, list => {
  const id = watching.value
  if (id && !list.some(v => v.videoId === id) && !(!filtering.value && today.value.some(v => v.videoId === id))) watching.value = null
})

// Biblioteca: itens fora de qualquer rotina, do instrumento ativo; por padrão os da etapa de mesmo nome
const mine = computed(() => {
  const terms = norm(query.value).split(' ').filter(Boolean)
  return trails.library.filter(i => i.instrument === trails.activeInstrument
    && (!onlyStage.value || i.stage === node.value?.title)
    && terms.every(t => norm(`${i.name} ${i.stage}`).includes(t)))
})

function addItem(itemId: string, name: string) {
  if (node.value && routineStore.addFromLibrary(node.value.id, itemId)) toast(`"${name}" adicionado à rotina`)
}

function removeItem(itemId: string, name: string) {
  const item = trails.deleteItem(itemId)
  if (item) offerUndo(`"${name}" apagado`, () => trails.restoreItem(item))
}

// Cascata dos cards: filtro, etapa, resultados, salvar e adicionar (tocar um vídeo não reanima)
const root = ref<HTMLElement | null>(null)
useCardStagger(root, () => JSON.stringify([
  node.value?.id, filtering.value, onlyFav.value, onlyStage.value,
  today.value.map(v => v.videoId), shown.value.map(v => v.videoId),
  [...saved.value], [...cards.value.keys()],
]))

const added = ref('')
function toast(message: string) {
  added.value = message
  setTimeout(() => (added.value = ''), 3000)
}
function add(v: { videoId: string; title: string; duration?: number }) {
  if (!node.value) return
  routineStore.createCard(node.value.id, {
    kind: 'video',
    name: v.title,
    media: [{ id: `media-${Date.now()}-v`, type: 'video', url: `https://www.youtube.com/watch?v=${v.videoId}`, duration: v.duration || undefined }],
  })
  toast(`"${v.title}" adicionado à rotina`)
}
</script>

<template>
  <section ref="root" class="lib" aria-label="Acervo de vídeos">
    <Teleport defer to="#list-sticky-head">
      <div v-if="!locked" class="bar">
        <input v-model="input" type="search" class="search" placeholder="Título, canal ou etapa" aria-label="Buscar no acervo" />
        <button type="button" class="saved" :class="{ on: onlyFav }" :aria-pressed="onlyFav" aria-label="Mostrar só salvos" data-tip="Salvos: marcados e na rotina" @click="onlyFav = !onlyFav">
          <svg width="18" height="18" viewBox="0 0 24 24" :fill="onlyFav ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M6 4h12v17l-6-4-6 4z" /></svg>
        </button>
      </div>
    </Teleport>
    <SuggestionsTab v-if="!filtering" v-model:watching="watching" @add="add" />
    <template v-if="mine.length">
      <div class="head"><h2>Meus itens · {{ mine.length }}</h2></div>
      <ul aria-label="Meus itens">
        <li v-for="i in mine" :key="i.itemId" class="mine">
          <span class="mine-txt"><strong>{{ i.name }}</strong><small>{{ i.stage }}</small></span>
          <button type="button" class="chip-btn" @click="addItem(i.itemId, i.name)">Adicionar à rotina</button>
          <button type="button" class="chip-btn del" :aria-label="`Apagar ${i.name}`" @click="removeItem(i.itemId, i.name)">Apagar</button>
        </li>
      </ul>
    </template>
    <template v-if="!locked">
      <div class="head">
        <h2>
          <svg v-if="onlyFav" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M6 4h12v17l-6-4-6 4z" /></svg>
          <svg v-else-if="!filtering" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2" /></svg>
          {{ onlyFav ? 'Salvos' : filtering ? 'Resultados' : 'Histórico' }} · <AnimatedNumber :value="results.length" /></h2>
        <button type="button" class="chip" :class="{ on: !onlyStage }" :aria-pressed="!onlyStage" :data-tip="allStagesTip" :aria-description="allStagesTip" @click="onlyStage = !onlyStage">Todas as etapas</button>
      </div>
      <TransitionGroup :key="viewKey" tag="ul" :css="false" @leave="leaveCard">
        <VideoCard
          v-for="v in shown" :key="v.videoId" compact :video="v" :playing="watching === v.videoId"
          :favorite="favorites.has(v.videoId)" :routine="cards.get(v.videoId)" :pending="v.status === 'pending'"
          :meta="onlyStage ? undefined : v.stages.map(s => stageTitles[s] ?? s).join(', ')"
          @play="watching = v.videoId" @add="add(v)" @toggle-favorite="toggleFavorite(v.videoId, !favorites.has(v.videoId))"
        />
      </TransitionGroup>
      <p v-if="!shown.length" class="empty">
        <template v-if="!ready">Carregando o acervo…</template>
        <template v-else-if="onlyFav && !query">Nada salvo aqui. Toque no marcador de um vídeo para guardar.</template>
        <template v-else-if="query">Nada encontrado. Tente outras palavras ou ligue "Todas as etapas".</template>
        <template v-else>Nenhum vídeo anterior. As sugestões de cada dia vêm para cá.</template>
      </p>
      <p v-if="results.length > shown.length" class="more">Mostrando {{ shown.length }} de {{ results.length }} · refine a busca</p>
    </template>
    <Transition :css="false" @enter="fadeEnter" @leave="fadeLeave">
      <p v-if="added" class="toast" role="status">{{ added }}</p>
    </Transition>
  </section>
</template>

<style scoped>
.lib { display: flex; flex-direction: column; gap: 10px; }
.bar { display: flex; gap: 8px; }
.search { flex: 1; min-width: 0; height: 40px; padding: 0 12px; border-radius: 10px; background: transparent; border: 1px solid var(--line-2); color: var(--text-strong); font-size: var(--fs-body); }
.search::placeholder { color: var(--text-muted); }
/* Seleção neutra: amarelo fica para a etapa ativa e a ação principal (One Light Rule) */
.saved { position: relative; flex: 0 0 40px; height: 40px; display: inline-flex; align-items: center; justify-content: center; border-radius: 10px; background: transparent; border: 1px solid var(--line-2); color: var(--text-soft); }
.saved:hover { border-color: var(--text-dim); color: var(--text-strong); }
.saved.on { border-color: var(--accent-line); color: var(--text-strong); }
@media (hover: hover) and (pointer: fine) {
  .saved::after {
    content: attr(data-tip); position: absolute; top: calc(100% + 6px); right: 0; transform: translateY(-4px);
    width: max-content; max-width: 220px; padding: 5px 8px; border-radius: 6px; background: var(--surface-1); border: 1px solid var(--line-2); color: var(--text-strong);
    font-size: var(--fs-caption); font-weight: 600; line-height: 1.35; text-align: right; pointer-events: none; opacity: 0; z-index: 20;
    transition: opacity .12s, transform .12s;
  }
  .saved:hover::after, .saved:focus-visible::after { opacity: 1; transform: translateY(0); transition-delay: .25s; }
}
.head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 12px; margin-top: 12px; padding: 0 2px; }
h2 svg { vertical-align: -3px; margin-right: 2px; color: var(--text-dim); }
h2 { font-size: var(--fs-label); letter-spacing: .08em; text-transform: uppercase; color: var(--text-dim); font-weight: 600; }
/* Chip de filtro como os da Rotina; tooltip ancorado à direita */
.chip { position: relative; margin-left: auto; height: 40px; padding: 0 12px; border-radius: 999px; background: var(--surface-1); border: 1px solid var(--line-2); color: var(--text-soft); font-size: var(--fs-label); font-weight: 600; }
.chip.on { background: var(--accent-tint); border-color: var(--accent); color: var(--text-strong); }
@media (hover: hover) and (pointer: fine) {
  .chip::after {
    content: attr(data-tip); position: absolute; top: calc(100% + 8px); right: 0; transform: translateY(-4px);
    width: max-content; max-width: min(260px, 70vw); padding: 5px 8px; border-radius: 6px; background: var(--surface-1); border: 1px solid var(--line-2); color: var(--text-strong);
    font-size: var(--fs-caption); font-weight: 600; line-height: 1.35; text-align: right; pointer-events: none; opacity: 0; z-index: 20;
    transition: opacity .12s, transform .12s;
  }
  .chip:hover::after, .chip:focus-visible::after { opacity: 1; transform: translateY(0); transition-delay: .25s; }
}
@media (prefers-reduced-motion: reduce) { .chip::after, .saved::after { transition: none; } }
ul { list-style: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: 8px; align-items: start; }
.empty { padding: 24px; border-radius: 12px; border: 1px dashed var(--line-2); text-align: center; color: var(--text-muted); font-size: var(--fs-body); text-wrap: pretty; }
.mine { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 12px; border-radius: 14px; background: var(--surface-1); border: 1px solid var(--line-3); }
.mine-txt { flex: 1 1 100%; min-width: 0; display: flex; flex-direction: column; font-size: var(--fs-body); color: var(--text-strong); }
.mine-txt small { font-size: var(--fs-caption); color: var(--text-dim); }
.chip-btn { min-height: 40px; padding: 0 12px; border-radius: 10px; background: transparent; border: 1px solid var(--line-2); color: var(--text-soft); font-size: var(--fs-label); font-weight: 600; }
.chip-btn.del { margin-left: auto; border-color: var(--danger-line); color: var(--danger); }
.more { text-align: center; font-size: var(--fs-caption); color: var(--text-muted); }
.toast { font-size: var(--fs-label); color: var(--ok); }
</style>
