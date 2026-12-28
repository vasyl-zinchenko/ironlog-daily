<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import AppHeader from './components/layout/AppHeader.vue';
import TopNavBar from './components/layout/TopNavBar.vue';
import PwaInstallBanner from './components/common/PwaInstallBanner.vue';
import WorkoutHero from './components/workout/WorkoutHero.vue';
import WorkoutExerciseCard from './components/workout/WorkoutExerciseCard.vue';
import ProgressView from './views/ProgressView.vue';
import ScheduleView, { buildScheduleExercises } from './views/ScheduleView.vue';
import type { ScheduleDayItem } from './views/ScheduleView.vue';
import {
  projectDynamicTmForWeek,
  resolveTemplateWeek,
} from './data/dynamicCycle';
import LoginView from './views/LoginView.vue';
import KovalWorkspace from './views/KovalWorkspace.vue';
import YuliaWorkspace from './views/YuliaWorkspace.vue';
import FinishDayButton from './components/common/FinishDayButton.vue';
import FinishDayConfirmationModal from './components/workout/FinishDayConfirmationModal.vue';
import { useAuth } from './composables/useAuth';
import { usePreparationProgram } from './composables/usePreparationProgram';
import {
  calculateTmAdjustment,
  evaluateExerciseLoad,
} from './composables/adaptiveLoading';
import {
  getPreparationSessionType,
  getPreparationWorkout,
} from './data/preparationProgram';
import type {
  ActualSetInput,
  AthleteId,
  ExerciseAdaptiveLog,
} from './types/workout';

const { currentAccount } = useAuth();

const {
  currentProgram,
  selectedAthlete,
  macrocycle,
  goalStatus,
  liveGoalWeights,
  nextProgram,
  formattedProgramNumber,
  extraWeeks,
  totalProgramsCount,
  todayDateInfo,
  restRecommendation,
  notificationMessage,
  isTransitioning,
  markWorkoutStarted,
  finishWorkout,
  skipWorkout,
  canGoBack,
  goToPreviousWorkout,
  recordExerciseLog,
  getTrainingMaximum,
  setTrainingMaximum,
  getConsecutiveGreensForExercise,
  getConsecutiveSuccesses,
  getConsecutiveFailures,
  setAthleteSessionStatus,
} = usePreparationProgram();

const isConfirmModalOpen = ref(false);
const actualSetsByAthlete = ref<
  Record<AthleteId, Record<string, ActualSetInput[]>>
>({
  athlete_1: {},
  athlete_2: {},
});
const completedExercisesByAthlete = ref<
  Record<AthleteId, Record<string, boolean>>
>({
  athlete_1: {},
  athlete_2: {},
});
const currentActualSets = computed(
  () => actualSetsByAthlete.value[selectedAthlete.value],
);
const currentCompletedExercises = computed(
  () => completedExercisesByAthlete.value[selectedAthlete.value],
);
const DRAFT_STORAGE_KEY = 'ironlog_actual_sets_draft_v1';
const currentPage = ref<'workout' | 'progress' | 'schedule'>(
  window.location.pathname.endsWith('/progress')
    ? 'progress'
    : window.location.pathname.endsWith('/schedule')
      ? 'schedule'
      : 'workout',
);

function navigate(path: 'workout' | 'progress' | 'schedule') {
  const nextPath =
    path === 'progress' ? '/progress' : path === 'schedule' ? '/schedule' : '/';
  window.history.pushState({}, '', nextPath);
  currentPage.value = path;
}

function handlePopState() {
  currentPage.value = window.location.pathname.endsWith('/progress')
    ? 'progress'
    : window.location.pathname.endsWith('/schedule')
      ? 'schedule'
      : 'workout';
}

