<script setup lang="ts">
import { computed } from 'vue';
import ProgressPanel from '../components/workout/ProgressPanel.vue';
import { usePreparationProgram } from '../composables/usePreparationProgram';

const emit = defineEmits<{ (event: 'back'): void }>();
const {
  selectedAthlete,
  exerciseLogs,
  trainingMaximums,
  setTrainingMaximum,
  targetCategories,
  setTargetCategory,
} = usePreparationProgram();
const athleteName = computed(() =>
  selectedAthlete.value === 'athlete_1' ? 'Василь' : 'Роман',
);
</script>

<template>
  <main class="progress-page">
    <header class="progress-header">
      <button type="button" @click="emit('back')">← До тренування</button>
      <h1>Прогрес: {{ athleteName }}</h1>
      <div class="athlete-switch" aria-label="Спортсмен">
        <button
          type="button"
          :class="{ active: selectedAthlete === 'athlete_1' }"
          @click="selectedAthlete = 'athlete_1'"
        >
          Василь
        </button>
        <button
          type="button"
          :class="{ active: selectedAthlete === 'athlete_2' }"
          @click="selectedAthlete = 'athlete_2'"
        >
          Роман
        </button>
      </div>
    </header>
    <ProgressPanel
      :athlete-id="selectedAthlete"
      :logs="exerciseLogs"
      :training-maximums="trainingMaximums"
      :target-categories="targetCategories"
      @update-tm="(field, valueKg) => setTrainingMaximum(selectedAthlete, field, valueKg)"
      @update-category="(field, category) => setTargetCategory(selectedAthlete, field, category)"
    />
  </main>
</template>

<style scoped>
.progress-page {
  min-height: 100vh;
  padding: 16px;
  background: var(--stage-surface);
}
.progress-header {
  display: flex;
  align-items: center;
  gap: 12px;
  justify-content: space-between;
  padding: 12px;
  background: var(--app-surface);
  border: 1px solid var(--border-accent);
  border-radius: 16px;
}
.progress-header h1 {
  margin: 0;
  font-size: 1.1rem;
}
.progress-header button,
.athlete-switch button {
  padding: 7px 11px;
  border: 1px solid var(--border-accent);
  border-radius: 999px;
  background: var(--accent-surface);
  color: var(--accent-text);
  font-weight: 800;
  cursor: pointer;
}
.athlete-switch {
  display: flex;
  gap: 6px;
}
.athlete-switch button.active {
  color: var(--button-active-text);
  background: var(--button-active-surface);
  border-color: var(--button-active-border);
}
@media (max-width: 700px) {
  .progress-header {
    align-items: flex-start;
    flex-wrap: wrap;
  }
}
</style>
