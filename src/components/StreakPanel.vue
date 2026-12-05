<script setup lang="ts">
import { computed } from 'vue'
import { useStreakStore } from '@/stores/streak'
import { getLocalDayISO } from '@/lib/date'

const streakStore = useStreakStore()
const todayISO = computed(() => getLocalDayISO())
</script>

<template>
  <div class="streak-panel">
    <div class="streak-header">
      <span class="flame" :class="{ inactive: streakStore.currentStreak === 0 }">
        {{ streakStore.currentStreak > 0 ? '🔥' : '💤' }}
      </span>
      <span class="streak-count" :class="{ inactive: streakStore.currentStreak === 0 }">
        {{ streakStore.currentStreak }}
      </span>
      <span class="streak-label">{{ streakStore.currentStreak === 1 ? 'dia' : 'dias' }}</span>
    </div>

    <div class="streak-stats">
      <span class="record">Recorde: {{ streakStore.longestStreak }} {{ streakStore.longestStreak === 1 ? 'dia' : 'dias' }}</span>
    </div>

    <div class="calendar-grid">
      <div
        v-for="day in streakStore.last30Days"
        :key="day.date"
        class="calendar-day"
        :class="{
          practiced: day.practiced,
          today: day.date === todayISO
        }"
        :title="day.date"
      ></div>
    </div>
  </div>
</template>

<style scoped>
.streak-panel {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

/* Header com flame + número */
.streak-header {
  display: flex;
  align-items: center;
  gap: 6px;
}

.flame {
  font-size: 1.5rem;
  animation: flamePulse 1.5s ease-in-out infinite;
}

.flame.inactive {
  opacity: 0.3;
  animation: none;
}

@keyframes flamePulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.15); }
}

.streak-count {
  font-size: 1.8rem;
  font-weight: 800;
  color: var(--on-accent);
  line-height: 1;
}

.streak-count.inactive {
  color: var(--text-dim);
}

.streak-label {
  font-size: var(--fs-label);
  color: var(--text-muted);
  align-self: flex-end;
  margin-bottom: 2px;
}

/* Stats */
.streak-stats {
  font-size: var(--fs-caption);
  color: var(--text-muted);
  font-weight: 600;
}

/* Calendário 30 dias */
.calendar-grid {
  display: grid;
  grid-template-columns: repeat(7, auto);   /* 7 colunas = dias da semana */
  gap: 5px;                                 /* folga para o anel de "hoje" não encostar nos vizinhos */
  padding: 4px;
}

.calendar-day {
  width: 14px;
  height: 14px;
  border-radius: 3px;
  background: var(--surface-2);    /* Dia não praticado */
  border: 1px solid var(--line-2);
  transition: background 0.2s;
}

.calendar-day.practiced {
  background: var(--ok);                       /* Dia praticado - verde */
  border-color: var(--ok-ink);
}

.calendar-day.today {
  /* Hoje - anel com respiro, cabe no gap sem sobrepor os vizinhos */
  box-shadow: 0 0 0 1.5px var(--surface-1), 0 0 0 3px var(--text);
}

@media (hover: hover) {
  .calendar-day:hover {
    transform: scale(1.3);
    cursor: default;
  }
}

@media (max-width: 768px) {
  .calendar-day {
    width: 16px;
    height: 16px;
  }
}
</style>