const adminScheduleDays = computed<ScheduleDayItem[]>(() => {
  const baseMax = {
    athlete_1: {
      benchPressKg: getTrainingMaximum('athlete_1', 'benchPressKg'),
      strictCurlKg: getTrainingMaximum('athlete_1', 'strictCurlKg'),
    },
    athlete_2: {
      benchPressKg: getTrainingMaximum('athlete_2', 'benchPressKg'),
      strictCurlKg: getTrainingMaximum('athlete_2', 'strictCurlKg'),
    },
  };
  const currWeek = currentProgram.value.weekNumber;
  const goals = liveGoalWeights.value;
  const totalSessions = totalProgramsCount.value;
  const totalPreCompWeeks = 19 + extraWeeks.value;
  return Array.from({ length: totalSessions }, (_, i) => {
    const seq = i + 1;
    const isGoalDay = seq === totalSessions;
    const targetDisplayWeek = isGoalDay
      ? totalPreCompWeeks + 1
      : Math.floor((seq - 1) / 5) + 1;
    const templateWeek = isGoalDay
      ? 20
      : resolveTemplateWeek(targetDisplayWeek, totalPreCompWeeks);
    const projectedMax = {
      athlete_1: projectDynamicTmForWeek(
        baseMax.athlete_1,
        currWeek,
        targetDisplayWeek,
        totalPreCompWeeks,
        2.5,
        1.5,
        goals.athlete_1,
      ),
      athlete_2: projectDynamicTmForWeek(
        baseMax.athlete_2,
        currWeek,
        targetDisplayWeek,
        totalPreCompWeeks,
        2.5,
        1.5,
        goals.athlete_2,
      ),
    };
    const w = getPreparationWorkout(
      seq,
      undefined,
      projectedMax,
      macrocycle.value,
      goals,
      extraWeeks.value,
    );
    return {
      sequenceNumber: w.sequenceNumber,
      weekNumber: w.weekNumber,
      title: w.title,
      emphasis: w.emphasis,
      exercises: buildScheduleExercises(w, selectedAthlete.value, {
        highlightCurl: true,
      }),
      isDeloadControl:
        [4, 8, 12, 16].includes(templateWeek) &&
        (w.workoutType === '1' || w.workoutType === '4'),
      isPeak: templateWeek === 15 && w.workoutType === '1',
      isGoalDay,
    };
  });
});

const adminGoalSummaryText = computed(() => {
  const name = selectedAthlete.value === 'athlete_1' ? 'Василь' : 'Роман';
  const bench = goalStatus.value.benchGoalKg
    ? `жим ${goalStatus.value.benchGoalKg} кг`
    : 'жим —';
  const curl = goalStatus.value.curlGoalKg
    ? `біцепс ${goalStatus.value.curlGoalKg} кг`
    : '';
  return `Цілі (${name}): ${[bench, curl].filter(Boolean).join(' • ')} — проходка #${totalProgramsCount.value}`;
});

onMounted(() => {
  window.addEventListener('popstate', handlePopState);
  try {
    const saved = JSON.parse(localStorage.getItem(DRAFT_STORAGE_KEY) ?? 'null');
    if (
      saved?.sessionId === currentProgram.value.id &&
      saved.athletes?.athlete_1 &&
      saved.athletes?.athlete_2
    ) {
      actualSetsByAthlete.value = saved.athletes;
      if (saved.completed?.athlete_1 && saved.completed?.athlete_2) {
        completedExercisesByAthlete.value = saved.completed;
      }
    }
  } catch (error) {
    console.warn('Не вдалося завантажити незавершений журнал підходів.', error);
  }
});

onUnmounted(() => {
  window.removeEventListener('popstate', handlePopState);
});

watch(
  [actualSetsByAthlete, completedExercisesByAthlete],
  ([setsValue, completedValue]) => {
    localStorage.setItem(
      DRAFT_STORAGE_KEY,
      JSON.stringify({
        sessionId: currentProgram.value.id,
        athletes: setsValue,
        completed: completedValue,
      }),
    );
  },
  { deep: true },
);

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
  const adjustmentNotes = recordActualExerciseLogs();
  finishWorkout(
    adjustmentNotes.length > 0 ? adjustmentNotes.join(' · ') : undefined,
  );
}

