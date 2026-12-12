<script setup lang="ts">
import { useUndo } from '@/composables/useUndo'

const { current, runUndo, dismiss } = useUndo()
</script>

<template>
  <Transition name="toast">
    <div v-if="current" class="undo-toast" role="status" aria-live="polite">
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
.msg { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.undo { height: 40px; padding: 0 14px; border-radius: 10px; border: 0; background: var(--accent); color: var(--on-accent); font-weight: 700; }
.close { width: 40px; height: 40px; border-radius: 10px; border: 0; background: transparent; color: var(--text-muted); font-size: var(--fs-title-lg); }
@media (max-width: 900px) { .undo-toast { bottom: calc(112px + env(safe-area-inset-bottom)); } }
.toast-enter-active, .toast-leave-active { transition: opacity .2s ease-out, transform .25s cubic-bezier(.16, 1, .3, 1); }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translate(-50%, 12px); }
@media (prefers-reduced-motion: reduce) { .toast-enter-active, .toast-leave-active { transition: opacity .15s; } }
</style>
