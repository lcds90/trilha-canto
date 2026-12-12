<script setup lang="ts">
/** Seletor de microfone: só aparece quando há mais de um para escolher. */
import type { MicOption } from '@/lib/micDevice'

defineProps<{ options: MicOption[] }>()
const model = defineModel<string | null>({ required: true })
</script>

<template>
  <label v-if="options.length > 1" class="mic-select">
    <span>Microfone</span>
    <select :value="model ?? ''" @change="model = ($event.target as HTMLSelectElement).value || null">
      <option value="">Padrão do sistema</option>
      <option v-for="o in options" :key="o.id" :value="o.id">{{ o.label }}</option>
    </select>
  </label>
</template>

<style scoped>
.mic-select { display: inline-flex; align-items: center; gap: 8px; color: var(--text-muted); font-size: var(--fs-label); font-weight: 600; }
.mic-select select {
  min-height: 44px; max-width: 220px; padding: 0 12px; border-radius: 12px; border: 1px solid var(--line-2);
  background: var(--surface-1); color: var(--text); font: inherit; text-overflow: ellipsis; cursor: pointer;
}
.mic-select select:hover { background: var(--surface-2); }
@media (max-width: 719px) {
  .mic-select { display: flex; flex-direction: column; align-items: stretch; gap: 4px; }
  .mic-select select { width: 100%; max-width: none; font-size: 16px; }
}
</style>
