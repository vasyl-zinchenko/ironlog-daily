<script setup lang="ts">
import { computed, ref } from 'vue';
import AppHeader from './components/layout/AppHeader.vue';
import PwaInstallBanner from './components/common/PwaInstallBanner.vue';
import WorkoutHero from './components/workout/WorkoutHero.vue';
import WorkoutExerciseCard from './components/workout/WorkoutExerciseCard.vue';
import FinishDayButton from './components/common/FinishDayButton.vue';
import FinishDayConfirmationModal from './components/workout/FinishDayConfirmationModal.vue';
import { usePreparationProgram } from './composables/usePreparationProgram';
import { useExerciseProgress } from './composables/useExerciseProgress';

const {
  currentProgram,
  nextProgram,
  formattedProgramNumber,
  totalProgramsCount,
  todayDateInfo,
  notificationMessage,
  isTransitioning,
  isProgramComplete,
  markWorkoutStarted,
  finishWorkout,
  skipWorkout,
} = usePreparationProgram();

const progressSessionId = computed(() => `${currentProgram.value.id}_athlete_1`);
const {
  completedExerciseIds,
  toggleExercise,
} = useExerciseProgress(progressSessionId);

const isConfirmModalOpen = ref(false);

const completedExerciseCount = computed(() => completedExerciseIds.value.length);
const formattedNextProgramNumber = computed(() => {
  return String(nextProgram.value.sequenceNumber).padStart(2, '0');
});

function openFinishDayModal() {
  isConfirmModalOpen.value = true;
}

function closeFinishDayModal() {
  isConfirmModalOpen.value = false;
}

function handleConfirmFinishDay() {
  isConfirmModalOpen.value = false;
  finishWorkout();
}

function handleSkipWorkout() {
  skipWorkout();
}

function toggleExerciseCompletion(exerciseId: string) {
  markWorkoutStarted();
  toggleExercise(exerciseId);
}
</script>

<template>
  <div class="daily-app-shell">
    <AppHeader :today-date-info="todayDateInfo" />

    <!-- Main Scrollable Workout Stage -->
    <main class="daily-content-stage">
      <!-- PWA Install Banner -->
      <PwaInstallBanner />

      <!-- Smooth transition between workout programs -->
      <transition name="fade" mode="out-in">
        <div :key="currentProgram.id" class="program-view-wrapper" :class="{ 'is-swapping': isTransitioning }">
          <section class="program-controls" aria-label="Контекст тренувальної програми">
            <p class="sequence-context">
              Тренування {{ String(currentProgram.sequenceNumber).padStart(2, '0') }} із {{ totalProgramsCount }}
              <span>Тиждень {{ currentProgram.weekNumber }}</span>
            </p>
            <div class="athlete-profiles" aria-label="Учасники програми">
              <span>Василь — спортсмен 1</span>
              <span>Роман — спортсмен 2</span>
            </div>
            <p class="athlete-load-hint">План для обох спортсменів показано одночасно; додаткових полів введення немає.</p>
          </section>

          <!-- 2. Master Workout Editorial Hero Card -->
          <WorkoutHero
            :program="currentProgram"
            :program-number-formatted="formattedProgramNumber"
            :total-count="totalProgramsCount"
          />

          <!-- 3. Exercises Section Header -->
          <section class="exercises-section" aria-label="Список вправ програми">
            <div class="section-title-strip">
              <div class="title-left">
                <span class="section-pre-tag">ПЛАН ВПРАВ</span>
                <h3 class="section-heading">Вправи тренування</h3>
              </div>
              <span class="count-pill">
                {{ completedExerciseCount }} / {{ currentProgram.exercises.length }} виконано
              </span>
            </div>

            <p class="section-user-hint">
              Планові підходи та рекомендації наведені в картках. Позначайте вправу виконаною одним чекбоксом; відкрийте назву для технічних підказок і фото.
            </p>

            <!-- Expandable exercise cards with saved completion status -->
            <div class="exercise-cards-list">
              <WorkoutExerciseCard
                v-for="(exercise, idx) in currentProgram.exercises"
                :key="exercise.id"
                :exercise="exercise"
                :order-index="idx + 1"
                :is-completed="completedExerciseIds.includes(exercise.id)"
                :prescription="currentProgram.exercisePrescriptions[exercise.id]"
                @toggle-complete="toggleExerciseCompletion(exercise.id)"
              />
            </div>
            <p v-if="currentProgram.exercises.length === 0" class="program-empty-notice">
              Змагальний день: звичайний тренувальний комплекс не виконується. Розминку та спроби визначають регламент і фактичні результати.
            </p>
          </section>

          <FinishDayButton
            :is-updating="isTransitioning || isProgramComplete"
            :notification-message="notificationMessage"
            :completed-count="completedExerciseCount"
            :total-count="currentProgram.exercises.length"
            :button-label="`ЗАВЕРШИТИ ТРЕНУВАННЯ ${currentProgram.sequenceNumber}`"
            :hint="currentProgram.isOptional ? 'Необов’язкове тренування: його можна завершити або пропустити.' : `Позначено ${completedExerciseCount} із ${currentProgram.exercises.length} вправ.`"
            :can-skip="currentProgram.isOptional"
            skip-label="ПРОПУСТИТИ ТРЕНУВАННЯ"
            @finish="openFinishDayModal"
            @skip="handleSkipWorkout"
          />
        </div>
      </transition>

      <!-- Minimalist Editorial Footer -->
      <footer class="app-footer">
        <div class="footer-plate">
          <span class="footer-brand">IRONLOG DAILY</span>
          <span class="footer-dot">•</span>
          <span class="footer-note">20-тижнева послідовність • 53 тренування • прогрес за проходженням</span>
        </div>
      </footer>
    </main>

    <FinishDayConfirmationModal
      :is-open="isConfirmModalOpen"
      :current-program="currentProgram"
      :next-program="nextProgram"
      :current-number-formatted="formattedProgramNumber"
      :next-number-formatted="formattedNextProgramNumber"
      :is-optional-workout="currentProgram.isOptional"
      :is-final-workout="currentProgram.sequenceNumber === totalProgramsCount"
      @confirm="handleConfirmFinishDay"
      @cancel="closeFinishDayModal"
    />
  </div>
