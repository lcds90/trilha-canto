<script setup lang="ts">
import { ref, watch, onMounted } from 'vue'
import { getDailyAdvice } from '@/lib/dailyAdvice'
import { useStreakStore } from '@/stores/streak'
import { useRoutineStore } from '@/stores/routine'
import { usePlayerStore } from '@/stores/player'

const streakStore = useStreakStore()
const routineStore = useRoutineStore()
const playerStore = usePlayerStore()

const advice = ref<string>('Preparando a dica do dia…')
const loading = ref(true)

async function fetchAdvice() {
  loading.value = true
  try {
    const node = playerStore.activeNode || null
    const todayCompleted = routineStore.isAllCompleted
    const streak = streakStore.currentStreak
    
    advice.value = await getDailyAdvice(node, streak, todayCompleted)
  } catch (err) {
    advice.value = 'Aqueça a voz, beba água e vamos começar a prática!'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  fetchAdvice()
})

watch(() => playerStore.activeNodeIndex, () => {
  fetchAdvice()
})
</script>

<template>
  <div class="daily-advice-card" role="status">
    <strong class="advice-title" :class="{ done: playerStore.activeNode?.completed }">Dica do dia</strong>
    <span class="advice-body" :class="{ 'is-loading': loading }">{{ advice }}</span>
  </div>
</template>

<style scoped>
.daily-advice-card {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 10px;
  padding: 10px 14px;
  border-radius: 12px;
  background: var(--surface-1);
  border: 1px solid var(--line-2);
  font-size: var(--fs-body);
  color: var(--text-soft);
}

.advice-title {
  color: var(--accent-ink);
}

.advice-title.done {
  color: var(--ok-ink);
}

.advice-body {
  flex: 1;
  min-width: 200px;
  line-height: 1.5;
  transition: opacity 0.3s;
}

.advice-body.is-loading {
  animation: pulse 1.5s infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 0.5; }
  50% { opacity: 0.8; }
}
</style>
