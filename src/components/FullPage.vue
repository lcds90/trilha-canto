<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from 'vue'
import { trapTab } from '@/composables/useFocusTrap'

/**
 * Casca das páginas em tela cheia abertas por cima do app (Ofensiva, Importar playlist,
 * Curadoria de canais, Novidades): barra fixa com "Voltar", cabeçalho grande e conteúdo
 * em largura de página. Esc fecha (com animação de saída), o scroll do app fica travado
 * e nenhuma tecla chega aos atalhos globais da prática.
 *
 * Slots: `aside` (números ou ações à direita do título), default (corpo) e
 * `footer` (barra de ações fixa no rodapé).
 */
const props = withDefaults(defineProps<{
  title: string
  subtitle?: string
  /** Rótulo curto na barra superior; padrão = title */
  barTitle?: string
  /** aria-label do botão Voltar */
  backLabel?: string
  /** Largura máxima do conteúdo: 'wide' (1360px, padrão) ou 'read' (960px, texto corrido) */
  width?: 'wide' | 'read'
  titleId?: string
  /** Seletor do elemento que recebe o foco ao abrir */
  autofocus?: string
  /** Devolve false para continuar aberta (ex.: rascunho que a pessoa não quer descartar) */
  beforeClose?: () => boolean
}>(), { width: 'wide', backLabel: 'Voltar às lições', titleId: 'fp-title' })
const emit = defineEmits<{ (e: 'close'): void }>()

const root = ref<HTMLElement | null>(null)
const closing = ref(false)
const reduceMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
function close() {
  if (closing.value) return
  if (props.beforeClose && !props.beforeClose()) return
  if (reduceMotion) return emit('close')
  closing.value = true
  setTimeout(() => emit('close'), 180)
}
defineExpose({ close, root })

let prevOverflow = ''
function onKeydown(e: KeyboardEvent) {
  e.stopPropagation()
  if (e.key === 'Escape') { e.preventDefault(); close() }
  trapTab(e, root.value)
}
const opener = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null
onMounted(async () => {
  window.addEventListener('keydown', onKeydown, true)
  prevOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  await nextTick()
  const target = props.autofocus ? root.value?.querySelector<HTMLElement>(props.autofocus) : null
  ;(target ?? root.value?.querySelector<HTMLElement>('.fp-back'))?.focus({ preventScroll: true })
})
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown, true)
  document.body.style.overflow = prevOverflow
  opener?.focus?.()
})
</script>

<template>
  <Teleport to="body">
    <div ref="root" class="fp" :class="{ closing }" role="dialog" aria-modal="true" :aria-labelledby="titleId">
      <div class="fp-bar">
        <button type="button" class="fp-back" :aria-label="backLabel" @click="close">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
          <span>Voltar</span>
        </button>
        <span class="fp-bar-title">{{ barTitle ?? title }}</span>
        <kbd class="fp-esc" aria-hidden="true">Esc</kbd>
      </div>

      <div class="fp-sheet" :class="`w-${width}`">
        <header class="fp-head">
          <div class="fp-head-main">
            <slot name="lead" />
            <div class="fp-head-text">
              <h2 :id="titleId" class="fp-title"><slot name="title">{{ title }}</slot></h2>
              <p v-if="subtitle || $slots.subtitle" class="fp-sub"><slot name="subtitle">{{ subtitle }}</slot></p>
            </div>
          </div>
          <div v-if="$slots.aside" class="fp-aside"><slot name="aside" /></div>
        </header>
        <div class="fp-body"><slot /></div>
      </div>

      <footer v-if="$slots.footer" class="fp-foot">
        <div class="fp-foot-inner" :class="`w-${width}`"><slot name="footer" /></div>
      </footer>
    </div>
  </Teleport>
</template>

<style scoped>
/* Página em tela cheia: cobre o app inteiro e rola como um documento */
.fp { position: fixed; inset: 0; z-index: 200; display: flex; flex-direction: column; background: var(--bg, #080a16); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: var(--line-strong) transparent; animation: fp-in .32s cubic-bezier(0.16, 1, 0.3, 1) both; }
.fp.closing { animation: fp-out .18s ease-in both; }
@keyframes fp-in { from { opacity: 0; transform: translateY(16px); } }
@keyframes fp-out { to { opacity: 0; transform: translateY(10px); } }
@media (prefers-reduced-motion: reduce) {
  .fp { animation-name: fp-fade; }
  .fp.closing { animation-name: fp-fade-out; }
  @keyframes fp-fade { from { opacity: 0; } }
  @keyframes fp-fade-out { to { opacity: 0; } }
}

.fp-bar { position: sticky; top: 0; z-index: 10; flex: none; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px; padding: 10px 16px; padding-top: calc(10px + env(safe-area-inset-top)); background: var(--bg, #080a16); border-bottom: 1px solid var(--line); }
.fp-back { justify-self: start; min-height: 44px; display: inline-flex; align-items: center; gap: 6px; padding: 0 14px 0 8px; border-radius: 999px; background: transparent; border: 1px solid var(--line-strong); color: var(--text-soft); font: inherit; font-weight: 600; cursor: pointer; transition: background .15s, color .15s; }
@media (hover: hover) { .fp-back:hover { background: var(--surface-2); color: var(--text-strong); } }
.fp-back:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.fp-bar-title { text-align: center; font-family: var(--font-display); font-weight: 600; color: var(--text-soft); font-size: var(--fs-body); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fp-esc { justify-self: end; padding: 2px 8px; border: 1px solid var(--line-2); border-radius: 6px; font-size: var(--fs-caption); color: var(--text-muted); }
@media (hover: none) { .fp-esc { display: none; } }

.fp-sheet { flex: 1; width: 100%; margin: 0 auto; padding: 0 clamp(16px, 3vw, 48px) calc(40px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; }
.w-wide { max-width: 1360px; }
.w-read { max-width: 960px; }

.fp-head { display: flex; align-items: center; justify-content: space-between; gap: 24px 48px; flex-wrap: wrap; padding: 32px 0 28px; border-bottom: 1px solid var(--line-2); }
.fp-head-main { display: flex; align-items: center; gap: 18px; min-width: 0; }
.fp-head-text { min-width: 0; }
.fp-title { font-family: var(--font-display); font-size: clamp(1.6rem, 1.1rem + 2vw, 2.4rem); color: var(--text-strong); font-weight: 600; line-height: 1.1; letter-spacing: -0.02em; text-wrap: balance; }
.fp-sub { margin: 6px 0 0; max-width: 60ch; font-size: 1.05rem; color: var(--text-soft); line-height: 1.4; text-wrap: pretty; }
.fp-aside { display: flex; align-items: center; gap: 16px 40px; flex-wrap: wrap; }
.fp-body { padding-top: 28px; min-width: 0; }

/* Rodapé de ações: fixo embaixo, alinhado à mesma largura do conteúdo */
.fp-foot { position: sticky; bottom: 0; z-index: 10; flex: none; background: var(--surface-0); border-top: 1px solid var(--line-2); padding: 12px 0 calc(12px + env(safe-area-inset-bottom)); }
.fp-foot-inner { margin: 0 auto; padding: 0 clamp(16px, 3vw, 48px); }
.fp:has(.fp-foot) .fp-sheet { padding-bottom: 24px; }

@media (max-width: 820px) {
  .fp-head { padding: 24px 0 20px; align-items: flex-start; }
  .fp-head-main { gap: 14px; }
  .fp-body { padding-top: 20px; }
}
/* Telas estreitas: o título grande logo abaixo já nomeia a página */
@media (max-width: 480px) { .fp-bar-title { visibility: hidden; } }
</style>