function toggleExerciseDone(exerciseId: string) {
  markWorkoutStarted();
  const athleteCompleted =
    completedExercisesByAthlete.value[selectedAthlete.value];
  completedExercisesByAthlete.value = {
    ...completedExercisesByAthlete.value,
    [selectedAthlete.value]: {
      ...athleteCompleted,
      [exerciseId]: !athleteCompleted[exerciseId],
    },
  };
}

function setActualSet(
  exerciseId: string,
  setIndex: number,
  set: ActualSetInput,
) {
  markWorkoutStarted();
  const athleteMap = actualSetsByAthlete.value[selectedAthlete.value];
  const exerciseSets = [...(athleteMap[exerciseId] ?? [])];
  exerciseSets[setIndex] = set;
  actualSetsByAthlete.value = {
    ...actualSetsByAthlete.value,
    [selectedAthlete.value]: {
      ...athleteMap,
      [exerciseId]: exerciseSets,
    },
  };
}

function recordActualExerciseLogs(): string[] {
  const adjustmentNotes: string[] = [];
  const athleteLabels: Record<AthleteId, string> = {
    athlete_1: 'Василь',
    athlete_2: 'Роман',
  };
  const hasTargetExercises = currentProgram.value.exercises.some(
    (exercise) =>
      exercise.id === 'bench_press_paused' ||
      exercise.id === 'strict_barbell_curl',
  );
  for (const athleteId of ['athlete_1', 'athlete_2'] as AthleteId[]) {
    const athleteActuals = actualSetsByAthlete.value[athleteId];
    let hasAnyActualSet = false;
    for (const exercise of currentProgram.value.exercises) {
      if (
        exercise.id !== 'bench_press_paused' &&
        exercise.id !== 'strict_barbell_curl'
      )
        continue;
      const prescription =
        currentProgram.value.exercisePrescriptions[exercise.id];
      const finalPlannedSets = (prescription?.sets ?? []).map((set) => ({
        weightKg: set.athleteLoads?.[athleteId] ?? set.sharedLoadKg,
        reps: Number(
          String(set.athleteReps?.[athleteId] ?? set.reps).match(/\d+/)?.[0] ??
            0,
        ),
      }));
      const resolvedSets: ActualSetInput[] = finalPlannedSets.map(
        (planned, index) => {
          const edited = athleteActuals[exercise.id]?.[index];
          if (edited) return edited;
          return {
            weightKg: planned.weightKg ?? 0,
            reps: planned.reps,
          };
        },
      );
      const actualSets = resolvedSets.filter(
        (set) =>
          Number.isFinite(set.weightKg) &&
          set.weightKg > 0 &&
          Number.isFinite(set.reps) &&
          set.reps > 0,
      );
      if (actualSets.length === 0) continue;
      hasAnyActualSet = true;
      const currentWeightKg =
        finalPlannedSets.find((set) => set.weightKg !== undefined)?.weightKg ??
        0;
      const phaseProtected = [4, 8, 12, 16, 17, 18, 19, 20].includes(
        currentProgram.value.weekNumber,
      );
      if (prescription?.isControlTest) {
        recordExerciseLog(
          {
            athleteId,
            exerciseId: exercise.id,
            sessionId: currentProgram.value.id,
            sequenceNumber: currentProgram.value.sequenceNumber,
            sessionType: getPreparationSessionType(
              currentProgram.value.workoutType,
            ),
            phase: `week_${currentProgram.value.weekNumber}`,
            trainingWeek: currentProgram.value.weekNumber,
            plannedSets: finalPlannedSets,
            actualSets,
            status: 'NEEDS_REVIEW',
            isControlTest: true,
            correctionText:
              currentProgram.value.workoutType === 'competition'
                ? 'Результат проходки зафіксовано.'
                : 'Контрольна точка з трьох чистих повторень; не використовується для автоматичної зміни робочої ваги або TM.',
            createdAt: new Date().toISOString(),
          },
          athleteId,
        );
        if (currentProgram.value.workoutType === 'competition') {
          const tmField =
            exercise.id === 'strict_barbell_curl'
              ? 'strictCurlKg'
              : 'benchPressKg';
          const bestWeight = Math.max(...actualSets.map((s) => s.weightKg));
          const currentTmKg = getTrainingMaximum(athleteId, tmField);
          if (bestWeight > currentTmKg) {
            setTrainingMaximum(athleteId, tmField, bestWeight);
            const exLabel = tmField === 'strictCurlKg' ? 'біцепс' : 'жим';
            adjustmentNotes.push(
              `${athleteLabels[athleteId]} (новий TM ${exLabel}: ${bestWeight} кг)`,
            );
          }
        }
        continue;
      }
      const sessionType = getPreparationSessionType(
        currentProgram.value.workoutType,
      );
      const priorFailures = getConsecutiveFailures(
        athleteId,
        exercise.id,
        sessionType,
      );
      const evaluation = evaluateExerciseLoad({
        athleteId,
        exerciseId: exercise.id,
        sessionType,
        plannedSets: finalPlannedSets,
        actualSets,
        currentWeightKg,
        consecutiveSuccesses: getConsecutiveSuccesses(
          athleteId,
          exercise.id,
          sessionType,
        ),
        consecutiveFailures: priorFailures,
        phaseProtected,
      });
      const log: ExerciseAdaptiveLog = {
        athleteId,
        exerciseId: exercise.id,
        sessionId: currentProgram.value.id,
        sequenceNumber: currentProgram.value.sequenceNumber,
        sessionType,
        phase: `week_${currentProgram.value.weekNumber}`,
        trainingWeek: currentProgram.value.weekNumber,
        plannedSets: finalPlannedSets,
        actualSets,
        status: evaluation.status,
        correctionText: evaluation.correctionText,
        ...(evaluation.nextWeightKg !== undefined
          ? { nextWeightKg: evaluation.nextWeightKg }
          : {}),
        createdAt: new Date().toISOString(),
      };
      recordExerciseLog(log, athleteId);
      const tmField =
        exercise.id === 'strict_barbell_curl' ? 'strictCurlKg' : 'benchPressKg';
      const currentTmKg = getTrainingMaximum(athleteId, tmField);
      const greensAfterThis = getConsecutiveGreensForExercise(
        athleteId,
        exercise.id,
      );
      const tmAdj = calculateTmAdjustment({
        exerciseId: exercise.id,
        currentTmKg,
        status: evaluation.status,
        plannedSets: finalPlannedSets,
        actualSets,
        consecutiveExerciseGreensAfterThis: greensAfterThis,
        phaseProtected,
      });
      if (tmAdj.deltaKg !== 0) {
        setTrainingMaximum(athleteId, tmField, tmAdj.newTmKg);
        const exLabel = tmField === 'strictCurlKg' ? 'біцепс' : 'жим';
        adjustmentNotes.push(
          `${athleteLabels[athleteId]} (${exLabel} TM: ${currentTmKg} → ${tmAdj.newTmKg} кг)`,
        );
      }
    }
    if (hasTargetExercises) {
      setAthleteSessionStatus(
        athleteId,
        hasAnyActualSet ? 'completed' : 'skipped',
      );
    } else if (athleteId === 'athlete_1') {
      setAthleteSessionStatus(athleteId, 'completed');
    }
  }
  actualSetsByAthlete.value = { athlete_1: {}, athlete_2: {} };
  completedExercisesByAthlete.value = { athlete_1: {}, athlete_2: {} };
  localStorage.removeItem(DRAFT_STORAGE_KEY);
  return adjustmentNotes;
}

