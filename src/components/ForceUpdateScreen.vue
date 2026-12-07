<script setup lang="ts">
import ReleaseNoteItem from '@/components/ReleaseNoteItem.vue'
import { computed, onMounted, ref } from 'vue'
import { useForceUpdate } from '@/composables/useForceUpdate'
import AppLogo from '@/components/AppLogo.vue'

// Tela de bloqueio: a versão instalada ficou abaixo da mínima publicada.
// Mesma composição da tela de login, com a "trilha" de versões no lugar das seções.
// mode 'required': abaixo da versão mínima; 'available': nova versão publicada (service worker)
const props = withDefaults(defineProps<{ mode?: 'required' | 'available' }>(), { mode: 'required' })
const { currentVersion, requiredVersion, latestVersion, latestNotes, updating, updateError, applyForcedUpdate } = useForceUpdate()

const isAvailable = computed(() => props.mode === 'available')
const targetVersion = computed(() => (isAvailable.value ? latestVersion.value : requiredVersion.value))
// Só mostra a trilha de versões quando há uma versão-alvo diferente da atual
const showVersions = computed(() => !!targetVersion.value && targetVersion.value !== currentVersion)

const logoPlay = ref(false)
onMounted(() => {
  requestAnimationFrame(() => { logoPlay.value = true })
  setTimeout(() => { logoPlay.value = false }, 2200)
})
</script>

<template>
  <main class="update" aria-labelledby="update-title">
    <div class="update-inner">
      <header class="update-head">
        <div class="update-logo" @mouseenter="logoPlay = true" @mouseleave="logoPlay = false">
          <AppLogo :size="64" :play="logoPlay || updating" />
        </div>
        <h1 id="update-title" class="update-title">{{ isAvailable ? 'Nova versão disponível' : 'Atualize para continuar' }}</h1>
        <p v-if="isAvailable" class="update-lead">
          Uma versão nova da Trilha está pronta. Atualize para continuar a prática;
          leva só alguns segundos.
        </p>
        <p v-else class="update-lead">
          Esta versão da Trilha não é mais compatível. Atualize para abrir a rotina do dia;
          leva só alguns segundos.
        </p>
      </header>

      <ol v-if="showVersions" class="versions" aria-label="Versões">
        <li class="version">
          <span class="version-node" aria-hidden="true">
            <svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="3" fill="currentColor" /></svg>
          </span>
          <span class="version-label">Neste aparelho</span>
          <span class="version-num">{{ currentVersion }}</span>
        </li>
        <li class="version is-target">
          <span class="version-node" aria-hidden="true">
            <svg viewBox="0 0 20 20">
              <path d="M10 15V5M5.5 9.5 10 5l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </span>
          <span class="version-label">{{ isAvailable ? 'Nova versão' : 'Versão necessária' }}</span>
          <span class="version-num">{{ targetVersion ?? '—' }}</span>
        </li>
      </ol>

      <section v-if="latestNotes.length" class="update-notes" aria-labelledby="update-notes-title">
        <h2 id="update-notes-title">O que há de novo</h2>
        <ul>
          <ReleaseNoteItem v-for="(n, i) in latestNotes" :key="i" :item="n" />
        </ul>
      </section>

      <p class="update-safe">
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="M6 15h8.5a3.5 3.5 0 0 0 .4-6.98A5 5 0 0 0 5.2 9.1 3 3 0 0 0 6 15z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
        </svg>
        Sua ofensiva e o progresso de hoje estão salvos na nuvem.
      </p>

      <div class="update-action">
        <button
          type="button"
          class="update-btn"
          :disabled="updating"
          :aria-busy="updating"
          @click="applyForcedUpdate"
        >
          <svg class="update-icon" :class="{ spinning: updating }" viewBox="0 0 20 20" aria-hidden="true">
            <path d="M16 10a6 6 0 1 1-1.76-4.24M16 4v3.5h-3.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          <span>{{ updating ? 'Atualizando…' : 'Atualizar agora' }}</span>
        </button>

        <p v-if="updateError" class="update-error" role="alert">
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="1.6" />
            <path d="M10 6v5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
            <circle cx="10" cy="14" r="1.1" fill="currentColor" />
          </svg>
          {{ updateError }}
        </p>
      </div>
    </div>
  </main>
