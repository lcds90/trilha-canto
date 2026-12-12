<script setup lang="ts">
import StageMap from '@/components/stage/StageMap.vue'
import StageView from '@/components/stage/StageView.vue'
import TrailLauncher from '@/components/TrailLauncher.vue'
import { useStartScreen } from '@/composables/useStartScreen'

// A ajuda de atalhos é aberta pelo cabeçalho; o estado vive no App.vue
const shortcutsOpen = defineModel<boolean>('shortcutsOpen', { default: false })
// Escolha da trilha no lugar do palco enquanto o launcher estiver aberto
const { launcherOpen } = useStartScreen()
</script>

<template>
  <TrailLauncher v-if="launcherOpen" />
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
