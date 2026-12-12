import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'
import { vTooltip } from './directives/tooltip'
import { initPwa } from './composables/usePwa'
import { initForceUpdate } from './composables/useForceUpdate'

// Inicializa o PWA o quanto antes para capturar o evento `beforeinstallprompt`
initPwa()
initForceUpdate()

const app = createApp(App)

const pinia = createPinia()
app.use(pinia)
app.directive('tooltip', vTooltip)

// E2E: calendário falso em memória injetado pelo Playwright (e2e/fixtures.ts); fora de dev/E2E nada é carregado.
async function bootstrap() {
  const seed = (import.meta.env.DEV || import.meta.env.VITE_E2E === 'true')
    ? (window as { __E2E_CALENDAR__?: import('./lib/fakeCalendar').FakeCalendarSeed }).__E2E_CALENDAR__
    : undefined
  if (seed) {
    const [{ createFakeCalendarDeps }, { setCalendarDeps, useCalendarStore }] = await Promise.all([
      import('./lib/fakeCalendar'),
      import('./stores/calendar'),
    ])
    setCalendarDeps(createFakeCalendarDeps(seed))
    const cal = useCalendarStore(pinia)
    cal.calendars = seed.calendars
    cal.trailCalendarId = seed.trailCalendarId
    cal.visibleIds = seed.calendars.map((c) => c.id)
    // A rota de abertura ('/') decide Foco/Agenda pelos horários: carrega antes de navegar
    // (skipPreload simula a produção, em que os horários chegam depois da montagem)
    if (!seed.skipPreload) await cal.loadWindow(new Date()).catch(() => {})
  }
  app.use(router)
  app.mount('#app')
}
void bootstrap()
