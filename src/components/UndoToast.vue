<script setup lang="ts">
import { useUndo } from '@/composables/useUndo'

const { current, runUndo, dismiss } = useUndo()
</script>

<template>
  <p class="sr-only" role="status" aria-live="polite">{{ current?.message }}</p>
  <Transition name="toast">
    <div v-if="current" class="undo-toast">
      <span class="msg">{{ current.message }}</span>
      <button v-if="current.undo" type="button" class="undo" @click="runUndo">{{ current.label }}</button>
      <button type="button" class="close" aria-label="Fechar aviso" @click="dismiss">×</button>
    </div>
  </Transition>
</template>

<style scoped>
.undo-toast {
  position: fixed; left: 50%; bottom: calc(24px + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 300;
  display: flex; align-items: center; gap: 8px; max-width: calc(100vw - 32px); padding: 8px 8px 8px 16px; border-radius: 14px;
  background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text); font-size: var(--fs-body);
  box-shadow: var(--shadow-pop);
}
.sr-only { position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.msg { min-width: 0; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.undo { height: 40px; padding: 0 14px; border-radius: 10px; border: 0; background: var(--surface-2); color: var(--text-strong); font-weight: 700; flex: none; }
.close { width: 40px; height: 40px; border-radius: 10px; border: 0; background: transparent; color: var(--text-muted); font-size: var(--fs-title-lg); }
/* acima da barra de abas e do botão Praticar */
@media (max-width: 900px) { .undo-toast { bottom: calc(168px + env(safe-area-inset-bottom)); } }
.toast-enter-active, .toast-leave-active { transition: opacity .2s ease-out, transform .25s cubic-bezier(.16, 1, .3, 1); }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translate(-50%, 12px); }
@media (prefers-reduced-motion: reduce) { .toast-enter-active, .toast-leave-active { transition: opacity .15s; } }
</style>
