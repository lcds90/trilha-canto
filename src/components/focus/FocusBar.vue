<script setup lang="ts">
import FocusTools from '@/components/focus/FocusTools.vue'
</script>

<template>
  <div class="focus-bar">
    <FocusTools />
  </div>
</template>

<style scoped>
/* Uma linha no desktop; quando não cabe, o bloco seguinte desce inteiro. Rola com a página. */
.focus-bar { position: relative; z-index: 20; flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; padding: 8px 12px; border-bottom: 1px solid var(--line); background: var(--bg); }
/* Seletor de instrumento aberto: acima da barra do player (z 40) */
.focus-bar:has(.picker) { z-index: 45; }
</style>
