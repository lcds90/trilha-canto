<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { usePlayerStore } from '@/stores/player'
import { useRoutineStore } from '@/stores/routine'
import { useDailySuggestions } from '@/composables/useDailySuggestions'
import VideoCard from './VideoCard.vue'
import AnimatedNumber from '@/components/AnimatedNumber.vue'
import { collapseEnter, collapseLeave } from '@/composables/listMotion'
import { routineCards } from '@/lib/librarySearch'
import type { SuggestedVideo } from '@/lib/ytPure'
import { watchChannels, type Channel } from '@/lib/ytCuration'
import { useVideoLibrary } from '@/composables/useVideoLibrary'
import { toggleFavorite } from '@/lib/ytLibrary'
import { isAdmin } from '@/lib/ytCuration'
import { useCuratorRequest } from '@/composables/useCuratorRequest'

/** Seção "Sugestões de hoje" do Acervo, com os canais da etapa e o convite a adicionar canal. */

defineProps<{ watching: string | null }>()
const emit = defineEmits<{ (e: 'update:watching', id: string): void; (e: 'add', video: SuggestedVideo): void; (e: 'unarchive', videoId: string): void }>()

const playerStore = usePlayerStore()
const routineStore = useRoutineStore()
const { daily } = useDailySuggestions()

const node = computed(() => playerStore.activeNode)
const list = computed<SuggestedVideo[]>(() => (node.value && daily.value?.sections[node.value.id]) || [])
const title = computed(() => daily.value?.stale && list.value.length
  ? `Sugestões de ${daily.value.day.split('-').reverse().slice(0, 2).join('/')}`
  : 'Sugestões de hoje')
const cards = computed(() => routineCards(routineStore.nodes))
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
const admin = isAdmin()
// `<details>` fecha na hora: `listShown` segura o conteúdo até a animação de saída acabar
const listShown = ref(channelsOpen.value)
const details = ref<HTMLDetailsElement | null>(null)
function toggleChannels() {
  if (!listShown.value) { channelsOpen.value = true; listShown.value = true }
  else listShown.value = false
}
function afterClose() { channelsOpen.value = false }
const { openCurator } = useCuratorRequest()
</script>

<template>
  <section class="sugg" aria-label="Sugestões de vídeos para esta etapa">
    <!-- Teleportado para o bloco fixo do StageView: "Canais" segue visível ao rolar, como o cabeçalho da Rotina -->
    <Teleport defer to="#list-sticky-head">
    <details v-if="stageChannels.length" ref="details" class="channels" :class="{ closing: !listShown }" :open="channelsOpen">
      <summary @click.prevent="toggleChannels">
        <span>Canais · <AnimatedNumber :value="stageChannels.length" /></span>
        <svg class="chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </summary>
      <Transition :css="false" @enter="collapseEnter" @leave="collapseLeave" @after-leave="afterClose">
      <ul v-if="listShown" class="ch-list">
        <li v-for="c in stageChannels" :key="c.channelId">
          <a :href="channelUrl(c.channelId)" target="_blank" rel="noopener" :aria-label="`Abrir o canal ${c.title} no YouTube (nova aba)`">
            <img v-if="c.thumb" :src="c.thumb" alt="" referrerpolicy="no-referrer" />
            <span class="ch-name">{{ c.title }}</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
          </a>
        </li>
      </ul>
      </Transition>
    </details>
    </Teleport>
    <h2 v-if="list.length || stageChannels.length">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></svg>
      {{ title }}
    </h2>
    <p v-if="daily?.stale && list.length" class="stale">As de hoje ainda não saíram</p>
    <ul v-if="list.length">
      <VideoCard
        v-for="v in list" :key="v.videoId" :video="v" :playing="watching === v.videoId" :channel-url="channelLink(v.channel)"
        :favorite="favorites.has(v.videoId)" :routine="cards.get(v.videoId)" @unarchive="emit('unarchive', v.videoId)"
        @play="emit('update:watching', v.videoId)" @add="emit('add', v)" @toggle-favorite="toggleFavorite(v.videoId, !favorites.has(v.videoId))"
      />
    </ul>
    <p v-else-if="stageChannels.length" class="none">Nenhuma sugestão nova hoje.</p>
    <div v-else class="empty">
      <svg class="empty-ico" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="3" /><path d="m10 9 5 3-5 3z" /></svg>
      <strong>{{ node?.title ? `"${node.title}" ainda não tem canais` : 'Esta etapa ainda não tem canais' }}</strong>
      <p>As sugestões do dia são ativadas quando a etapa tem canais do YouTube. {{ admin ? 'Adicione um canal que ensine este tema para começar.' : 'Conhece um canal bom sobre este tema? Sugira para a curadoria.' }}</p>
      <button type="button" class="empty-cta" @click="openCurator">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        {{ admin ? 'Adicionar canal' : 'Sugerir um canal' }}</button>
    </div>
  </section>
</template>

<style scoped>
.sugg { display: flex; flex-direction: column; gap: 10px; }
.channels { border-radius: 10px; border: 1px solid var(--line-2); }
.channels summary { list-style: none; cursor: pointer; min-height: 40px; padding: 0 12px; display: flex; align-items: center; justify-content: space-between; font-size: var(--fs-label); font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--text-dim); }
.channels summary::-webkit-details-marker { display: none; }
.channels .chev { transition: transform .2s; }
.channels[open]:not(.closing) .chev { transform: rotate(180deg); }
/* Aberto, o bloco fixo não pode engolir a tela: a lista de canais rola por dentro */
.ch-list { max-height: min(240px, 35dvh); overflow: hidden auto; overscroll-behavior: contain; list-style: none; padding: 0 8px 8px; display: flex; flex-direction: column; gap: 2px; }
.ch-list a { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 6px; border-radius: 8px; color: var(--text-strong); font-size: var(--fs-body); font-weight: 600; text-decoration: none; }
.ch-list a:hover { background: var(--surface-2); }
.ch-list img { width: 28px; height: 28px; border-radius: 50%; flex: none; }
.ch-list li { min-width: 0; }
.ch-name { flex: 1; min-width: 0; padding: 4px 0; overflow-wrap: anywhere; line-height: 1.3; }
.ch-list svg { color: var(--text-dim); flex: none; }
.ch-link { color: var(--text-dim); font-size: var(--fs-caption); text-decoration: underline; text-underline-offset: 2px; width: fit-content; }
.ch-link:hover { color: var(--text-strong); }
@media (prefers-reduced-motion: reduce) { .channels .chev { transition: none; } }
h2 svg { vertical-align: -3px; margin-right: 2px; color: var(--purple-soft); }
h2 { padding: 0 2px; font-size: var(--fs-label); letter-spacing: .08em; text-transform: uppercase; color: var(--text-dim); font-weight: 600; }
.stale, .none { padding: 0 2px; font-size: var(--fs-label); color: var(--text-muted); }
/* Grade fluida: com a lista larga (desktop) os cards se reorganizam em colunas */
ul { list-style: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: 8px; align-items: start; }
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
</style>
