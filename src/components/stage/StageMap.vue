<script setup lang="ts">
import { usePlayerStore } from '@/stores/player'
import { useStages } from './useStages'
import StageMapPath from './StageMapPath.vue'

/**
 * Mini-mapa animado da trilha: coluna vertical com caminho Bezier no desktop
 * e faixa horizontal compacta no mobile (≤ 900px).
 */
const playerStore = usePlayerStore()
const stages = useStages()
</script>

<template>
  <nav class="stage-map" aria-label="Trilha">
    <!-- Desktop: mapa vertical -->
    <StageMapPath class="map-path" @select="playerStore.goTo" />

    <!-- Mobile: faixa horizontal -->
    <div class="map-strip">
      <button type="button" class="strip-arrow" aria-label="Etapa anterior" :disabled="playerStore.isFirstNode" @click="playerStore.prevNode()">‹</button>
      <div class="strip-nodes">
        <template v-for="(st, i) in stages" :key="st.id">
          <span v-if="i > 0" class="strip-line" :class="{ done: stages[i - 1]!.completed }" aria-hidden="true"></span>
          <button
            type="button"
            class="strip-node"
            :class="{ active: st.active, done: st.completed }"
            :aria-label="`Etapa ${st.index + 1}: ${st.title}`"
            :aria-current="st.active ? 'step' : undefined"
            @click="playerStore.goTo(st.index)"
          >
            <template v-if="st.completed">✓</template><template v-else>{{ st.index + 1 }}</template>
          </button>
        </template>
      </div>
      <button type="button" class="strip-arrow" aria-label="Próxima etapa" :disabled="playerStore.isLastNode" @click="playerStore.nextNode()">›</button>
    </div>
  </nav>
</template>

<style scoped>
.stage-map {
  flex: 0 0 240px;
  border-right: 1px solid var(--line);
  background: #070914;
  overflow-y: auto;
  overflow-x: hidden;
}
.map-strip { display: none; }

@media (max-width: 900px) {
  .stage-map { flex: none; border-right: 0; border-bottom: 1px solid var(--line); overflow: visible; background: radial-gradient(circle at 20% 50%, #141838 0, var(--bg) 75%); }
  .map-path { display: none; }
  .map-strip { display: flex; align-items: center; gap: 10px; padding: 12px 16px; }
  .strip-arrow {
    width: 44px; height: 44px; flex: none; border-radius: 999px; background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text); font-size: 20px;
  }
  .strip-arrow:disabled { color: #4A5078; background: #10132A; }
  .strip-nodes { flex: 1; display: flex; align-items: center; justify-content: center; gap: 6px; min-width: 0; }
  .strip-line { width: 14px; height: 2px; background: var(--line-2); }
  .strip-line.done { background: var(--ok); }
  .strip-node {
    width: 32px; height: 32px; flex: none; border-radius: 999px; border: 2px solid #383E63; background: transparent; color: var(--text-muted);
    display: flex; align-items: center; justify-content: center; font-size: 13px; padding: 0;
  }
  .strip-node.done { border-color: var(--ok); color: var(--ok); }
  .strip-node.active { width: 38px; height: 38px; border: 3px solid var(--accent); color: var(--accent); font-weight: 700; animation: glow 2.4s ease-in-out infinite; }
}
@media (prefers-reduced-motion: reduce) {
  .strip-node.active { animation: none; }
}
</style>
