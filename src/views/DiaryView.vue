<script setup lang="ts">
// Casca da tela; o conteúdo entra nas próximas tarefas da v5
</script>

<template>
  <section class="view-shell">
    <h1>Diário</h1>
    <p>Suas sessões e anotações aparecem aqui em breve.</p>
  </section>
</template>

<style scoped>
.view-shell { flex: 1; min-height: 0; padding: 24px; color: var(--text); }
.view-shell h1 { font-family: var(--font-display); font-size: var(--fs-title-lg); font-weight: 600; margin-bottom: 8px; }
.view-shell p { color: var(--text-muted); font-size: var(--fs-body); }
</style>
