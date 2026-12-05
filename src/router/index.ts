import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    // Modos livres em tela cheia (fora das lições); App.vue escolhe a tela por route.name
    { path: '/afinador', name: 'afinador', component: () => import('@/views/TunerFullscreen.vue') },
    { path: '/metronomo', name: 'metronomo', component: () => import('@/views/MetronomeFullscreen.vue') },
    {
      path: '/:pathMatch(.*)*',
      name: 'home',
      component: () => import('@/App.vue').catch(() => {}), // dummy component, we don't use router-view
    }
  ],
})

export default router
