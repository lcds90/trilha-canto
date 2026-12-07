<script setup lang="ts">
/** Selo: o exercício guiado registra acertos e rodadas no histórico da Ofensiva (não altera a contagem de dias). */
</script>

<template>
  <p class="tracked" v-tooltip="'Notas certas e rodadas completas aparecem no detalhe do dia, na Ofensiva. A sequência de dias continua contando pelas etapas concluídas.'">
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22c4 0 7-2.7 7-7 0-3-1.6-5.4-3.3-7.2-.4 1.6-1.3 2.7-2.7 3.2.3-3.3-1-6.4-3.5-9-.1 3-1.4 5-3.1 6.9C4.9 10.4 5 12.4 5 15c0 4.3 3 7 7 7Z" /></svg>
    <span>Acertos e rodadas ficam registrados na sua <strong>Ofensiva</strong></span>
  </p>
</template>

<style scoped>
.tracked { display: flex; align-items: center; gap: 6px; margin: 0; font-size: var(--fs-caption); color: var(--text-muted); line-height: 1.4; }
.tracked svg { flex: none; color: var(--warm); }
.tracked strong { color: var(--text-soft); font-weight: 600; }
</style>