</template>

<style scoped>
.update-notes { padding: 14px 16px; border-radius: 12px; border: 1px solid var(--line-2); background: var(--surface-1); text-align: left; }
.update-notes h2 { font-size: var(--fs-body); color: var(--text-strong); margin-bottom: 8px; }
.update-notes ul { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 6px; color: var(--text-soft); font-size: var(--fs-body); }
/* Mobile-first: coluna única, ação no alcance do polegar; cresce com min-width */
.update {
  min-height: 100dvh;
  display: flex;
  justify-content: center;
  padding: max(40px, env(safe-area-inset-top)) 24px max(28px, env(safe-area-inset-bottom));
  background:
    radial-gradient(120% 60% at 50% 0%, var(--surface-1), transparent 70%),
    var(--bg);
}

.update-inner {
  width: 100%;
  max-width: 400px;
  display: flex;
  flex-direction: column;
  gap: 32px;
}

.update-logo {
  display: inline-block;
  margin-bottom: 28px;
}

.update-logo :deep(.logo-tile) { border-radius: 16px; }

.update-title {
  font-family: var(--font-display);
  font-size: var(--fs-display-sm);
  font-weight: 700;
  line-height: 1.08;
  letter-spacing: -0.02em;
  color: var(--text);
}

.update-lead {
  margin-top: 12px;
  font-size: var(--fs-lead);
  color: var(--text-muted);
  max-width: 36ch;
}

/* Duas paradas ligadas pela linha tracejada da trilha */
.versions {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 14px;
  position: relative;
}

.versions::before {
  content: '';
  position: absolute;
  left: 15px;
  top: 16px;
  bottom: 16px;
  border-left: 2px dashed var(--line-2);
}

.version {
  display: flex;
  align-items: center;
  gap: 14px;
  position: relative;
}

.version-node {
  flex: none;
  width: 32px;
  height: 32px;
  border-radius: 999px;
  display: grid;
  place-items: center;
  background: var(--surface-2);
  border: 1px solid var(--line-2);
  color: var(--text-dim);
}

.version-node svg { width: 18px; height: 18px; }

.is-target .version-node {
  background: var(--surface-1);
  border-color: var(--line-strong);
  color: var(--text-strong);
}

.version-label {
  flex: 1;
  font-size: var(--fs-body);
  color: var(--text-soft);
}

.version-num {
  font-family: var(--font-display);
  font-size: var(--fs-title);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--text-dim);
}

.is-target .version-num { color: var(--text-strong); }

.update-safe {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  font-size: var(--fs-body);
  color: var(--text-muted);
}

.update-safe svg {
  flex: none;
  width: 18px;
  height: 18px;
  margin-top: 1px;
}

.update-action {
  margin-top: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.update-btn {
  width: 100%;
  min-height: 52px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 0 20px;
  border: 0;
  border-radius: 999px;
  background: var(--accent);
  color: var(--on-accent);
  font-size: var(--fs-lead);
  font-weight: 700;
  transition: background-color .15s ease, opacity .15s ease;
}

.update-btn:hover:not(:disabled) { background: #FDE047; }
.update-btn:active:not(:disabled) { background: #EAB308; }
.update-btn:disabled { opacity: .7; }

.update-icon { width: 20px; height: 20px; }
.update-icon.spinning { animation: spin 1s linear infinite; }

@keyframes spin { to { transform: rotate(360deg); } }

.update-error {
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

.update-error svg {
  flex: none;
  width: 18px;
  height: 18px;
  margin-top: 1px;
  color: var(--text-muted);
}

@media (min-width: 720px) {
  .update {
    align-items: center;
    padding: 48px;
  }

  .update-inner {
    max-width: 420px;
    gap: 36px;
  }

  .update-title { font-size: var(--fs-display); }

  .update-action { margin-top: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .update-btn { transition: none; }
  .update-icon.spinning { animation: none; }
}
</style>
