<script setup lang="ts">
import { computed } from 'vue'
import { useRoutineStore } from '@/stores/routine'
import { usePlayerStore } from '@/stores/player'

/**
 * Mini-mapa animado da trilha: coluna vertical com caminho Bezier no desktop
 * e faixa horizontal compacta no mobile (≤ 900px).
 */
const routineStore = useRoutineStore()
const playerStore = usePlayerStore()

const STEP = 160
const TOP = 112
const W = 240

const stages = computed(() =>
  routineStore.nodes.map((n, i) => {
    const total = n.exercises.length
    const done = n.exercises.filter(e => e.completed).length
    return {
      id: n.id,
      title: n.title,
      index: i,
      pct: total ? Math.round((done / total) * 100) : 0,
      completed: n.completed,
      active: playerStore.activeNodeIndex === i,
      x: i % 2 === 0 ? 74 : 158,
      y: TOP + i * STEP,
    }
  }),
)

const height = computed(() => TOP + Math.max(0, stages.value.length - 1) * STEP + 110)

function segment(a: { x: number; y: number }, b: { x: number; y: number }) {
  const my = (a.y + b.y) / 2
  return `C${a.x} ${my} ${b.x} ${my} ${b.x} ${b.y}`
}

const fullPath = computed(() => {
  const s = stages.value
  if (!s.length) return ''
  let d = `M${s[0]!.x} ${s[0]!.y}`
  for (let i = 1; i < s.length; i++) d += ' ' + segment(s[i - 1]!, s[i]!)
  return d
})

/** Trecho animado: da etapa ativa até a próxima. */
const flowPath = computed(() => {
  const i = playerStore.activeNodeIndex ?? 0
  const a = stages.value[i]
  const b = stages.value[i + 1]
  if (!a || !b) return ''
  return `M${a.x} ${a.y} ${segment(a, b)}`
})

/** Trecho concluído: do início até a última etapa concluída em sequência. */
const donePath = computed(() => {
  const s = stages.value
  let last = -1
  for (const st of s) {
    if (st.completed) last = st.index
    else break
  }
  if (last < 1) return ''
  let d = `M${s[0]!.x} ${s[0]!.y}`
  for (let i = 1; i <= last; i++) d += ' ' + segment(s[i - 1]!, s[i]!)
  return d
})

const STARS = [
  [22, 40, 2, 3, 0], [190, 70, 3, 4, 0.6], [120, 150, 2, 2.6, 1.2], [30, 260, 3, 3.4, 0.3],
  [210, 300, 2, 5, 1.8], [100, 420, 2, 3, 2.1], [18, 520, 2, 4.2, 0.9], [200, 560, 3, 3.6, 1.5],
  [60, 700, 2, 3.2, 0.4], [180, 780, 3, 4.4, 1.1],
] as const
</script>

<template>
  <nav class="stage-map" aria-label="Trilha">
    <!-- Desktop: mapa vertical -->
    <div class="map-col" :style="{ height: height + 'px' }">
      <span
        v-for="(s, k) in STARS"
        :key="k"
        class="star"
        aria-hidden="true"
        :style="{ left: s[0] + 'px', top: s[1] + 'px', width: s[2] + 'px', height: s[2] + 'px', animationDuration: s[3] + 's', animationDelay: s[4] + 's' }"
      ></span>
      <svg :width="W" :height="height" :viewBox="`0 0 ${W} ${height}`" fill="none" aria-hidden="true" class="path-svg">
        <path :d="fullPath" stroke="#2A2F50" stroke-width="3" />
        <path v-if="donePath" :d="donePath" stroke="#22C55E" stroke-opacity=".6" stroke-width="3" />
        <path v-if="flowPath" :d="flowPath" stroke="#FACC15" stroke-opacity=".55" stroke-width="3" stroke-dasharray="6 14" class="flow" />
      </svg>
      <div class="map-title">Sua trilha</div>
      <a
        v-for="st in stages"
        :key="st.id"
        href="#"
        class="node"
        :class="{ active: st.active, done: st.completed, right: st.index % 2 === 1 }"
        :style="{ left: st.x - (st.active ? 34 : 29) + 'px', top: st.y - (st.active ? 34 : 29) + 'px' }"
        :aria-current="st.active ? 'step' : undefined"
        @click.prevent="playerStore.goTo(st.index)"
      >
        <span class="bubble">
          <svg v-if="st.completed" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>
          <template v-else>{{ st.index + 1 }}</template>
        </span>
        <span class="label">{{ st.title }}<template v-if="st.active"> · {{ st.pct }}%</template></span>
      </a>
    </div>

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
.map-col { position: relative; width: 240px; min-height: 100%; }
.path-svg { position: absolute; left: 0; top: 0; }
.flow { animation: flow 1.6s linear infinite; }
.star { position: absolute; border-radius: 9px; background: #fff; animation: tw 3s infinite; }
.map-title {
  position: absolute; left: 0; top: 18px; width: 240px; text-align: center; font-size: 12px;
  letter-spacing: .08em; text-transform: uppercase; color: var(--text-dim);
}
.node {
  position: absolute; text-decoration: none; display: flex; flex-direction: column; align-items: flex-start; gap: 8px; color: var(--text-dim);
}
.node.right { align-items: center; }
.bubble {
  width: 58px; height: 58px; border-radius: 999px; border: 2px solid #2A2F50; background: #0D1024;
  display: flex; align-items: center; justify-content: center; font-family: var(--font-display); font-weight: 600; font-size: 20px;
  transition: transform .2s;
}
.node:hover .bubble { transform: scale(1.06); }
.label {
  padding: 4px 8px; border-radius: 8px; background: #10132A; border: 1px solid #22263F; font-size: 12px; white-space: nowrap;
  max-width: 200px; overflow: hidden; text-overflow: ellipsis;
}
.node.right .label { transform: translateX(-24px); }
.node.done { color: var(--ok); }
.node.done .bubble { border-color: var(--ok); background: #0B1F14; }
.node.active { animation: drift 4s ease-in-out infinite; color: var(--accent); }
.node.active .bubble {
  width: 68px; height: 68px; border: 3px solid var(--accent); background: #17160C; font-weight: 700; font-size: 24px;
  animation: glow 2.4s ease-in-out infinite;
}
.node.active .label { padding: 5px 10px; background: #12142A; border-color: var(--accent); font-size: 13px; font-weight: 600; }

.map-strip { display: none; }

@media (max-width: 900px) {
  .stage-map { flex: none; border-right: 0; border-bottom: 1px solid var(--line); overflow: visible; background: radial-gradient(circle at 20% 50%, #141838 0, var(--bg) 75%); }
  .map-col { display: none; }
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
  .flow, .star, .node.active, .node.active .bubble, .strip-node.active { animation: none; }
}
</style>
