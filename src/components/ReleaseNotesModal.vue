<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { notesBetween, RELEASE_NOTES } from '@/data/releaseNotes'
import ReleaseNoteItem from '@/components/ReleaseNoteItem.vue'
import FullPage from '@/components/FullPage.vue'

/** Novidades: notas de versão (src/data/releaseNotes.ts), da mais recente para a mais antiga. */

// latestOnly: modal aberto sozinho após atualizar, só com o que veio depois de `since`
const props = defineProps<{ latestOnly?: boolean; since?: string | null }>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'see-all'): void }>()
const current = __APP_VERSION__
const dialogEl = ref<HTMLElement | null>(null)
let prevOverflow = ''
const closing = ref(false)
const reduceMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
// No modal (latestOnly) anima a saída antes de emitir close
function close() {
  if (closing.value) return
  if (!props.latestOnly || reduceMotion) return emit('close')
  closing.value = true
  setTimeout(() => emit('close'), 180)
}
const notes = computed(() => {
  if (!props.latestOnly) return RELEASE_NOTES
  return props.since ? notesBetween(RELEASE_NOTES, props.since, current) : RELEASE_NOTES.slice(0, 1)
})

function fmtDate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y!, m! - 1, d!).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
}
// Esc fecha e nenhuma tecla chega aos atalhos globais da prática
function onKeydown(e: KeyboardEvent) {
  e.stopPropagation()
  if (e.key === 'Escape') { e.preventDefault(); close() }
}
// Lista completa usa a casca FullPage (teclado, scroll e foco ficam com ela)
onMounted(async () => {
  if (!props.latestOnly) return
  window.addEventListener('keydown', onKeydown, true)
  prevOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  await nextTick()
  dialogEl.value?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })
})
onUnmounted(() => {
  if (!props.latestOnly) return
  window.removeEventListener('keydown', onKeydown, true)
  document.body.style.overflow = prevOverflow
})
</script>

