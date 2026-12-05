<script setup lang="ts">
import AppLogo from '@/components/AppLogo.vue'

// Splash de abertura: cobre o intervalo entre o F5 e a sessão + dados da nuvem.
// O logo "canta" em loop; a legenda só aparece se a espera passar de ~0,6s,
// para que carregamentos rápidos não pisquem texto na tela.
defineProps<{ message?: string }>()
</script>

<template>
  <div class="splash" role="status" aria-live="polite">
    <div class="splash-logo">
      <AppLogo :size="72" play />
    </div>
    <p class="splash-msg">{{ message ?? 'Abrindo sua trilha…' }}</p>
  </div>
</template>

<style scoped>
.splash {
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 20px;
  padding: 24px;
  background:
    radial-gradient(60% 40% at 50% 42%, rgba(250, 204, 21, .06), transparent 70%),
    var(--bg);
}
.splash-logo {
  border-radius: 18px;
  overflow: hidden;
  animation: splash-in .5s cubic-bezier(.16, 1, .3, 1) both, breathe 2.4s ease-in-out .5s infinite;
}
.splash-msg {
  font-family: var(--font-display);
  font-size: var(--fs-body);
  font-weight: 600;
  letter-spacing: .02em;
  color: var(--text-muted);
  opacity: 0;
  animation: fade-up .4s cubic-bezier(.16, 1, .3, 1) .6s forwards;
}
@keyframes splash-in { from { opacity: 0; transform: scale(.92) } }
@keyframes breathe {
  0%, 100% { box-shadow: 0 6px 18px rgba(250, 204, 21, .12) }
  50% { box-shadow: 0 10px 34px rgba(250, 204, 21, .3) }
}
@keyframes fade-up { from { opacity: 0; transform: translateY(4px) } to { opacity: 1; transform: none } }

@media (min-width: 768px) {
  .splash-msg { font-size: var(--fs-lead); }
}
@media (prefers-reduced-motion: reduce) {
  .splash-logo { animation: none; }
  .splash-msg { animation: none; opacity: 1; }
  .splash-logo :deep(*) { animation: none !important; }
}
</style>
