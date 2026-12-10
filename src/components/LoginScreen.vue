<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import AppLogo from '@/components/AppLogo.vue'
import TrailShowcaseCard from '@/components/login/TrailShowcaseCard.vue'
import type { DefaultTrailKey } from '@/types'
import { TRAIL_TEMPLATES } from '@/data/trailTemplates'
import { clearPendingTrail, setPendingTrail } from '@/lib/pendingTrail'

const authStore = useAuthStore()

// O logo "canta" uma vez ao abrir a tela; depois, a cada passada do mouse
const logoPlay = ref(false)
onMounted(() => {
  requestAnimationFrame(() => { logoPlay.value = true })
  setTimeout(() => { logoPlay.value = false }, 2200)
})

// Vitrine: as trilhas padrão (só templates estáticos, nada do Firestore antes do login)
const showcase = Object.keys(TRAIL_TEMPLATES) as DefaultTrailKey[]
const NEW_TRAILS: readonly DefaultTrailKey[] = ['piano-essencial']

// A escolha fica pendente e é aplicada depois que o usuário entra
const selected = ref<DefaultTrailKey | null>(null)
function toggle(key: DefaultTrailKey): void {
  if (selected.value === key) {
    selected.value = null
    clearPendingTrail()
  } else {
    selected.value = key
    setPendingTrail(key)
  }
}
</script>

<template>
  <main class="login">
    <div class="login-inner">
      <header class="login-head">
        <div class="login-logo" @mouseenter="logoPlay = true" @mouseleave="logoPlay = false">
          <AppLogo :size="64" :play="logoPlay" />
        </div>
        <h1 class="login-title">Trilha de Aprendizado Musical</h1>
        <p class="login-lead">Entre para abrir sua rotina do dia e manter a ofensiva sincronizada entre os aparelhos.</p>
      </header>

      <section class="showcase" aria-labelledby="showcase-title">
        <h2 id="showcase-title" class="showcase-title">Escolha por onde começar</h2>
        <ul class="showcase-list">
          <li v-for="key in showcase" :key="key" class="showcase-item">
            <TrailShowcaseCard
              :trail-key="key"
              :selected="selected === key"
              :is-new="NEW_TRAILS.includes(key)"
              @select="toggle"
            />
          </li>
        </ul>
      </section>

      <div class="login-action">
        <button
          type="button"
          class="google-btn"
          :disabled="authStore.signingIn"
          :aria-busy="authStore.signingIn"
          @click="authStore.login()"
        >
          <svg class="g-mark" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
          </svg>
          <span>{{ authStore.signingIn ? 'Abrindo o Google…' : 'Entrar com Google' }}</span>
        </button>

        <p v-if="authStore.error" class="login-error" role="alert">
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="1.6" />
            <path d="M10 6v5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
            <circle cx="10" cy="14" r="1.1" fill="currentColor" />
          </svg>
          {{ authStore.error }}
        </p>
      </div>
    </div>
  </main>
</template>

<style scoped>
/* Mobile-first: coluna única, ação no alcance do polegar; cresce com min-width */
.login {
  min-height: 100dvh;
  display: flex;
  justify-content: center;
  padding: max(40px, env(safe-area-inset-top)) 24px max(28px, env(safe-area-inset-bottom));
  background:
    radial-gradient(120% 60% at 50% 0%, var(--surface-1), transparent 70%),
    var(--bg);
}

.login-inner {
  width: 100%;
  max-width: 400px;
  display: flex;
  flex-direction: column;
  gap: 36px;
}

.login-logo {
  display: inline-block;
  margin-bottom: 28px;
}

.login-logo :deep(.logo-tile) { border-radius: 16px; }

.login-title {
  font-family: var(--font-display);
  font-size: var(--fs-display-sm);
  font-weight: 700;
  line-height: 1.08;
  letter-spacing: -0.02em;
  color: var(--text);
}

.login-lead {
  margin-top: 12px;
  font-size: var(--fs-lead);
  color: var(--text-muted);
  max-width: 34ch;
}

.showcase {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.showcase-title {
  font-size: var(--fs-label);
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-dim);
}

.showcase-list {
  list-style: none;
  display: grid;
  gap: 10px;
}

.login-action {
  margin-top: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.google-btn {
  width: 100%;
  min-height: 52px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 0 20px;
  border: 0;
  border-radius: 999px;
  background: var(--accent);
  color: #1A1400;
  font-size: var(--fs-lead);
  font-weight: 700;
  transition: background-color .15s ease, opacity .15s ease;
}

.google-btn:hover:not(:disabled) { background: #FDE047; }
.google-btn:active:not(:disabled) { background: #EAB308; }
.google-btn:disabled { opacity: .7; }

.g-mark {
  width: 22px;
  height: 22px;
  padding: 3px;
  box-sizing: content-box;
  border-radius: 999px;
  background: #fff;
}

.login-error {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: 12px 14px;
  border: 1px solid var(--line-2);
  border-radius: 12px;
  background: var(--surface-1);
  font-size: var(--fs-body);
  color: var(--text);
}

.login-error svg {
  flex: none;
  width: 18px;
  height: 18px;
  margin-top: 1px;
  color: var(--text-muted);
}

@media (min-width: 720px) {
  .login {
    align-items: center;
    padding: 48px;
  }

  .login-inner {
    max-width: 420px;
    gap: 40px;
  }

  .login-logo {
  display: inline-block;
  margin-bottom: 28px;
}

.login-logo :deep(.logo-tile) { border-radius: 16px; }

.login-title { font-size: var(--fs-display); }

  .login-action { margin-top: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .google-btn { transition: none; }
}
</style>
