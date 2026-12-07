<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { usePlayerStore } from '@/stores/player'
import { useRoutineStore } from '@/stores/routine'
import { useDailySuggestions } from '@/composables/useDailySuggestions'
import { existingVideoIds } from '@/lib/playlistImport'
import { formatTime } from '@/lib/media'
import YouTubePlayer from '@/components/YouTubePlayer.vue'
import type { SuggestedVideo } from '@/lib/ytPure'
import { watchChannels, type Channel } from '@/lib/ytCuration'
import { useVideoLibrary } from '@/composables/useVideoLibrary'
import { toggleFavorite } from '@/lib/ytLibrary'
import { isAdmin } from '@/lib/ytCuration'
import { useCuratorRequest } from '@/composables/useCuratorRequest'

/** Guia "Sugestões" da etapa: vídeos do dia escolhidos entre os canais curados. */

const playerStore = usePlayerStore()
const routineStore = useRoutineStore()
const { daily } = useDailySuggestions()

const node = computed(() => playerStore.activeNode)
const list = computed<SuggestedVideo[]>(() => (node.value && daily.value?.sections[node.value.id]) || [])
const freshCount = computed(() => (daily.value && !daily.value.stale ? list.value.length : 0))
const inRoutine = computed(() => existingVideoIds(routineStore.nodes))
const watching = ref<string | null>(null)
const { favorites } = useVideoLibrary()

// Canais da curadoria desta etapa (recolhível; estado lembrado)
const channels = ref<Channel[]>([])
const stopChannels = watchChannels(l => (channels.value = l))
onUnmounted(stopChannels)
const stageChannels = computed(() => channels.value.filter(c => c.active && node.value && c.sections.includes(node.value.id)))
const channelsOpen = ref(localStorage.getItem('sugg-channels-open') === '1')
watch(channelsOpen, v => localStorage.setItem('sugg-channels-open', v ? '1' : '0'))
const channelUrl = (id: string) => `https://www.youtube.com/channel/${id}`
/** Link do canal de um vídeo sugerido (pelo nome, entre os canais curados). */
function channelLink(name: string): string | null {
  const c = channels.value.find(x => x.title === name)
  return c ? channelUrl(c.channelId) : null
}
const added = ref('')
const admin = isAdmin()
const { openCurator } = useCuratorRequest()

