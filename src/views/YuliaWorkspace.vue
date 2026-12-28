<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import AppHeader from '../components/layout/AppHeader.vue';
import TopNavBar from '../components/layout/TopNavBar.vue';
import PwaInstallBanner from '../components/common/PwaInstallBanner.vue';
import WorkoutHero from '../components/workout/WorkoutHero.vue';
import WorkoutExerciseCard from '../components/workout/WorkoutExerciseCard.vue';
import FinishDayButton from '../components/common/FinishDayButton.vue';
import FinishDayConfirmationModal from '../components/workout/FinishDayConfirmationModal.vue';
import ProgressPanel from '../components/workout/ProgressPanel.vue';
import ScheduleView, { buildScheduleExercises } from './ScheduleView.vue';
import type { ScheduleDayItem } from './ScheduleView.vue';
import { projectDynamicTmForWeek, resolveTemplateWeek } from '../data/dynamicCycle';
import { getKovalSessionType, getKovalWorkout } from '../data/kovalProgram';
import { useYuliaProgram } from '../composables/useYuliaProgram';
import { calculateTmAdjustment, evaluateExerciseLoad } from '../composables/adaptiveLoading';
import type { ActualSetInput, ExerciseAdaptiveLog } from '../types/workout';

const {
  bodyweightKg,
  benchWeightClass,
  benchGoalKg,
  curlGoalKg,
  workoutOptions,
  macrocycle,
  currentProgram,
  nextProgram,
  formattedProgramNumber,
  extraWeeks,
  totalProgramsCount,
  todayDateInfo,
  restRecommendation,
  notificationMessage,
  isTransitioning,
  exerciseLogs,
  trainingMaximums,
  legPressWeightKg,
  goalStatus,
  setBodyweight,
  setTrainingMaximum,
  updateLegPressProgression,
  getConsecutiveGreensForExercise,
  getConsecutiveSuccesses,
  getConsecutiveFailures,
  recordExerciseLog,
  markWorkoutStarted,
  setSessionStatus,
  finishWorkout,
  canGoBack,
  goToPreviousWorkout,
} = useYuliaProgram();

const DRAFT_STORAGE_KEY = 'ironlog_yulia_draft_v1';
const isConfirmModalOpen = ref(false);
const activeTab = ref<'workout' | 'progress' | 'schedule' | 'profile'>('workout');
const actualSets = ref<Record<string, ActualSetInput[]>>({});
const completedExercises = ref<Record<string, boolean>>({});

const scheduleDays = computed<ScheduleDayItem[]>(() => {
  const currWeek = currentProgram.value.weekNumber;
  const totalSessions = totalProgramsCount.value;
  const totalPreCompWeeks = 19 + extraWeeks.value;
  return Array.from({ length: totalSessions }, (_, i) => {
    const seq = i + 1;
    const isGoalDay = seq === totalSessions;
    const targetDisplayWeek = isGoalDay
      ? totalPreCompWeeks + 1
      : Math.floor((seq - 1) / 4) + 1;
    const templateWeek = isGoalDay
      ? 20
      : resolveTemplateWeek(targetDisplayWeek, totalPreCompWeeks);
    const projectedTm = projectDynamicTmForWeek(
      trainingMaximums.value,
      currWeek,
      targetDisplayWeek,
      totalPreCompWeeks,
      1.5,
      0.75,
      { benchGoalKg: benchGoalKg.value, curlGoalKg: curlGoalKg.value },
    );
    const w = getKovalWorkout(
      seq,
      'leg_press',
      projectedTm,
      macrocycle.value,
      extraWeeks.value,
      workoutOptions.value,
    );
    return {
      sequenceNumber: seq,
      weekNumber: w.weekNumber,
      title: w.title,
      emphasis: w.emphasis,
      exercises: buildScheduleExercises(w, 'athlete_1', { highlightCurl: true }),
      isDeloadControl:
        [4, 8, 12, 16].includes(templateWeek) && w.workoutType === '1',
      isPeak: templateWeek === 15 && w.workoutType === '1',
      isGoalDay,
    };
  });
});

