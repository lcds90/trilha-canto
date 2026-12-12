<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { gsap } from 'gsap'
import { formatTime } from '@/lib/media'
import { reducedMotion } from '@/composables/useCardStagger'
import YouTubePlayer from '@/components/YouTubePlayer.vue'

/**
 * Card de vídeo do Acervo. A miniatura toca (não há botão Assistir/Fechar: pausar é no próprio player).
 * `compact` põe a miniatura pequena ao lado do título; ao tocar, o vídeo abre em largura total.
 */
const props = defineProps<{
  video: { videoId: string; title: string; channel: string; duration?: number; thumb?: string; reason?: string }
  favorite: boolean
  /** o vídeo está num card da rotina */
  routine?: { stage: string; archived: boolean } | null
  playing: boolean
  compact?: boolean
  channelUrl?: string | null
  meta?: string
  pending?: boolean
}>()

// O card compacto cresce ao virar player (e encolhe ao sair) em vez de saltar
const root = ref<HTMLElement | null>(null)
watch(() => props.playing, async () => {
  const el = root.value
  if (!el || !props.compact || reducedMotion()) return
  const from = el.offsetHeight
  await nextTick()
  gsap.fromTo(el, { height: from }, { height: el.offsetHeight, duration: 0.3, ease: 'power3.inOut', clearProps: 'height' })
})

defineEmits<{ (e: 'play'): void; (e: 'add'): void; (e: 'unarchive'): void; (e: 'toggle-favorite'): void }>()
</script>

<template>
  <li ref="root" data-card class="item" :class="{ compact: compact && !playing, archived: routine?.archived }">
    <div class="media">
      <div v-if="playing" class="player"><YouTubePlayer :video-id="video.videoId" autoplay /></div>
      <button v-else type="button" class="thumb" :aria-label="`Assistir ${video.title}`" @click="$emit('play')">
        <img :src="video.thumb || `https://i.ytimg.com/vi/${video.videoId}/mqdefault.jpg`" alt="" loading="lazy" referrerpolicy="no-referrer" />
        <span class="play" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg></span>
        <span v-if="video.duration" class="dur">{{ formatTime(video.duration) }}</span>
      </button>
    </div>
    <div class="txt">
      <strong>{{ video.title }}</strong>
      <a v-if="channelUrl" :href="channelUrl" target="_blank" rel="noopener" class="ch-link">{{ video.channel }}</a>
      <small v-else-if="video.channel">{{ video.channel }}</small>
      <small v-if="meta">{{ meta }}</small>
      <span v-if="pending" class="pending">pendente</span>
      <p v-if="video.reason" class="reason">{{ video.reason }}</p>
    </div>
    <div class="actions">
      <template v-if="routine">
        <span class="in-routine">
          <span v-if="routine.archived" class="arch-tag">Arquivado</span>
          <template v-else>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10" /></svg>
            Na rotina
          </template>
          · {{ routine.stage }}
        </span>
        <button v-if="routine.archived" type="button" class="btn-ghost unarchive" @click="$emit('unarchive')">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="5" rx="1" /><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M12 17v-5M9.5 14.5 12 12l2.5 2.5" /></svg>
          Desarquivar
        </button>
      </template>
      <template v-else>
        <button
          type="button" class="btn-ghost fav" :class="{ on: favorite }" :aria-pressed="favorite"
          :aria-label="favorite ? 'Remover dos salvos' : 'Salvar'" :data-tip="favorite ? 'Remover dos salvos' : 'Salvar'" @click="$emit('toggle-favorite')"
        ><svg width="18" height="18" viewBox="0 0 24 24" :fill="favorite ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M6 4h12v17l-6-4-6 4z" /></svg></button>
        <button type="button" class="btn-add" @click="$emit('add')">Adicionar à rotina</button>
      </template>
    </div>
  </li>
</template>

