<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import StageMap from '@/components/stage/StageMap.vue'
import StageView from '@/components/stage/StageView.vue'
import TrailLauncher from '@/components/TrailLauncher.vue'
import { useStartScreen } from '@/composables/useStartScreen'
import { useCalendarStore } from '@/stores/calendar'
import { useSessionsStore } from '@/stores/sessions'
import { useTrailsStore } from '@/stores/trails'
import { buildTodayCards } from '@/lib/historyKeys'

// A ajuda de atalhos é aberta pelo cabeçalho; o estado vive no App.vue
const shortcutsOpen = defineModel<boolean>('shortcutsOpen', { default: false })
// Escolha da trilha no lugar do palco enquanto o launcher estiver aberto
const { launcherOpen, deciding, openLauncher, startedToday } = useStartScreen()
const calendar = useCalendarStore()
const sessions = useSessionsStore()
const trails = useTrailsStore()

/** Sem horário por cumprir hoje e nada iniciado no dia: a tela começa pela escolha da trilha. */
let mounted = true
onUnmounted(() => { mounted = false; deciding.value = false })
// Decide antes de desenhar, para o palco não aparecer e ser trocado em seguida
deciding.value = !startedToday() && !sessions.active
onMounted(async () => {
  // Rede lenta não segura a tela: passado o limite, decide com o que há em cache
  await Promise.race([calendar.loadWindow(new Date()).catch(() => {}), new Promise(r => setTimeout(r, 1500))])
  if (!mounted) return
  deciding.value = false
  if (startedToday() || sessions.active) return
  const today = buildTodayCards(trails.trails)
  if (today.completedNodes.length || Object.keys(today.cards).length) return
  const now = new Date()
  const endOfToday = new Date(now).setHours(23, 59, 59, 999)
  if (calendar.trailEvents.some(e => e.editable && e.end > now && e.start.getTime() <= endOfToday)) return
  openLauncher()
})
</script>

<template>
  <TrailLauncher v-if="launcherOpen" />
  <div v-else-if="deciding" class="foco" aria-busy="true"></div>
  <div v-else class="foco">
    <div class="app-body">
      <StageMap />
      <StageView v-model:shortcuts-open="shortcutsOpen" />
    </div>
  </div>
</template>

<style scoped>
.foco { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.app-body {
  flex: 1;
  min-height: 0;
  display: flex;
}

@media (max-width: 900px) {
  .app-body { flex-direction: column; }
}
</style>