onMounted(() => {
  try {
    const saved = JSON.parse(localStorage.getItem(DRAFT_STORAGE_KEY) ?? 'null');
    if (saved?.sessionId === currentProgram.value.id) {
      if (saved.sets) actualSets.value = saved.sets;
      if (saved.completed) completedExercises.value = saved.completed;
    }
  } catch {
    // ignore
  }
});

watch(
  [actualSets, completedExercises],
  ([setsValue, completedValue]) => {
    try {
      localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          sessionId: currentProgram.value.id,
          sets: setsValue,
          completed: completedValue,
        }),
      );
    } catch {
      // ignore
    }
  },
  { deep: true },
);

const formattedNextProgramNumber = computed(() =>
  String(nextProgram.value.sequenceNumber).padStart(2, '0'),
);

function toggleExerciseDone(exerciseId: string) {
  markWorkoutStarted();
  completedExercises.value = {
    ...completedExercises.value,
    [exerciseId]: !completedExercises.value[exerciseId],
  };
}

function setActualSet(exerciseId: string, setIndex: number, set: ActualSetInput) {
  markWorkoutStarted();
  const list = [...(actualSets.value[exerciseId] ?? [])];
  list[setIndex] = set;
  actualSets.value = { ...actualSets.value, [exerciseId]: list };
}