<style scoped>
.item { min-width: 0; overflow: hidden; border-radius: 14px; background: var(--surface-1); border: 1px solid var(--line-3); display: flex; flex-direction: column; gap: 10px; }
.thumb { position: relative; display: block; width: 100%; padding: 0; border: 0; overflow: hidden; aspect-ratio: 16/9; background: var(--surface-2); }
.thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.thumb:focus-visible { outline: 2px solid var(--text-strong); outline-offset: -2px; }
.play { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; background: rgba(0, 0, 0, .6); color: #fff; }
.dur { position: absolute; right: 6px; bottom: 6px; padding: 1px 6px; border-radius: 6px; background: rgba(0, 0, 0, .75); color: #fff; font-size: var(--fs-caption); font-weight: 600; font-variant-numeric: tabular-nums; }
/* 200px é o mínimo que o player do YouTube aceita sem sobrepor os controles */
.player { width: 100%; aspect-ratio: 16/9; min-height: 200px; }
.txt { display: flex; flex-direction: column; gap: 2px; min-width: 0; padding: 0 12px; overflow-wrap: anywhere; }
.txt strong { color: var(--text-strong); font-size: var(--fs-body); line-height: 1.3; }
.txt small { color: var(--text-dim); font-size: var(--fs-caption); }
.ch-link { display: inline-flex; align-items: center; min-height: 40px; width: fit-content; color: var(--text-dim); font-size: var(--fs-caption); text-decoration: underline; text-underline-offset: 2px; }
.ch-link:hover { color: var(--text-strong); }
.reason { margin-top: 4px; font-size: var(--fs-label); line-height: 1.45; color: var(--text-soft); display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; line-clamp: 3; overflow: hidden; }
.pending { width: fit-content; margin-top: 4px; padding: 1px 8px; border-radius: 999px; border: 1px solid var(--line-2); color: var(--text-muted); font-size: var(--fs-caption); }
.actions { display: flex; align-items: center; gap: 6px; padding: 0 12px 12px; margin-top: auto; }
.actions button { min-height: 40px; border-radius: 10px; font-weight: 600; font-size: var(--fs-label); }
.btn-ghost { background: transparent; border: 1px solid var(--line-2); color: var(--text-soft); }
.fav { flex: 0 0 44px; display: inline-flex; align-items: center; justify-content: center; }
.fav { position: relative; }
/* Acima e à esquerda do botão: o card corta o que passar das bordas */
@media (hover: hover) and (pointer: fine) {
  .fav::after {
    content: attr(data-tip); position: absolute; bottom: calc(100% + 6px); left: 0; transform: translateY(4px);
    width: max-content; padding: 5px 8px; border-radius: 6px; background: var(--surface-1); border: 1px solid var(--line-2); color: var(--text-strong);
    font-size: var(--fs-caption); font-weight: 600; line-height: 1.35; pointer-events: none; opacity: 0; z-index: 2;
    transition: opacity .12s, transform .12s;
  }
  .fav:hover::after, .fav:focus-visible::after { opacity: 1; transform: translateY(0); transition-delay: .25s; }
}
@media (prefers-reduced-motion: reduce) { .fav::after { transition: none; } }
.fav.on { color: var(--text-strong); border-color: var(--text-dim); background: var(--surface-2); }
.btn-add { flex: 1; min-width: 0; white-space: nowrap; background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text-strong); }
.btn-add:hover { border-color: var(--text-dim); }
.unarchive { flex: none; display: inline-flex; align-items: center; gap: 6px; padding: 0 12px; }
.arch-tag { padding: 1px 6px; border-radius: 4px; border: 1px solid var(--line-2); font-size: var(--fs-caption); color: var(--text-dim); }
.archived .thumb img { filter: grayscale(1); }
.in-routine { flex: 1; min-width: 0; min-height: 40px; display: inline-flex; align-items: center; gap: 6px; color: var(--text-muted); font-size: var(--fs-label); font-weight: 600; }

.compact { display: grid; grid-template-columns: 112px minmax(0, 1fr); align-content: start; column-gap: 0; }
.compact .media { padding: 12px 0 0 12px; }
.compact .thumb { border-radius: 8px; }
.compact .play { width: 28px; height: 28px; }
.compact .play svg { width: 12px; height: 12px; }
.compact .dur { right: 4px; bottom: 4px; }
.compact .txt { padding: 12px 12px 0 10px; }
.compact .txt strong { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
.compact .actions { grid-column: 1 / -1; }
</style>