function add(v: SuggestedVideo) {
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
  <section class="sugg" aria-label="Sugestões de vídeos para esta etapa">
    <!-- Teleportado para o bloco fixo do StageView: "Canais" segue visível ao rolar, como o cabeçalho da Rotina -->
    <Teleport defer to="#list-sticky-head">
    <p v-if="freshCount" class="sugg-count"><strong>{{ freshCount }}</strong> {{ freshCount === 1 ? 'sugestão nova hoje' : 'sugestões novas hoje' }}</p>
    <details v-if="stageChannels.length" class="channels" :open="channelsOpen" @toggle="channelsOpen = ($event.target as HTMLDetailsElement).open">
      <summary>
        <span>Canais · {{ stageChannels.length }}</span>
        <svg class="chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </summary>
      <ul class="ch-list">
        <li v-for="c in stageChannels" :key="c.channelId">
          <a :href="channelUrl(c.channelId)" target="_blank" rel="noopener" :aria-label="`Abrir o canal ${c.title} no YouTube (nova aba)`">
            <img v-if="c.thumb" :src="c.thumb" alt="" referrerpolicy="no-referrer" />
            <span class="ch-name">{{ c.title }}</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
          </a>
        </li>
      </ul>
    </details>
    </Teleport>
    <p v-if="daily?.stale && list.length" class="stale">Sugestões de {{ daily.day.split('-').reverse().join('/') }} · as de hoje ainda não saíram</p>
    <ul v-if="list.length">
      <li v-for="v in list" :key="v.videoId" class="item">
        <div v-if="watching === v.videoId" class="player"><YouTubePlayer :video-id="v.videoId" autoplay /></div>
        <button v-else type="button" class="thumb" :aria-label="`Assistir ${v.title}`" @click="watching = v.videoId">
          <img :src="`https://i.ytimg.com/vi/${v.videoId}/mqdefault.jpg`" alt="" loading="lazy" referrerpolicy="no-referrer" />
          <span class="dur" v-if="v.duration">{{ formatTime(v.duration) }}</span>
        </button>
        <div class="txt">
          <strong>{{ v.title }}</strong>
          <a v-if="channelLink(v.channel)" :href="channelLink(v.channel)!" target="_blank" rel="noopener" class="ch-link">{{ v.channel }}</a>
          <small v-else>{{ v.channel }}</small>
          <p v-if="v.reason" class="reason">{{ v.reason }}</p>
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
    <div v-else class="empty">
      <svg class="empty-ico" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="3" /><path d="m10 9 5 3-5 3z" /></svg>
      <template v-if="!stageChannels.length">
        <strong>{{ node?.title ? `"${node.title}" ainda não tem canais` : 'Esta etapa ainda não tem canais' }}</strong>
        <p>As sugestões do dia, a biblioteca e os favoritos são ativados quando a etapa tem canais do YouTube. {{ admin ? 'Adicione um canal que ensine este tema para começar.' : 'Conhece um canal bom sobre este tema? Sugira para a curadoria.' }}</p>
        <button type="button" class="empty-cta" @click="openCurator">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          {{ admin ? 'Adicionar canal' : 'Sugerir um canal' }}</button>
      </template>
      <template v-else>
        <strong>Nenhuma sugestão nova hoje</strong>
        <p>{{ stageChannels.length === 1 ? 'O canal desta etapa' : `Os ${stageChannels.length} canais desta etapa` }} não {{ stageChannels.length === 1 ? 'trouxe' : 'trouxeram' }} vídeos novos hoje. Volte amanhã ou explore os favoritos e o acervo.</p>
      </template>
    </div>
    <p v-if="added" class="toast" role="status">{{ added }}</p>
  </section>
</template>

<style scoped>
.sugg-count { margin-bottom: 8px; padding: 0 4px; font-size: var(--fs-label); color: var(--text-muted); text-align: center; }
.sugg-count strong { color: #a78bfa; font-weight: 700; font-variant-numeric: tabular-nums; }
.sugg { display: flex; flex-direction: column; gap: 10px; }
.channels { border-radius: 12px; background: var(--surface-1); border: 1px solid var(--line-3); }
.channels summary { list-style: none; cursor: pointer; min-height: 44px; padding: 0 14px; display: flex; align-items: center; justify-content: space-between; font-size: var(--fs-label); font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--text-dim); }
.channels summary::-webkit-details-marker { display: none; }
.channels .chev { transition: transform .2s; }
.channels[open] .chev { transform: rotate(180deg); }
/* Aberto, o bloco fixo não pode engolir a tela: a lista de canais rola por dentro */
.ch-list { max-height: min(240px, 35dvh); overflow-y: auto; overscroll-behavior: contain; list-style: none; padding: 0 8px 8px; display: flex; flex-direction: column; gap: 2px; }
.ch-list a { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 6px; border-radius: 8px; color: var(--text-strong); font-size: var(--fs-body); font-weight: 600; text-decoration: none; }
.ch-list a:hover { background: var(--surface-2); }
.ch-list img { width: 28px; height: 28px; border-radius: 50%; flex: none; }
.ch-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ch-list svg { color: var(--text-dim); flex: none; }
.ch-link { color: var(--text-dim); font-size: var(--fs-caption); text-decoration: underline; text-underline-offset: 2px; width: fit-content; }
.ch-link:hover { color: var(--text-strong); }
@media (prefers-reduced-motion: reduce) { .channels .chev { transition: none; } }
.stale { font-size: var(--fs-caption); color: var(--text-muted); }
/* Grade fluida: com a lista larga (desktop) os cards se reorganizam em colunas */
ul { list-style: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: 8px; align-items: start; }
.item { padding: 12px; border-radius: 14px; background: var(--surface-1); border: 1px solid var(--line-3); display: flex; flex-direction: column; gap: 10px; }
.thumb { position: relative; padding: 0; border: 0; border-radius: 10px; overflow: hidden; aspect-ratio: 16/9; background: var(--surface-2); }
.thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.dur { position: absolute; right: 6px; bottom: 6px; padding: 1px 6px; border-radius: 6px; background: rgba(0, 0, 0, .75); color: #fff; font-size: var(--fs-caption); font-weight: 600; }
.player { aspect-ratio: 16/9; border-radius: 10px; overflow: hidden; }
.txt { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.txt strong { color: var(--text-strong); font-size: var(--fs-body); line-height: 1.3; }
.txt small { color: var(--text-dim); font-size: var(--fs-caption); }
.reason { margin-top: 4px; font-size: var(--fs-label); color: var(--text-soft); }
.actions { display: flex; gap: 6px; }
.actions button { flex: 1; min-height: 40px; border-radius: 10px; font-weight: 600; font-size: var(--fs-label); }
.btn-ghost { background: transparent; border: 1px solid var(--line-2); color: var(--text-soft); }
.btn-ghost:disabled { opacity: .6; }
.actions .fav { flex: 0 0 44px; display: inline-flex; align-items: center; justify-content: center; }
.fav.on { color: var(--text-strong); border-color: var(--text-dim); background: var(--surface-2); }
.btn-add { background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text-strong); }
.btn-add:hover { border-color: var(--text-dim); }
.empty { padding: 24px; border-radius: 12px; border: 1px dashed var(--line-2); text-align: center; color: var(--text-muted); font-size: var(--fs-body); display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 32px 24px; }
.empty-ico { color: var(--text-muted); margin-bottom: 4px; }
.empty strong { color: var(--text-strong); font-size: var(--fs-body); }
.empty p { margin: 0; max-width: 36ch; line-height: 1.5; text-wrap: pretty; }
.empty-cta {
  margin-top: 8px; min-height: 44px; padding: 0 18px 0 14px; display: inline-flex; align-items: center; gap: 8px;
  border-radius: 999px; border: 1px solid var(--accent); background: var(--accent); color: var(--on-accent);
  font-weight: 700; font-size: var(--fs-label); cursor: pointer; transition: filter .15s, transform .15s;
}
.empty-cta:hover { filter: brightness(1.06); }
.empty-cta:active { transform: translateY(1px); }
.empty-cta:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.toast { font-size: var(--fs-label); color: var(--ok); }
</style>
