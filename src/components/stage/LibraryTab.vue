<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { usePlayerStore } from '@/stores/player'
import { useRoutineStore } from '@/stores/routine'
import { useVideoLibrary } from '@/composables/useVideoLibrary'
import { searchLibrary } from '@/lib/librarySearch'
import { toggleFavorite } from '@/lib/ytLibrary'
import { existingVideoIds } from '@/lib/playlistImport'
import { formatTime } from '@/lib/media'
import { isAdmin, watchChannels, type Channel } from '@/lib/ytCuration'
import YouTubePlayer from '@/components/YouTubePlayer.vue'
import SuggestionsTab from './SuggestionsTab.vue'
import type { LibraryVideo } from '@/lib/libraryPure'

/**
 * Guia "Sugestões" da etapa. Chip "Hoje" (padrão) mostra as sugestões do dia (`SuggestionsTab`);
 * buscar ou filtrar favoritos troca para a biblioteca acumulada, com busca sem acento.
 */

const playerStore = usePlayerStore()
const routineStore = useRoutineStore()
const { lib, favorites, ready } = useVideoLibrary()
const admin = isAdmin()

const node = computed(() => playerStore.activeNode)
const inRoutine = computed(() => existingVideoIds(routineStore.nodes))
const stageTitles = computed(() => Object.fromEntries(routineStore.nodes.map(n => [n.id, n.title])))