function handleSkipWorkout() {
  skipWorkout();
  actualSetsByAthlete.value = { athlete_1: {}, athlete_2: {} };
  completedExercisesByAthlete.value = { athlete_1: {}, athlete_2: {} };
  localStorage.removeItem(DRAFT_STORAGE_KEY);
}

function handleGoToPreviousWorkout() {
  if (!canGoBack.value) return;
  actualSetsByAthlete.value = { athlete_1: {}, athlete_2: {} };
  completedExercisesByAthlete.value = { athlete_1: {}, athlete_2: {} };
  localStorage.removeItem(DRAFT_STORAGE_KEY);
  goToPreviousWorkout();
}
</script>

<template>
  <LoginView v-if="!currentAccount" />
  <KovalWorkspace v-else-if="currentAccount === 'koval'" />
  <YuliaWorkspace v-else-if="currentAccount === 'yulia'" />
  <div v-else class="daily-app-shell">
    <AppHeader :today-date-info="todayDateInfo" />
    <TopNavBar
      :active-tab="currentPage"
      @select="
        (tab) => {
          if (tab !== 'profile') navigate(tab);
        }
      "
    />

    <ScheduleView
      v-if="currentPage === 'schedule'"
      :athlete-label="selectedAthlete === 'athlete_1' ? 'Василь' : 'Роман'"
      :macrocycle="macrocycle"
      :current-sequence-number="currentProgram.sequenceNumber"
      :total-sessions="totalProgramsCount"
      :goal-summary-text="adminGoalSummaryText"
      :days="adminScheduleDays"
      :show-athlete-switch="true"
      :selected-athlete-id="selectedAthlete"
      @select-athlete="(id) => (selectedAthlete = id)"
      @back="navigate('workout')"
    />
    <ProgressView
      v-else-if="currentPage === 'progress'"
      @back="navigate('workout')"
    />

    <!-- Main Scrollable Workout Stage -->
    <main v-else class="daily-content-stage">
      <!-- PWA Install Banner -->
      <PwaInstallBanner />

      <!-- Smooth transition between workout programs -->
      <transition name="fade" mode="out-in">
        <div
          :key="currentProgram.id"
          class="program-view-wrapper"
          :class="{ 'is-swapping': isTransitioning }"
        >
          <section
            class="program-controls"
            aria-label="Контекст тренувальної програми"
          >
            <div class="athlete-profiles" aria-label="Учасники програми">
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
            <p
              v-if="
                goalStatus.benchGoalKg !== null ||
                goalStatus.curlGoalKg !== null
              "
              class="goals-strip"
            >
              <strong class="goals-label">ЦІЛІ:</strong>
              <span
                v-if="goalStatus.benchGoalKg !== null"
                :class="{ achieved: goalStatus.benchAchieved }"
              >
                {{ goalStatus.benchAchieved ? '✓' : '○' }} Жим:
                {{ goalStatus.benchBestActualKg ?? '—' }} /
                {{ goalStatus.benchGoalKg }} кг
              </span>
              <span
                v-if="goalStatus.curlGoalKg !== null"
                :class="{ achieved: goalStatus.curlAchieved }"
              >
                {{ goalStatus.curlAchieved ? '✓' : '○' }} Біцепс:
                {{ goalStatus.curlBestActualKg ?? '—' }} /
                {{ goalStatus.curlGoalKg }} кг
              </span>
            </p>
            <p v-if="goalStatus.allAchieved" class="goals-achieved-banner">
              Вітаємо! Обидві фактичні цілі виконано. Можете продовжувати цикл
              або підвищити ціль у розділі «ПРОГРЕС».
            </p>
          </section>
          <p v-if="restRecommendation" class="rest-recommendation">
            {{ restRecommendation }}
          </p>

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
            </div>

            <p class="section-user-hint">
              Фактичні вагу й повторення записуйте лише для жиму з паузою та
              суворого підйому на біцепс; для допоміжних вправ показано тільки
              план.
            </p>

            <!-- Expandable exercise cards -->
            <div class="exercise-cards-list">
              <WorkoutExerciseCard
                v-for="(exercise, idx) in currentProgram.exercises"
                :key="exercise.id"
                :exercise="exercise"
                :order-index="idx + 1"
                :prescription="
                  currentProgram.exercisePrescriptions[exercise.id]
                "
                :selected-athlete-id="selectedAthlete"
                :actual-sets="currentActualSets[exercise.id]"
                :is-completed="Boolean(currentCompletedExercises[exercise.id])"
                @toggle-completed="toggleExerciseDone(exercise.id)"
                @update-set="
                  (setIndex, set) => setActualSet(exercise.id, setIndex, set)
                "
              />
            </div>
            <p
              v-if="currentProgram.exercises.length === 0"
              class="program-empty-notice"
            >
              Змагальний день: звичайний тренувальний комплекс не виконується.
              Розминку та спроби визначають регламент і фактичні результати.
            </p>
          </section>

          <FinishDayButton
            :is-updating="isTransitioning"
            :notification-message="notificationMessage"
            :button-label="
              currentProgram.workoutType === 'competition'
                ? `ЗАВЕРШИТИ ЦИКЛ ${macrocycle} → ЦИКЛ ${macrocycle + 1}`
                : `ЗАВЕРШИТИ ТРЕНУВАННЯ ${currentProgram.sequenceNumber}`
            "
            :hint="
              currentProgram.workoutType === 'competition'
                ? 'Після проходки відкриється наступний цикл від вашого актуального TM.'
                : 'Заповніть фактичні підходи цільових вправ або завершіть сесію без записів.'
            "
            :can-skip="currentProgram.isOptional"
            skip-label="ПРОПУСТИТИ ТРЕНУВАННЯ"
            :can-go-back="canGoBack"
            @finish="openFinishDayModal"
            @skip="handleSkipWorkout"
            @go-back="handleGoToPreviousWorkout"
          />
        </div>
      </transition>

      <!-- Minimalist Editorial Footer -->
      <footer class="app-footer">
        <div class="footer-plate">
          <span class="footer-brand">IRONLOG DAILY</span>
          <span class="footer-dot">•</span>
          <span class="footer-note"
            >Безперервна підготовка до досягнення цілей • автоматичний
            перерахунок TM</span
          >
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

