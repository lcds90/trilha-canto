<script setup lang="ts">
/**
 * Navegação das telas cheias (Afinador, Metrônomo).
 * Título no topo da página. Mobile (≤900px): só os extras viram rodapé fixo.
 * Voltar às lições fica no grupo de telas do AppHeader.
 * O slot recebe controles extras (ex.: Livre | Vocalizes do afinador).
 */
defineProps<{ title: string }>()
</script>

<template>
  <nav class="fs-nav" :aria-label="`Navegação: ${title}`">
    <h1>{{ title }}</h1>
    <div v-if="$slots.default" class="extra"><slot /></div>
  </nav>
</template>

<style scoped>
.fs-nav { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.fs-nav h1 { margin: 0; font-family: var(--font-display); font-size: var(--fs-title-lg); font-weight: 700; color: var(--text-strong); }
.extra { margin-left: auto; }

@media (max-width: 900px) {
  /* Mobile: o título fica no topo da página; só os controles extras (ex.: Livre | Vocalizes)
     viram rodapé fixo, ao alcance do polegar. Sem extras (Metrônomo), não há rodapé. */
  .extra {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 40; display: flex; justify-content: center;
    padding: 8px 10px calc(8px + env(safe-area-inset-bottom)); background: var(--surface-0); border-top: 1px solid var(--line);
  }
}
</style>