</template>

<style scoped>
.daily-app-shell {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  background: var(--app-surface);
}

.daily-content-stage {
  flex: 1;
  padding: 16px 16px 40px;
  display: flex;
  flex-direction: column;
  background: var(--stage-surface);
}

.program-view-wrapper {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.program-view-wrapper.is-swapping {
  opacity: 0.6;
  transform: scale(0.99);
}

.program-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
  padding: 14px;
  background: var(--app-surface);
  border: 1px solid var(--border-accent);
  border-radius: 16px;
}

.sequence-context {
  margin: 0;
  color: var(--text-strong);
  font-size: 0.92rem;
  font-weight: 800;
}

.sequence-context span {
  display: block;
  color: var(--text-muted);
  font-size: 0.74rem;
  font-weight: 600;
}

.athlete-profiles {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.athlete-profiles span {
  padding: 7px 11px;
  color: var(--accent-text);
  background: var(--accent-surface);
  border: 1px solid var(--border-accent);
  border-radius: 999px;
  font-size: 0.74rem;
  font-weight: 800;
}

.athlete-load-hint {
  flex-basis: 100%;
  margin: 0;
  color: var(--text-muted);
  font-size: 0.72rem;
  line-height: 1.4;
}

.exercises-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 6px;
}

.section-title-strip {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  border-bottom: 1px solid var(--border-accent);
  padding-bottom: 8px;
}

.title-left {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.section-pre-tag {
  font-size: 0.68rem;
  font-weight: 800;
  letter-spacing: 0.12em;
  color: var(--accent);
  text-transform: uppercase;
}

.section-heading {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 800;
  color: var(--text-strong);
  letter-spacing: -0.01em;
  text-transform: uppercase;
}

.count-pill {
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--accent-text);
  background: var(--accent-surface);
  border: 1px solid var(--border-accent);
  padding: 3px 9px;
  border-radius: 999px;
}

.section-user-hint {
  margin: 2px 0 8px;
  font-size: 0.78rem;
  color: var(--text-muted);
  line-height: 1.4;
}

.program-empty-notice {
  margin: 0;
  padding: 14px;
  color: var(--text-muted);
  background: var(--app-surface);
  border: 1px dashed var(--border-accent);
  border-radius: 12px;
  font-size: 0.84rem;
  line-height: 1.45;
}

.exercise-cards-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.app-footer {
  margin-top: 36px;
  padding-top: 16px;
  border-top: 1px solid var(--border-subtle);
  text-align: center;
}

.footer-plate {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 0.72rem;
  color: var(--text-muted);
  flex-wrap: wrap;
  justify-content: center;
}

.footer-brand {
  font-weight: 800;
  color: var(--accent-text);
  letter-spacing: 0.06em;
}

.footer-dot {
  color: var(--accent-soft);
}

.footer-note {
  color: var(--text-muted);
}

@media (max-width: 440px) {
  .daily-content-stage {
    padding-left: 12px;
    padding-right: 12px;
  }
}

</style>