function handleConfirmFinishDay() {
  isConfirmModalOpen.value = false;
  const adjustmentNotes: string[] = [];
  const hasTargetExercises = currentProgram.value.exercises.some(
    (e) => e.id === 'bench_press_paused' || e.id === 'strict_barbell_curl',
  );
  let hasAnyActualSet = false;

  for (const exercise of currentProgram.value.exercises) {
    if (exercise.id === 'leg_press') {
      const prescription = currentProgram.value.exercisePrescriptions[exercise.id];
      const plannedSets = (prescription?.sets ?? []).map((s) => ({
        weightKg: s.athleteLoads?.athlete_1 ?? s.sharedLoadKg,
        reps: Number(String(s.reps).match(/\d+/)?.[0] ?? 0),
      }));
      const resolvedSets: ActualSetInput[] = plannedSets.map((planned, index) => {
        const edited = actualSets.value[exercise.id]?.[index];
        if (edited) return edited;
        return {
          weightKg: planned.weightKg ?? 0,
          reps: planned.reps,
        };
      });
      const validLegSets = resolvedSets.filter(
        (s) => Number.isFinite(s.weightKg) && s.weightKg > 0 && Number.isFinite(s.reps) && s.reps > 0,
      );
      if (validLegSets.length > 0) {
        hasAnyActualSet = true;
        const legNote = updateLegPressProgression(validLegSets);
        if (legNote) adjustmentNotes.push(legNote);
      }
      continue;
    }

    if (exercise.id !== 'bench_press_paused' && exercise.id !== 'strict_barbell_curl') continue;
    const prescription = currentProgram.value.exercisePrescriptions[exercise.id];
    const plannedSets = (prescription?.sets ?? []).map((s) => ({
      weightKg: s.athleteLoads?.athlete_1 ?? s.sharedLoadKg,
      reps: Number(String(s.reps).match(/\d+/)?.[0] ?? 0),
    }));
    const resolvedSets: ActualSetInput[] = plannedSets.map((planned, index) => {
      const edited = actualSets.value[exercise.id]?.[index];
      if (edited) return edited;
      return {
        weightKg: planned.weightKg ?? 0,
        reps: planned.reps,
      };
    });
    const validSets = resolvedSets.filter(
      (s) => Number.isFinite(s.weightKg) && s.weightKg > 0 && Number.isFinite(s.reps) && s.reps > 0,
    );
    if (validSets.length === 0) continue;
    hasAnyActualSet = true;

    const currentWeightKg = plannedSets.find((s) => s.weightKg !== undefined)?.weightKg ?? 0;
    const phaseProtected = [4, 8, 12, 16, 17, 18, 19, 20].includes(currentProgram.value.weekNumber);
    const sessionType = getKovalSessionType(currentProgram.value.workoutType);

    if (prescription?.isControlTest) {
      recordExerciseLog({
        athleteId: 'athlete_1',
        exerciseId: exercise.id,
        sessionId: currentProgram.value.id,
        sequenceNumber: currentProgram.value.sequenceNumber,
        sessionType,
        phase: `week_${currentProgram.value.weekNumber}`,
        trainingWeek: currentProgram.value.weekNumber,
        plannedSets,
        actualSets: validSets,
        status: 'NEEDS_REVIEW',
        isControlTest: true,
        correctionText:
          currentProgram.value.workoutType === 'competition'
            ? 'Результат проходки зафіксовано.'
            : 'Контрольна точка — без автоматичного зниження плану.',
        createdAt: new Date().toISOString(),
      });
      if (currentProgram.value.workoutType === 'competition') {
        const tmField = exercise.id === 'strict_barbell_curl' ? 'strictCurlKg' : 'benchPressKg';
        const bestWeight = Math.max(...validSets.map((s) => s.weightKg));
        const currTm = trainingMaximums.value[tmField];
        if (bestWeight > currTm) {
          setTrainingMaximum(tmField, bestWeight);
          const exLabel = tmField === 'strictCurlKg' ? 'біцепс' : 'жим';
          adjustmentNotes.push(`Новий TM ${exLabel}: ${bestWeight} кг`);
        }
      }
      continue;
    }

    const priorFailures = getConsecutiveFailures(exercise.id, sessionType);
    const evaluation = evaluateExerciseLoad({
      athleteId: 'athlete_1',
      exerciseId: exercise.id,
      sessionType,
      plannedSets,
      actualSets: validSets,
      currentWeightKg,
      consecutiveSuccesses: getConsecutiveSuccesses(exercise.id, sessionType),
      consecutiveFailures: priorFailures,
      phaseProtected,
    });

    const log: ExerciseAdaptiveLog = {
      athleteId: 'athlete_1',
      exerciseId: exercise.id,
      sessionId: currentProgram.value.id,
      sequenceNumber: currentProgram.value.sequenceNumber,
      sessionType,
      phase: `week_${currentProgram.value.weekNumber}`,
      trainingWeek: currentProgram.value.weekNumber,
      plannedSets,
      actualSets: validSets,
      status: evaluation.status,
      correctionText: evaluation.correctionText,
      ...(evaluation.nextWeightKg !== undefined ? { nextWeightKg: evaluation.nextWeightKg } : {}),
      createdAt: new Date().toISOString(),
    };
    recordExerciseLog(log);

    const tmField = exercise.id === 'strict_barbell_curl' ? 'strictCurlKg' : 'benchPressKg';
    const currentTmKg = trainingMaximums.value[tmField];
    const greensAfterThis = getConsecutiveGreensForExercise(exercise.id);
    const tmAdj = calculateTmAdjustment({
      exerciseId: exercise.id,
      currentTmKg,
      status: evaluation.status,
      plannedSets,
      actualSets: validSets,
      consecutiveExerciseGreensAfterThis: greensAfterThis,
      phaseProtected,
    });
    if (tmAdj.deltaKg !== 0) {
      setTrainingMaximum(tmField, tmAdj.newTmKg);
      const exLabel = tmField === 'strictCurlKg' ? 'біцепс' : 'жим';
      adjustmentNotes.push(`${exLabel} TM: ${currentTmKg} → ${tmAdj.newTmKg} кг`);
    }
  }

  setSessionStatus(!hasTargetExercises || hasAnyActualSet ? 'completed' : 'skipped');
  actualSets.value = {};
  completedExercises.value = {};
  localStorage.removeItem(DRAFT_STORAGE_KEY);
  finishWorkout(adjustmentNotes.length > 0 ? adjustmentNotes.join(' · ') : undefined);
}

function handleGoToPreviousWorkout() {
  if (!canGoBack.value) return;
  actualSets.value = {};
  completedExercises.value = {};
  localStorage.removeItem(DRAFT_STORAGE_KEY);
  goToPreviousWorkout();
}
</script>

