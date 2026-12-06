<script setup lang="ts">
/**
 * Navegação das telas cheias (Afinador, Metrônomo).
 * Desktop: cabeçalho no topo. Mobile (≤900px): rodapé fixo, para a pessoa
 * sempre ver em que tela está e poder voltar às lições com o polegar.
 * O slot recebe controles extras (ex.: Livre | Vocalizes do afinador).
 */
import { useRouter } from 'vue-router'

defineProps<{ title: string }>()
const router = useRouter()
</script>

<template>
  <nav class="fs-nav" :aria-label="`Navegação: ${title}`">
    <button type="button" class="back" aria-label="Voltar às lições" @click="router.push('/')">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
      <span class="back-txt">Lições</span>
    </button>
    <h1>{{ title }}</h1>
    <div v-if="$slots.default" class="extra"><slot /></div>
  </nav>
</template>

<style scoped>
.fs-nav { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.fs-nav h1 { margin: 0; font-family: var(--font-display); font-size: var(--fs-title-lg); font-weight: 700; color: var(--text-strong); }
.extra { margin-left: auto; }
.back {
  min-width: 44px; height: 44px; padding: 0 10px; border-radius: 12px; border: 1px solid var(--line-2); background: var(--surface-1); color: var(--text);
  display: inline-flex; align-items: center; justify-content: center; gap: 4px; font: inherit; font-weight: 600; cursor: pointer; transition: background .15s, transform .1s;
}
.back:hover { background: var(--surface-2); }
.back:active { transform: scale(.98); }
.back-txt { display: none; }

@media (max-width: 900px) {
  /* Rodapé de orientação, não de ação: mais baixo e quieto que a barra de prática */
  .fs-nav {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 40; flex-wrap: nowrap; gap: 6px;
    padding: 8px 10px calc(8px + env(safe-area-inset-bottom)); background: var(--surface-0); border-top: 1px solid var(--line);
  }
  .fs-nav h1 { font-size: var(--fs-lead); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .back {
    height: 40px; padding: 0 10px 0 4px; border-color: transparent; background: transparent; color: var(--text-muted);
    font-size: var(--fs-body);
  }
  .back:hover, .back:focus-visible { background: var(--surface-2); color: var(--text); }
  .back-txt { display: inline; }
  /* Divisor fino entre "voltar" e onde a pessoa está */
  .back::after { content: ''; width: 1px; height: 18px; margin-left: 8px; background: var(--line-2); }
}
@media (prefers-reduced-motion: reduce) { .back:active { transform: none; } }
</style>
