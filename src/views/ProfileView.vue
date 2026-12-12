<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useTheme, type ThemePreference } from '@/composables/useTheme'
import { useVoiceCoach } from '@/composables/useVoiceCoach'
import { AGENDA_VIEWS, useAppPrefs } from '@/composables/useAppPrefs'
import { usePwa } from '@/composables/usePwa'
import { useAppModals } from '@/composables/useAppModals'
import CalendarSettings from '@/components/profile/CalendarSettings.vue'

const route = useRoute()
const appVersion = __APP_VERSION__
const authStore = useAuthStore()
const { preference: themePref, setTheme } = useTheme()
const { isVoiceEnabled, toggleVoice } = useVoiceCoach()
const { agendaView, setAgendaView, autoEnterSlot, focusOnOpen, setAutoEnterSlot, setFocusOnOpen } = useAppPrefs()
const { canInstall, isInstalled, promptInstall } = usePwa()
const { notesUnseen, openImport, openCurator, openNotes } = useAppModals()

const THEMES: Array<{ value: ThemePreference; label: string }> = [
  { value: 'system', label: 'Sistema' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
]

const photoFailed = ref(false)
const initial = computed(() => (authStore.user?.displayName || authStore.user?.email || '?').charAt(0).toUpperCase())

// Âncoras (#agenda, #foco): rola até a seção ao abrir e quando o hash muda
function scrollToHash() {
  const id = route.hash.replace(/^#/, '')
  if (!id) return
  document.getElementById(id)?.scrollIntoView({ block: 'start' })
}
onMounted(() => nextTick(scrollToHash))
watch(() => route.hash, () => nextTick(scrollToHash))

// Sem escolha salva, marca o que este aparelho usa hoje
const shownAgendaView = computed(() => agendaView.value ?? (window.matchMedia?.('(max-width: 768px)').matches ? 'day-grid' : 'week'))
</script>

<template>
  <div class="profile">
    <h1>Perfil</h1>

    <section id="conta" class="card" aria-labelledby="h-conta">
      <h2 id="h-conta">Conta</h2>
      <div v-if="authStore.user" class="account">
        <img v-if="authStore.user.photoURL && !photoFailed" class="photo" :src="authStore.user.photoURL" alt="" referrerpolicy="no-referrer" @error="photoFailed = true" />
        <span v-else class="photo initial" aria-hidden="true">{{ initial }}</span>
        <div class="who">
          <strong v-if="authStore.user.displayName">{{ authStore.user.displayName }}</strong>
          <span class="email">{{ authStore.user.email }}</span>
        </div>
        <button type="button" class="btn danger" @click="authStore.logout()">Sair</button>
      </div>
    </section>

    <section id="aparencia" class="card" aria-labelledby="h-aparencia">
      <h2 id="h-aparencia">Aparência</h2>
      <div class="theme-field" role="radiogroup" aria-labelledby="theme-label">
        <span id="theme-label" class="label">Tema</span>
        <div class="theme-seg">
          <button
            v-for="t in THEMES"
            :key="t.value"
            type="button"
            role="radio"
            :aria-checked="themePref === t.value"
            :class="{ on: themePref === t.value }"
            @click="setTheme(t.value)"
          >
            <svg v-if="t.value === 'system'" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></svg>
            <svg v-else-if="t.value === 'light'" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
            <svg v-else width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></svg>
            {{ t.label }}
          </button>
        </div>
      </div>
    </section>

    <section id="pratica" class="card" aria-labelledby="h-pratica">
      <h2 id="h-pratica">Prática</h2>
      <div class="toggle-row">
        <span class="grow" id="voz-label">Voz do coach <kbd>V</kbd></span>
        <button type="button" role="switch" class="switch" :class="{ on: isVoiceEnabled }" :aria-checked="isVoiceEnabled" aria-labelledby="voz-label" @click="toggleVoice()"><span /></button>
      </div>
    </section>

    <section id="agenda" class="card" aria-labelledby="h-agenda">
      <h2 id="h-agenda">Agenda</h2>
      <div class="theme-field">
        <span id="agenda-view-label" class="label">Abrir a Agenda em</span>
        <div class="theme-seg view-seg" role="radiogroup" aria-labelledby="agenda-view-label">
          <button
            v-for="v in AGENDA_VIEWS"
            :key="v.value"
            type="button"
            role="radio"
            :aria-checked="shownAgendaView === v.value"
            :class="{ on: shownAgendaView === v.value }"
            @click="setAgendaView(v.value)"
          >{{ v.label }}</button>
        </div>
      </div>
      <CalendarSettings />
    </section>

    <section id="foco" class="card" aria-labelledby="h-foco">
      <h2 id="h-foco">Foco</h2>
      <div class="toggle-row">
        <span class="grow" id="auto-label">Entrar sozinho na trilha do horário</span>
        <button type="button" role="switch" class="switch" :class="{ on: autoEnterSlot }" :aria-checked="autoEnterSlot" aria-labelledby="auto-label" @click="setAutoEnterSlot(!autoEnterSlot)"><span /></button>
      </div>
      <div class="toggle-row">
        <span class="grow" id="foco-label">Abrir no Foco durante um horário</span>
        <button type="button" role="switch" class="switch" :class="{ on: focusOnOpen }" :aria-checked="focusOnOpen" aria-labelledby="foco-label" @click="setFocusOnOpen(!focusOnOpen)"><span /></button>
      </div>
    </section>

    <section id="conteudo" class="card" aria-labelledby="h-conteudo">
      <h2 id="h-conteudo">Conteúdo</h2>
      <div class="actions">
        <button type="button" class="btn" @click="openImport">Importar playlist</button>
        <button type="button" class="btn" @click="openCurator">Curadoria de canais</button>
        <button v-if="canInstall && !isInstalled" type="button" class="btn" @click="promptInstall()">Instalar app</button>
      </div>
    </section>

    <section id="sobre" class="card" aria-labelledby="h-sobre">
      <h2 id="h-sobre">Sobre</h2>
      <div class="actions">
        <button type="button" class="btn" @click="openNotes">Novidades<span v-if="notesUnseen" class="new-dot" role="img" aria-label="não lidas" /></button>
      </div>
      <p class="version">Versão {{ appVersion }}</p>
    </section>
  </div>
</template>

<style scoped>
.profile {
  flex: 1; min-height: 0; width: 100%; max-width: 760px; margin: 0 auto; padding: 24px 16px 32px;
  display: flex; flex-direction: column; gap: 16px; color: var(--text); overflow-y: auto;
}
h1 { font-family: var(--font-display); font-size: var(--fs-title-lg); font-weight: 600; color: var(--text-strong); margin: 0; }
.card {
  padding: 18px; border-radius: 16px; background: var(--surface-1); border: 1px solid var(--line-2);
  display: flex; flex-direction: column; gap: 12px; scroll-margin-top: 80px;
}
h2 { margin: 0; font-size: var(--fs-label); font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--text-muted); }
.account { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
.photo { width: 56px; height: 56px; border-radius: 999px; object-fit: cover; border: 2px solid var(--line-strong); flex-shrink: 0; }
.photo.initial { display: grid; place-items: center; background: var(--surface-2); color: var(--text-soft); font-weight: 700; font-size: 22px; }
.who { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.who strong { color: var(--text-strong); font-size: var(--fs-body); }
.email { color: var(--text-muted); font-size: var(--fs-label); overflow-wrap: anywhere; }
.btn {
  min-height: 44px; padding: 0 16px; border-radius: 10px; background: var(--surface-2); border: 1px solid var(--line-strong);
  color: var(--text-strong); font-size: var(--fs-body); font-weight: 600; display: inline-flex; align-items: center; gap: 8px;
}
.btn:hover { background: var(--surface-1); }
.btn.danger { color: var(--danger); }
.actions { display: flex; flex-wrap: wrap; gap: 8px; }
.new-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); }
.label { font-size: var(--fs-caption); color: var(--text-muted); }
.theme-field { display: flex; flex-direction: column; gap: 6px; }
.theme-seg { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px; padding: 3px; border-radius: 10px; background: var(--surface-2); border: 1px solid var(--line-2); }
.theme-seg button {
  min-height: 44px; padding: 0 6px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
  border: 0; border-radius: 7px; background: transparent; color: var(--text-muted); font-size: var(--fs-caption); font-weight: 600;
  transition: background-color .15s ease-out, color .15s ease-out;
}
.theme-seg button:hover { background: var(--surface-1); color: var(--text); }
.theme-seg button.on { background: var(--surface-1); color: var(--text-strong); box-shadow: 0 1px 2px rgba(0, 0, 0, .18); }
.view-seg { grid-template-columns: repeat(4, 1fr); }
@media (max-width: 600px) { .view-seg { grid-template-columns: repeat(2, 1fr); } }
.toggle-row { display: flex; align-items: center; gap: 12px; min-height: 44px; }
.grow { flex: 1; font-size: var(--fs-body); }
kbd { margin-left: 6px; min-width: 22px; padding: 1px 6px; color: var(--text-muted); font-size: var(--fs-caption); }
@media (pointer: coarse) { kbd { display: none; } }
.switch { position: relative; flex-shrink: 0; width: 40px; height: 24px; padding: 2px; border-radius: 999px; background: var(--line-2); border: 0; transition: background-color .15s ease-out; }
/* Área de toque de 44px sem mudar o desenho do interruptor */
.switch::before { content: ''; position: absolute; inset: -10px -4px; }
.switch span { display: block; width: 20px; height: 20px; border-radius: 999px; background: var(--text-muted); transition: transform .15s ease-out, background-color .15s ease-out; }
.switch.on { background: var(--text-muted); }
.switch.on span { transform: translateX(16px); background: var(--text-strong); }
.switch:focus-visible, .btn:focus-visible, .theme-seg button:focus-visible { outline: 2px solid var(--text-muted); outline-offset: 2px; }
.version { margin: 0; color: var(--text-muted); font-size: var(--fs-label); }
@media (prefers-reduced-motion: reduce) { .switch, .switch span, .theme-seg button { transition: none; } }
</style>