<template>
  <div class="daily-app-shell">
    <AppHeader :today-date-info="todayDateInfo" />
    <TopNavBar
      :active-tab="activeTab"
      :show-profile="false"
      @select="(tab) => activeTab = tab"
    />

    <!-- ПРОФІЛЬ Юлії Валентинівни (дані збережено, кнопка генерації прихована) -->
    <main v-if="activeTab === 'profile'" class="profile-stage">
      <section class="profile-card" aria-label="Профіль Юлії Валентинівни">
        <div class="profile-top">
          <div>
            <span class="profile-tag">ПРОФІЛЬ СПОРТСМЕНКИ • AWPC RAW (ЖІНКИ)</span>
            <h1>Юлія Валентинівна</h1>
            <p class="profile-desc">
              Програма вже згенерована за стартовими даними на 4-денне коло (ідентичне до програми тренера) із динамічним перерахунком до цілей КМС.
            </p>
          </div>
          <button
            type="button"
            class="back-btn"
            @click="activeTab = 'workout'"
          >
            ← До тренування
          </button>
        </div>

        <div class="preview-box" aria-label="Поточні дані профілю">
          <div class="preview-row">
            <span>Власна вага тіла</span>
            <strong>{{ bodyweightKg }} кг ({{ benchWeightClass.label }})</strong>
          </div>
          <div class="preview-row">
            <span>Старт: жим лежачи</span>
            <strong>45 кг × 6 (TM з паузою: {{ trainingMaximums.benchPressKg }} кг)</strong>
          </div>
          <div class="preview-row">
            <span>Старт: підйом на біцепс</span>
            <strong>20 кг × 10 (суворий TM: {{ trainingMaximums.strictCurlKg }} кг)</strong>
          </div>
          <div class="preview-row">
            <span>Ноги — жим платформи</span>
            <strong>{{ legPressWeightKg }} кг (старт 110 кг × 15)</strong>
          </div>
          <div class="preview-row">
            <span>Турнік / Бруси</span>
            <strong>6 раз / 10 раз із резинкою</strong>
          </div>
        </div>

        <div class="preview-box" aria-label="Цілі КМС AWPC (жінки)">
          <div class="preview-row">
            <span>Ціль КМС — жим лежачи (AWPC RAW)</span>
            <strong>{{ benchGoalKg }} кг</strong>
          </div>
          <div class="preview-row">
            <span>Ціль КМС — суворий біцепс (AWPC д/к)</span>
            <strong>{{ curlGoalKg }} кг</strong>
          </div>
          <div class="preview-row">
            <span>Довжина циклу до Дня цілі</span>
            <strong>{{ totalProgramsCount }} тренувань</strong>
          </div>
        </div>
      </section>
    </main>

    <ScheduleView
      v-else-if="activeTab === 'schedule'"
      athlete-label="Юлія"
      :macrocycle="macrocycle"
      :current-sequence-number="currentProgram.sequenceNumber"
      :total-sessions="totalProgramsCount"
      :goal-summary-text="`Цілі КМС (жінки, ${benchWeightClass.label}): жим ${benchGoalKg} кг • біцепс ${curlGoalKg} кг — проходка #${totalProgramsCount}`"
      :days="scheduleDays"
      @back="activeTab = 'workout'"
    />

    <main v-else-if="activeTab === 'progress'" class="progress-page">
      <header class="progress-header">
        <button type="button" @click="activeTab = 'workout'">← До тренування</button>
        <h1>Прогрес: Юлія</h1>
      </header>
      <ProgressPanel
        athlete-id="athlete_1"
        :logs="exerciseLogs"
        :training-maximums="trainingMaximums"
        athlete-name-override="Юлія"
        :bench-goal-override="benchGoalKg"
        :curl-goal-override="curlGoalKg"
        bench-federation-override="AWPC RAW (жінки)"
        baseline-storage-key-override="ironlog_yulia_baselines_v1"
        bodyweight-storage-key-override="yulia"
        :default-bodyweight-kg="bodyweightKg"
        :bodyweight-override="bodyweightKg"
        gender="female"
        :hide-category-controls="true"
        @update-tm="(field, valueKg) => setTrainingMaximum(field, valueKg)"
        @update-bodyweight="(val) => setBodyweight(val)"
      />
    </main>

    <main v-else class="daily-content-stage">
      <PwaInstallBanner />

      <transition name="fade" mode="out-in">
        <div
          :key="currentProgram.id"
          class="program-view-wrapper"
          :class="{ 'is-swapping': isTransitioning }"
        >
          <section class="program-controls" aria-label="Контекст програми Юлії">
            <p class="goals-strip">
              <strong class="goals-label">ЦІЛІ:</strong>
              <span :class="{ achieved: goalStatus.benchAchieved }">
                {{ goalStatus.benchAchieved ? '✓' : '○' }} КМС жим: {{ goalStatus.benchBestActualKg ?? '—' }} / {{ benchGoalKg }} кг
              </span>
              <span :class="{ achieved: goalStatus.curlAchieved }">
                {{ goalStatus.curlAchieved ? '✓' : '○' }} КМС біцепс: {{ goalStatus.curlBestActualKg ?? '—' }} / {{ curlGoalKg }} кг
              </span>
            </p>

            <p v-if="goalStatus.allAchieved" class="goals-achieved-banner">
              Вітаємо! Обидві цілі КМС (жінки, AWPC RAW) виконано! Можете продовжувати цикл до рівня МС.
            </p>
          </section>

          <p v-if="restRecommendation" class="rest-recommendation">
            {{ restRecommendation }}
          </p>

          <WorkoutHero
            :program="currentProgram"
            :program-number-formatted="formattedProgramNumber"
            :total-count="totalProgramsCount"
          />

          <section class="exercises-section" aria-label="Список вправ програми">
            <div class="section-title-strip">
              <div class="title-left">
                <span class="section-pre-tag">ПЛАН ВПРАВ</span>
                <h3 class="section-heading">Вправи тренування</h3>
              </div>
            </div>

            <p class="section-user-hint">
              У жимі з паузою, суворому біцепсі та жимі ногами підходи вже заповнені за планом — змінюйте лише якщо фактично зробили інакше.
            </p>

            <div class="exercise-cards-list">
              <WorkoutExerciseCard
                v-for="(exercise, idx) in currentProgram.exercises"
                :key="exercise.id"
                :exercise="exercise"
                :order-index="idx + 1"
                :prescription="currentProgram.exercisePrescriptions[exercise.id]"
                selected-athlete-id="athlete_1"
                :hide-athlete-name="true"
                :allowed-input-exercise-ids="['bench_press_paused', 'strict_barbell_curl', 'leg_press']"
                :actual-sets="actualSets[exercise.id]"
                :is-completed="Boolean(completedExercises[exercise.id])"
                @toggle-completed="toggleExerciseDone(exercise.id)"
                @update-set="(setIndex, set) => setActualSet(exercise.id, setIndex, set)"
              />
            </div>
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
                ? 'Після проходки відкриється наступний цикл від актуального TM.'
                : 'Заповнені підходи збережуться автоматично, наступні дні перерахуються.'
            "
            :can-skip="false"
            :can-go-back="canGoBack"
            @finish="isConfirmModalOpen = true"
            @go-back="handleGoToPreviousWorkout"
          />
        </div>
      </transition>

      <footer class="app-footer">
        <div class="footer-plate">
          <span class="footer-brand">IRONLOG DAILY</span>
          <span class="footer-dot">•</span>
          <span class="footer-note">Юлія • КМС AWPC (жінки): жим {{ benchGoalKg }} кг / біцепс {{ curlGoalKg }} кг</span>
        </div>
      </footer>
    </main>

    <FinishDayConfirmationModal
      :is-open="isConfirmModalOpen"
      :current-program="currentProgram"
      :next-program="nextProgram"
      :current-number-formatted="formattedProgramNumber"
      :next-number-formatted="formattedNextProgramNumber"
      :is-final-workout="currentProgram.sequenceNumber === totalProgramsCount"
      @confirm="handleConfirmFinishDay"
      @cancel="isConfirmModalOpen = false"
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