<template>
  <FullPage v-if="!latestOnly" title="Novidades" title-id="notes-title" width="read" @close="emit('close')">
    <template #subtitle>O que mudou na Trilha a cada versão, da mais recente para a mais antiga.</template>
    <template #aside>
      <div class="version-now"><span class="lbl">Sua versão</span><span class="num">v{{ current }}</span></div>
    </template>
    <ol class="timeline">
      <li v-for="n in notes" :key="n.version" class="release" :class="{ now: n.version === current }">
        <div class="rel-meta">
          <h3 class="num">v{{ n.version }}</h3>
          <time :datetime="n.date">{{ fmtDate(n.date) }}</time>
          <span v-if="n.version === current" class="tag">Atual</span>
        </div>
        <ul class="rel-items">
          <ReleaseNoteItem v-for="(it, i) in n.items" :key="i" :item="it" />
        </ul>
      </li>
    </ol>
  </FullPage>
  <Teleport v-else to="body">
    <div ref="dialogEl" @click.self="latestOnly && close()" class="sheet" :class="{ modal: latestOnly, closing }" role="dialog" aria-modal="true" aria-labelledby="notes-title">
      <div class="notes">
        <header class="head">
          <button type="button" class="close" aria-label="Fechar novidades" @click="close">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
          <div class="head-text">
            <h2 id="notes-title">{{ latestOnly ? 'O que há de novo' : 'Novidades' }}</h2>
            <small>{{ latestOnly ? since ? `Tudo o que mudou da versão ${since} para a ${current}` : `A Trilha foi atualizada para a versão ${current}` : `Você está na versão ${current}` }}</small>
          </div>
        </header>
        <div class="body">
          <section v-for="n in notes" :key="n.version" class="box" :class="{ now: n.version === current }">
            <h3>
              <span>v{{ n.version }}</span>
              <span v-if="n.version === current" class="tag">Atual</span>
              <time :datetime="n.date">{{ fmtDate(n.date) }}</time>
            </h3>
            <ul>
              <ReleaseNoteItem v-for="(it, i) in n.items" :key="i" :item="it" />
            </ul>
          </section>
        </div>
        <footer class="foot">
          <button v-if="latestOnly" type="button" class="btn-ghost" @click="emit('see-all')">Ver todas</button>
          <button type="button" class="btn-primary" @click="close">{{ latestOnly ? 'Entendi' : 'Voltar' }}</button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.sheet { position: fixed; inset: 0; z-index: 200; background: var(--bg, #080816); display: flex; justify-content: center; animation: sheet-in .22s cubic-bezier(0.16, 1, 0.3, 1); }
@keyframes sheet-in { from { opacity: 0; transform: translateY(16px); } }
@media (prefers-reduced-motion: reduce) { .sheet { animation: none; } }
.notes { width: 100%; max-width: 760px; height: 100%; display: flex; flex-direction: column; }
.head { flex: none; display: flex; align-items: center; gap: 12px; padding: calc(14px + env(safe-area-inset-top)) 20px 14px; border-bottom: 1px solid var(--line-2); }
.head-text { min-width: 0; display: flex; flex-direction: column; }
.head-text small { font-size: var(--fs-label); color: var(--text-muted); }
h2 { font-family: var(--font-display); font-size: var(--fs-title-lg); color: var(--text-strong); }
h3 { display: flex; align-items: center; gap: 8px; font-size: var(--fs-body); color: var(--text-strong); }
h3 time { margin-left: auto; font-size: var(--fs-label); font-weight: 400; color: var(--text-muted); }
.tag { padding: 2px 8px; border-radius: 999px; font-size: var(--fs-label); background: var(--accent-tint); color: var(--accent-ink); }
.close { width: 44px; height: 44px; flex: none; display: inline-flex; align-items: center; justify-content: center; border-radius: 10px; background: transparent; border: 1px solid var(--line-strong); color: var(--text-soft); }
.body { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 20px; display: flex; flex-direction: column; gap: 14px; }
.box { padding: 14px; border-radius: 12px; border: 1px solid var(--line-2); background: var(--surface-1); display: flex; flex-direction: column; gap: 8px; }
.box.now { border-color: var(--accent); }
.foot { flex: none; display: flex; justify-content: flex-end; gap: 10px; padding: 12px 20px calc(12px + env(safe-area-inset-bottom)); border-top: 1px solid var(--line-2); background: var(--surface-0); }
.btn-primary { height: 44px; padding: 0 24px; border-radius: 10px; background: var(--accent); border: 0; color: var(--on-accent); font-weight: 700; font-size: var(--fs-body); }
.btn-ghost { height: 44px; padding: 0 18px; border-radius: 10px; background: transparent; border: 1px solid var(--line-strong); color: var(--text-soft); font-weight: 600; font-size: var(--fs-body); }
@media (max-width: 600px) { .btn-primary, .btn-ghost { flex: 1; } }
/* latestOnly: modal centralizado sobre o app desfocado */
.sheet.modal { align-items: center; padding: 16px; background: rgb(8 8 22 / 0.55); backdrop-filter: blur(10px) saturate(1.1); -webkit-backdrop-filter: blur(10px) saturate(1.1); animation: backdrop-in .24s ease-out both; }
.sheet.modal .notes { max-width: 520px; height: auto; max-height: min(640px, calc(100dvh - 32px)); border-radius: 18px; border: 1px solid var(--line-2); background: var(--bg, #080816); box-shadow: 0 24px 64px rgb(0 0 0 / 0.5); overflow: hidden; animation: modal-in .32s cubic-bezier(0.16, 1, 0.3, 1) both; }
.sheet.modal .head { padding-top: 14px; }
.sheet.modal .foot { padding-bottom: 12px; }
.sheet.modal.closing { animation: backdrop-out .18s ease-in both; }
.sheet.modal.closing .notes { animation: modal-out .18s ease-in both; }
@keyframes backdrop-in { from { opacity: 0; } }
@keyframes backdrop-out { to { opacity: 0; } }
@keyframes modal-in { from { opacity: 0; transform: translateY(12px) scale(.94); } }
@keyframes modal-out { to { opacity: 0; transform: translateY(8px) scale(.96); } }
@media (prefers-reduced-motion: reduce) { .sheet.modal, .sheet.modal .notes { animation: none; } }
ul { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 6px; color: var(--text-soft); font-size: var(--fs-body); }

/* Página completa: linha do tempo de versões */
.num { font-family: var(--font-display); font-weight: 700; font-variant-numeric: tabular-nums; color: var(--text-strong); }
.version-now { display: flex; flex-direction: column; gap: 4px; }
.version-now .lbl { font-size: var(--fs-caption); color: var(--text-muted); font-weight: 600; }
.version-now .num { font-size: 2rem; line-height: 1; }
.timeline { list-style: none; margin: 0; padding: 0; }
.release { display: grid; grid-template-columns: 200px minmax(0, 1fr); gap: 12px 40px; padding: 24px 0; border-bottom: 1px solid var(--line); }
.release:first-child { padding-top: 4px; }
.release:last-child { border-bottom: 0; }
.rel-meta { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
.rel-meta h3 { display: block; font-size: 1.5rem; line-height: 1.1; }
.rel-meta time { font-size: var(--fs-label); color: var(--text-muted); }
.release.now .rel-meta h3 { color: var(--accent-ink); }
.rel-items { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 10px; max-width: 68ch; color: var(--text-soft); font-size: 1rem; line-height: 1.55; }
.rel-items li::marker { color: var(--text-dim); }
@media (max-width: 720px) {
  .release { grid-template-columns: 1fr; gap: 10px; padding: 20px 0; }
  .version-now { display: none; } /* a versão atual já vem marcada logo abaixo */
  .rel-meta { flex-direction: row; align-items: baseline; flex-wrap: wrap; gap: 4px 12px; }
}
</style>