.goals-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 6px 0 0;
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--text-secondary);
}

.goals-strip span {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--accent-surface);
  border: 1px solid var(--border-accent);
}

.goals-strip span.achieved {
  background: #dcfce7;
  border-color: #4ade80;
  color: #166534;
}

.goals-achieved-banner {
  margin: 6px 0 0;
  padding: 6px 10px;
  border-radius: 10px;
  background: #dcfce7;
  border: 1px solid #4ade80;
  color: #166534;
  font-size: 0.74rem;
  font-weight: 700;
}

.daily-content-stage {
  flex: 1;
  padding: 16px 16px 40px;
  display: flex;
  flex-direction: column;
  background: var(--stage-surface);
}

.program-view-wrapper {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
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

.rest-recommendation {
  margin: 0 0 16px;
  padding: 10px 14px;
  color: var(--text-strong);
  background: var(--accent-surface);
  border: 1px solid var(--border-accent);
  border-radius: 12px;
  font-size: 0.82rem;
  font-weight: 700;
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

.athlete-profiles button {
  padding: 7px 11px;
  color: var(--accent-text);
  background: var(--accent-surface);
  border: 1px solid var(--border-accent);
  border-radius: 999px;
  font-size: 0.74rem;
  font-weight: 800;
  cursor: pointer;
}

.athlete-profiles button.active {
  color: var(--button-active-text);
  background: var(--button-active-surface);
  border-color: var(--button-active-border);
}

.athlete-profiles .progress-link {
  color: var(--text-strong);
  background: var(--app-surface);
  border-style: dashed;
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