.daily-content-stage,
.profile-stage {
  flex: 1;
  padding: 16px 16px 40px;
  display: flex;
  flex-direction: column;
  background: var(--stage-surface);
}

.profile-card {
  padding: 18px 16px;
  background: var(--card-bg);
  border: 1px solid var(--border-accent);
  border-radius: 18px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.profile-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 10px;
}

.profile-tag {
  display: inline-block;
  font-size: 0.68rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: var(--accent-text);
}

.profile-card h1 {
  margin: 4px 0 0;
  font-size: 1.25rem;
  color: var(--text-strong);
}

.profile-desc {
  margin: 6px 0 0;
  font-size: 0.78rem;
  color: var(--text-muted);
  line-height: 1.45;
}

.back-btn {
  padding: 7px 12px;
  border-radius: 999px;
  border: 1px solid var(--border-accent);
  background: var(--accent-surface);
  color: var(--accent-text);
  font-size: 0.76rem;
  font-weight: 800;
  cursor: pointer;
}

.profile-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.field-block {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 0.8rem;
  font-weight: 700;
  color: var(--text-secondary);
}

.field-block input {
  padding: 11px 12px;
  border-radius: 12px;
  border: 1px solid var(--input-border);
  background: var(--input-surface);
  color: var(--input-text);
  font: inherit;
  font-size: 1rem;
  font-weight: 800;
}

