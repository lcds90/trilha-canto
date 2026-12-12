<script setup lang="ts">
import { ref } from 'vue'
import { useCalendarStore } from '@/stores/calendar'

const cal = useCalendarStore()
const busy = ref(false)
const error = ref('')

async function connect(again = false) {
  error.value = ''
  busy.value = true
  try {
    await (again ? cal.reconnect() : cal.connect())
  } catch (e) {
    console.error('Falha ao conectar a agenda', e)
    error.value = 'Não foi possível conectar ao Google Agenda. Tente de novo.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="cal">
    <p v-if="cal.tokenState === 'unavailable'" class="status">Agenda indisponível neste ambiente.</p>

    <template v-else>
      <p v-if="cal.tokenState !== 'connected'" class="notice">Ao conectar, o Google vai avisar que este app não é verificado: ele está em modo de teste. Ele só pede para criar a agenda Trilha Musical e ler as suas agendas.</p>

      <div class="row">
        <p v-if="cal.tokenState === 'connected'" class="status ok">Conectada</p>
        <p v-else-if="cal.tokenState === 'needsReconnect'" class="status warn" role="status"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /></svg>A conexão com a agenda expirou. Reconecte para continuar.</p>
        <p v-else class="status">Não conectada</p>

        <button v-if="cal.tokenState === 'disconnected'" type="button" class="btn primary" :disabled="busy" @click="connect()">Conectar Google Agenda</button>
        <button v-else-if="cal.tokenState === 'needsReconnect'" type="button" class="btn primary" :disabled="busy" @click="connect(true)">Reconectar agenda</button>
        <button v-else type="button" class="btn ghost" @click="cal.disconnect()">Desconectar</button>
      </div>

      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <ul v-if="cal.tokenState !== 'disconnected' && cal.calendars.length" class="list" aria-label="Agendas">
        <li v-for="c in cal.calendars" :key="c.id">
          <span class="dot" :style="{ background: c.color }" aria-hidden="true" />
          <span class="name">{{ c.summary }}<em v-if="c.id === cal.trailCalendarId || c.isTrail" class="tag">Trilha Musical</em></span>
          <button
            type="button"
            role="switch"
            class="switch"
            :class="{ on: cal.visibleIds.includes(c.id) }"
            :aria-checked="cal.visibleIds.includes(c.id)"
            :aria-label="`Mostrar ${c.summary}`"
            @click="cal.setVisible(c.id, !cal.visibleIds.includes(c.id))"
          ><span /></button>
        </li>
      </ul>

      <a
        v-if="cal.trailCalendarId"
        class="link"
        :href="`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(cal.trailCalendarId)}`"
        target="_blank"
        rel="noopener"
      >Abrir no Google Agenda</a>
    </template>
  </div>
</template>

<style scoped>
.cal { display: flex; flex-direction: column; gap: 12px; }
.row { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.status { margin: 0; color: var(--text-soft); font-size: var(--fs-body); }
.status.ok { color: var(--ok-ink); }
.status.warn { display: flex; align-items: center; gap: 8px; color: var(--text-strong); }
.status.warn svg { flex: none; color: var(--text-muted); }
.error { margin: 0; color: var(--danger); font-size: var(--fs-label); }
.btn {
  min-height: 44px; padding: 0 16px; border-radius: 10px; background: var(--surface-2); border: 1px solid var(--line-strong);
  color: var(--text-strong); font-size: var(--fs-body); font-weight: 600;
}
.btn:hover:not(:disabled) { background: var(--surface-1); }
.btn:disabled { opacity: .55; }
.btn.ghost { color: var(--text-soft); }
.btn.primary { background: var(--accent); border-color: var(--accent); color: var(--on-accent); font-weight: 700; }
.btn.primary:hover:not(:disabled) { background: var(--accent); filter: brightness(1.06); }
.list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.list li { display: flex; align-items: center; gap: 10px; min-height: 44px; }
.dot { width: 12px; height: 12px; border-radius: 50%; flex-shrink: 0; }
.name { flex: 1; min-width: 0; color: var(--text); font-size: var(--fs-body); overflow-wrap: anywhere; }
.tag { margin-left: 8px; padding: 1px 8px; border-radius: 999px; background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text-muted); font-size: var(--fs-caption); font-style: normal; }
.switch { position: relative; flex-shrink: 0; width: 40px; height: 24px; padding: 2px; border-radius: 999px; background: var(--line-2); border: 0; transition: background-color .15s ease-out; }
/* Área de toque de 44px sem mudar o desenho do interruptor */
.switch::before { content: ''; position: absolute; inset: -10px -4px; }
.switch span { display: block; width: 20px; height: 20px; border-radius: 999px; background: var(--text-muted); transition: transform .15s ease-out, background-color .15s ease-out; }
.switch.on { background: var(--text-muted); }
.switch.on span { transform: translateX(16px); background: var(--text-strong); }
.switch:focus-visible { outline: 2px solid var(--text-muted); outline-offset: 2px; }
.notice { margin: 0; color: var(--text-soft); font-size: var(--fs-label); line-height: 1.6; }
.link { align-self: flex-start; display: inline-flex; align-items: center; min-height: 40px; color: var(--text-strong); font-size: var(--fs-label); text-decoration: underline; text-underline-offset: 3px; }
@media (prefers-reduced-motion: reduce) { .switch, .switch span { transition: none; } }
</style>