const input = ref('')
const query = ref('')
let t: ReturnType<typeof setTimeout> | undefined
watch(input, v => { clearTimeout(t); t = setTimeout(() => (query.value = v), 150) })
const onlyStage = ref(true)
type Mode = 'today' | 'favorites' | 'library'
// Ícones em path SVG (24×24, traço): brilho, estrela, livros
const MODES: { id: Mode; label: string; icon: string }[] = [
  { id: 'today', label: 'Sugestões', icon: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z' },
  { id: 'favorites', label: 'Favoritos', icon: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z' },
  { id: 'library', label: 'Biblioteca', icon: 'M4 4h4v16H4zM10 4h4v16h-4zM15.5 5.2l3.9-1 3.6 14.6-3.9 1z' },
]
const mode = ref<Mode>('today')
const today = computed(() => mode.value === 'today')
const onlyFav = computed(() => mode.value === 'favorites')
const watching = ref<string | null>(null)
// Buscar a partir de "Sugestões" vai para a Biblioteca; voltar para "Sugestões" limpa a busca
watch(input, v => { if (v.trim() && mode.value === 'today') mode.value = 'library' })
watch(mode, m => { if (m === 'today') { input.value = ''; query.value = '' } })

// Etapa sem canal na curadoria e sem vídeo no acervo: busca e abas somem; fica só o convite a adicionar canal
const channels = ref<Channel[]>([])
onUnmounted(watchChannels(l => (channels.value = l)))
const locked = computed(() => {
  const id = node.value?.id
  if (!id) return false
  if (channels.value.some(c => c.active && c.sections.includes(id))) return false
  return !searchLibrary(lib.value, { query: '', stage: id, favorites: favorites.value, includePending: admin, stageTitles: {} }).length
})
watch(locked, l => { if (l) { mode.value = 'today'; input.value = '' } }, { immediate: true })

const stageName = computed(() => node.value?.title ?? 'esta etapa')
const allStagesTip = computed(() => onlyStage.value
  ? `Incluir vídeos das outras etapas, não só de ${stageName.value}`
  : `Mostrando todas as etapas. Desligue para ver só ${stageName.value}`)
const results = computed(() => searchLibrary(lib.value, {
  query: query.value,
  stage: onlyStage.value ? node.value?.id ?? null : null,
  favoritesOnly: onlyFav.value,
  favorites: favorites.value,
  includePending: admin,
  stageTitles: stageTitles.value,
}))
const shown = computed(() => results.value.slice(0, 60))

const added = ref('')
function add(v: LibraryVideo) {
  if (!node.value) return
  routineStore.createCard(node.value.id, {
    kind: 'video',
    name: v.title,
    media: [{ id: `media-${Date.now()}-v`, type: 'video', url: `https://www.youtube.com/watch?v=${v.videoId}`, duration: v.duration || undefined }],
  })
  added.value = `"${v.title}" adicionado à rotina`
  setTimeout(() => (added.value = ''), 3000)
}
</script>

<template>
  <section class="lib" aria-label="Biblioteca de vídeos">
    <Teleport defer to="#list-sticky-head">
      <div v-if="!locked" class="filters">
        <div class="bar">
        <input v-model="input" type="search" class="search" placeholder="Buscar por título, canal ou etapa" aria-label="Buscar na biblioteca" />
        <div class="seg" role="radiogroup" aria-label="O que mostrar">
          <button
            v-for="m in MODES" :key="m.id" type="button" role="radio" class="mode" :class="{ on: mode === m.id }"
            :aria-checked="mode === m.id" :aria-label="m.label" :data-tip="m.label" @click="mode = m.id"
          ><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path :d="m.icon" /></svg><span class="lbl">{{ m.label }}</span></button>
        </div>
        </div>
        <div v-if="!today" class="sub">
          <label class="switch" :data-tip="allStagesTip">
            <input v-model="onlyStage" type="checkbox" role="switch" :aria-description="allStagesTip" :true-value="false" :false-value="true" />
            <span class="track" aria-hidden="true"><span class="knob" /></span>
            Todas as etapas
          </label>
          <span class="count">{{ results.length }} {{ results.length === 1 ? 'vídeo' : 'vídeos' }}</span>
        </div>
      </div>
    </Teleport>
    <SuggestionsTab v-if="today" />
    <ul v-else-if="shown.length">
      <li v-for="v in shown" :key="v.videoId" class="item">
        <div v-if="watching === v.videoId" class="player"><YouTubePlayer :video-id="v.videoId" autoplay /></div>
        <button v-else type="button" class="thumb" :aria-label="`Assistir ${v.title}`" @click="watching = v.videoId">
          <img :src="v.thumb || `https://i.ytimg.com/vi/${v.videoId}/mqdefault.jpg`" alt="" loading="lazy" referrerpolicy="no-referrer" />
          <span v-if="v.duration" class="dur">{{ formatTime(v.duration) }}</span>
        </button>
        <div class="txt">
          <strong>{{ v.title }}</strong>
          <small>{{ v.channel }}<template v-if="!onlyStage"> · {{ v.stages.map(s => stageTitles[s] ?? s).join(', ') }}</template></small>
          <span v-if="v.status === 'pending'" class="pending">pendente</span>
        </div>
        <div class="actions">
          <button type="button" class="btn-ghost" @click="watching = watching === v.videoId ? null : v.videoId">{{ watching === v.videoId ? 'Fechar' : 'Assistir' }}</button>
          <button
            type="button" class="btn-ghost fav" :class="{ on: favorites.has(v.videoId) }" :aria-pressed="favorites.has(v.videoId)"
            :aria-label="favorites.has(v.videoId) ? 'Remover dos favoritos' : 'Favoritar'" @click="toggleFavorite(v.videoId, !favorites.has(v.videoId))"
          ><svg width="18" height="18" viewBox="0 0 24 24" :fill="favorites.has(v.videoId) ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" /></svg></button>
          <button v-if="inRoutine.has(v.videoId)" type="button" class="btn-ghost" disabled>Já na rotina</button>
          <button v-else type="button" class="btn-add" @click="add(v)">Adicionar à rotina</button>
        </div>
      </li>
    </ul>
    <div v-else-if="!today" class="empty">
      <template v-if="!ready">Carregando a biblioteca…</template>
      <template v-else-if="query || onlyFav">{{ onlyFav && !query ? 'Nenhum favorito ainda. Toque na estrela de um vídeo para guardar aqui.' : 'Nada encontrado. Tente outras palavras ou ligue "Todas as etapas".' }}</template>
      <template v-else>Nenhum vídeo ainda — as sugestões diárias vão enchendo a biblioteca.</template>
    </div>
    <p v-if="!today && results.length > shown.length" class="more">Mostrando {{ shown.length }} de {{ results.length }} · refine a busca</p>
    <p v-if="added" class="toast" role="status">{{ added }}</p>
  </section>
</template>

<style scoped>
.lib { display: flex; flex-direction: column; gap: 10px; }
.filters { display: flex; flex-direction: column; gap: 10px; padding: 0 2px 10px; container-type: inline-size; }
/* Mobile: busca em cima, seletor segmentado na largura toda com rótulos por extenso */
.bar { display: flex; flex-direction: column; gap: 8px; }
.search { min-width: 0; min-height: 44px; padding: 0 14px; border-radius: 12px; background: var(--surface-1); border: 1px solid var(--line-3); color: var(--text-strong); font-size: var(--fs-body); }
.search:focus-visible { outline: 2px solid var(--text-dim); outline-offset: 1px; }
.search::placeholder { color: var(--text-muted); }

.seg { display: flex; gap: 2px; padding: 3px; border-radius: 12px; background: var(--surface-1); border: 1px solid var(--line-3); }
.mode {
  position: relative; flex: 1 1 0; min-width: 0; min-height: 36px; padding: 0 10px; border: 0; border-radius: 9px;
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  background: transparent; color: var(--text-dim); font-size: var(--fs-label); font-weight: 600;
  transition: background .15s, color .15s;
}
.mode:hover { color: var(--text-strong); }
/* Seleção neutra: amarelo fica para a etapa ativa e a ação principal (One Light Rule) */
.mode.on { background: var(--surface-2); color: var(--text-strong); }
.mode:focus-visible { outline: 2px solid var(--text-dim); outline-offset: -2px; }
.mode .lbl { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mode svg { flex: none; }
/* Desktop com lista larga: busca e seletor na mesma linha; só ícones, rótulo vira tooltip ancorado
   à direita (não corta na borda). Com a lista estreita, fica empilhado com rótulos para a busca caber. */
@media (hover: hover) and (pointer: fine) and (min-width: 641px) {
@container (min-width: 440px) {
  .bar { flex-direction: row; align-items: stretch; }
  .search { flex: 1; }
  .seg { flex: none; }
  .mode { flex: 0 0 auto; width: 40px; padding: 0; }
  .mode .lbl { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .mode::after {
    content: attr(data-tip); position: absolute; top: calc(100% + 8px); right: -3px; transform: translateY(-4px);
    padding: 5px 8px; border-radius: 6px; background: var(--inverse-bg); border: 0; color: var(--inverse-fg);
    font-size: var(--fs-caption); font-weight: 600; width: max-content; max-width: min(220px, 70vw); white-space: normal; text-align: right; line-height: 1.35; pointer-events: none; opacity: 0; z-index: 20;
    transition: opacity .12s, transform .12s;
  }
  .mode:hover::after, .mode:focus-visible::after { opacity: 1; transform: translateY(0); transition-delay: .25s; }
}
}
/* Lista muito estreita: só o selecionado mostra o rótulo; os outros viram ícone (com tooltip no desktop) */
@container (max-width: 359px) {
  .mode:not(.on) { flex: 0 0 44px; padding: 0; }
  .mode:not(.on) .lbl { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  @media (hover: hover) and (pointer: fine) {
    .mode:not(.on)::after {
      content: attr(data-tip); position: absolute; top: calc(100% + 8px); right: -3px; transform: translateY(-4px);
      padding: 5px 8px; border-radius: 6px; background: var(--inverse-bg); border: 0; color: var(--inverse-fg);
      font-size: var(--fs-caption); font-weight: 600; width: max-content; max-width: min(220px, 70vw); white-space: normal; text-align: right; line-height: 1.35; pointer-events: none; opacity: 0; z-index: 20;
      transition: opacity .12s, transform .12s;
    }
    /* Ancora nas bordas para o tooltip não sair do painel */
    .mode:first-child:not(.on)::after { left: -3px; transform: translateY(-4px); }
    .mode:last-child:not(.on)::after { left: auto; right: -3px; transform: translateY(-4px); }
    .mode:not(.on):hover::after, .mode:not(.on):focus-visible::after { opacity: 1; transition-delay: .25s; }
    .mode:not(.on):hover::after, .mode:not(.on):focus-visible::after { transform: translateY(0); }
    .mode:first-child:not(.on):hover::after, .mode:last-child:not(.on):hover::after,
    .mode:first-child:not(.on):focus-visible::after, .mode:last-child:not(.on):focus-visible::after { transform: translateY(0); }
  }
}
/* Tooltip do switch: explica o que muda, citando a etapa atual */
.switch { position: relative; }
@media (hover: hover) and (pointer: fine) {
  .switch::after {
    content: attr(data-tip); position: absolute; top: calc(100% + 6px); left: 0; transform: translateY(-4px);
    width: max-content; max-width: min(280px, 90cqi); padding: 6px 9px; border-radius: 6px; background: var(--inverse-bg); border: 0;
    color: var(--inverse-fg); font-size: var(--fs-caption); font-weight: 500; line-height: 1.35; white-space: normal;
    pointer-events: none; opacity: 0; z-index: 20; transition: opacity .12s, transform .12s;
  }
  .switch:hover::after, .switch:focus-within::after { opacity: 1; transform: translateY(0); transition-delay: .35s; }
}
@media (prefers-reduced-motion: reduce) { .mode, .mode::after, .switch::after { transition: none; } }
.sub { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.switch { display: inline-flex; align-items: center; gap: 10px; min-height: 40px; cursor: pointer; color: var(--text-soft); font-size: var(--fs-label); font-weight: 600; }
.switch input { position: absolute; opacity: 0; width: 1px; height: 1px; }
.track { position: relative; width: 38px; height: 22px; border-radius: 999px; background: var(--surface-2); border: 1px solid var(--line-2); transition: background .2s, border-color .2s; }
.knob { position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: var(--text-dim); transition: transform .2s, background .2s; }
.switch input:checked + .track { background: var(--text-strong); border-color: var(--text-strong); }
.switch input:checked + .track .knob { transform: translateX(16px); background: var(--surface-2); }
.switch:has(input:checked) { color: var(--text-strong); }
.switch input:focus-visible + .track { outline: 2px solid var(--text-dim); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { .track, .knob { transition: none; } }
.count { font-size: var(--fs-caption); color: var(--text-muted); }
ul { list-style: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: 8px; align-items: start; }
.item { padding: 12px; border-radius: 14px; background: var(--surface-1); border: 1px solid var(--line-3); display: flex; flex-direction: column; gap: 10px; }
.thumb { position: relative; padding: 0; border: 0; border-radius: 10px; overflow: hidden; aspect-ratio: 16/9; background: var(--surface-2); }
.thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.dur { position: absolute; right: 6px; bottom: 6px; padding: 1px 6px; border-radius: 6px; background: rgba(0, 0, 0, .75); color: #fff; font-size: var(--fs-caption); font-weight: 600; }
.player { aspect-ratio: 16/9; border-radius: 10px; overflow: hidden; }
.txt { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.txt strong { color: var(--text-strong); font-size: var(--fs-body); line-height: 1.3; }
.txt small { color: var(--text-dim); font-size: var(--fs-caption); }
.pending { width: fit-content; margin-top: 4px; padding: 1px 8px; border-radius: 999px; border: 1px solid var(--line-2); color: var(--text-muted); font-size: var(--fs-caption); }
.actions { display: flex; gap: 6px; }
.actions button { flex: 1; min-height: 40px; border-radius: 10px; font-weight: 600; font-size: var(--fs-label); }
.actions .fav { flex: 0 0 44px; display: inline-flex; align-items: center; justify-content: center; }
.btn-ghost { background: transparent; border: 1px solid var(--line-2); color: var(--text-soft); }
.btn-ghost:disabled { opacity: .6; }
.fav.on { color: var(--text-strong); border-color: var(--text-dim); background: var(--surface-2); }
.btn-add { background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text-strong); }
.btn-add:hover { border-color: var(--text-dim); }
.empty { padding: 24px; border-radius: 12px; border: 1px dashed var(--line-2); text-align: center; color: var(--text-muted); font-size: var(--fs-body); }
.more { text-align: center; font-size: var(--fs-caption); color: var(--text-muted); }
.toast { font-size: var(--fs-label); color: var(--ok); }
</style>