.preview-box {
  padding: 12px;
  border-radius: 12px;
  background: var(--app-surface);
  border: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.preview-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  font-size: 0.78rem;
  color: var(--text-secondary);
}

.preview-row strong {
  color: var(--accent-text);
  font-weight: 800;
}

.profile-error {
  margin: 0;
  padding: 8px 10px;
  border-radius: 10px;
  background: rgba(239, 68, 68, 0.14);
  border: 1px solid rgba(239, 68, 68, 0.4);
  color: #ef4444;
  font-size: 0.78rem;
  font-weight: 700;
}

.profile-submit-btn {
  padding: 14px 18px;
  border: none;
  border-radius: 14px;
  background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%);
  color: #ffffff;
  font-size: 0.9rem;
  font-weight: 800;
  letter-spacing: 0.03em;
  cursor: pointer;
}

.program-controls {
  margin-bottom: 14px;
  padding: 12px 14px;
  background: var(--card-bg);
  border: 1px solid var(--border-accent);
  border-radius: 16px;
}

.yulia-top-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.yulia-nav-buttons {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.sequence-context {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 0.85rem;
  font-weight: 800;
  color: var(--text-strong);
}

.sequence-context span {
  font-size: 0.72rem;
  color: var(--accent-text);
  background: var(--accent-surface);
  border: 1px solid var(--border-accent);
  padding: 2px 8px;
  border-radius: 999px;
}

.progress-link {
  padding: 6px 11px;
  border-radius: 999px;
  border: 1px solid var(--border-accent);
  background: var(--accent-surface);
  color: var(--accent-text);
  font-size: 0.72rem;
  font-weight: 800;
  cursor: pointer;
}

.athlete-load-hint {
  margin: 6px 0 0;
  font-size: 0.76rem;
  color: var(--text-muted);
}

.goals-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0;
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
  margin: 8px 0 0;
  padding: 6px 10px;
  border-radius: 10px;
  background: #dcfce7;
  border: 1px solid #4ade80;
  color: #166534;
  font-size: 0.74rem;
  font-weight: 700;
}

.rest-recommendation {
  margin: 0 0 12px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--accent-surface);
  border: 1px solid var(--border-accent);
  color: var(--text-secondary);
  font-size: 0.78rem;
  font-weight: 600;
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
  text-transform: uppercase;
}

.section-user-hint {
  margin: 2px 0 8px;
  font-size: 0.78rem;
  color: var(--text-muted);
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

.progress-page {
  min-height: 100vh;
  padding: 16px;
  background: var(--stage-surface);
}

.progress-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px;
  background: var(--app-surface);
  border: 1px solid var(--border-accent);
  border-radius: 16px;
}

.progress-header h1 {
  margin: 0;
  font-size: 1.1rem;
}

.progress-header button {
  padding: 7px 11px;
  border: 1px solid var(--border-accent);
  border-radius: 999px;
  background: var(--accent-surface);
  color: var(--accent-text);
  font-weight: 800;
  cursor: pointer;
}
</style>
