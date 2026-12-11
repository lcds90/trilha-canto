import { createRouter, createWebHistory } from 'vue-router'
import { resolveInitialRoute } from '@/lib/initialRoute'
import { useCalendarStore } from '@/stores/calendar'
import { useAppPrefs } from '@/composables/useAppPrefs'

// App.vue escolhe a tela por route.name; estas rotas só precisam existir
const Screen = { render: () => null }

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    // Abertura: Foco se há horário agora (e a preferência permite), senão Agenda.
    // Pinia já está instalado quando a navegação inicial roda (ver main.ts).
    {
      path: '/',
      redirect: () => resolveInitialRoute({
        now: new Date(),
        trailEvents: useCalendarStore().trailEvents,
        focusOnOpen: useAppPrefs().focusOnOpen.value,
      }),
    },
    { path: '/agenda', name: 'agenda', component: Screen },
    { path: '/foco', name: 'foco', component: Screen },
    { path: '/planos', name: 'planos', component: Screen },
    { path: '/diario', name: 'diario', component: Screen },
    { path: '/perfil', name: 'perfil', component: Screen },
    // Modos livres em tela cheia (fora das lições)
    { path: '/afinador', name: 'afinador', component: () => import('@/views/TunerFullscreen.vue') },
    { path: '/metronomo', name: 'metronomo', component: () => import('@/views/MetronomeFullscreen.vue') },
    { path: '/:pathMatch(.*)*', redirect: '/agenda' },
  ],
})

export default router
