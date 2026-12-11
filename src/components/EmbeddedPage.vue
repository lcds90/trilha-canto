<script setup lang="ts">
/** Versão "na página" do FullPage: sem overlay, voltar ou Esc; usada pela aba Planos. */
defineProps<{ title: string; subtitle?: string; titleId?: string }>()
</script>

<template>
  <section class="ep" :aria-labelledby="titleId">
    <header class="ep-head">
      <h1 :id="titleId" class="ep-title">{{ title }}</h1>
      <p v-if="subtitle" class="ep-sub">{{ subtitle }}</p>
    </header>
    <div class="ep-body"><slot /></div>
    <footer v-if="$slots.footer" class="ep-foot"><slot name="footer" /></footer>
  </section>
</template>

<style scoped>
.ep { flex: 1; min-height: 0; overflow-y: auto; width: 100%; max-width: 760px; margin: 0 auto; padding: 24px; color: var(--text); }
.ep-title { font-family: var(--font-display); font-size: var(--fs-title-lg); font-weight: 600; }
.ep-sub { margin-top: 4px; color: var(--text-muted); font-size: var(--fs-body); }
.ep-head { margin-bottom: 20px; }
.ep-foot { margin-top: 24px; }
</style>
