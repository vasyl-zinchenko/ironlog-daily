import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { getKovalWorkout } from '../data/kovalProgram';
import type { SharedFourDayOptions } from '../data/kovalProgram';
import { computeExtraWeeksForGoal } from '../data/dynamicCycle';
import {
  AWPC_RAW_BENCH_NORMS_WOMEN,
  AWPC_RAW_CURL_NORMS_WOMEN,
  resolveAwpcWeightClass,
} from '../data/awpcNormatives';
import type { AthleteTrainingMaximums, LegExerciseId } from '../data/preparationProgram';
import { formatUkrainianDate, getLocalTodayDateString } from './useLocalDate';
import { createAccountSyncController } from '../services/cloudSync';
import type { AthleteGoalStatus, WorkoutHistoryEntry } from './usePreparationProgram';
import type { ExerciseAdaptiveLog, PreparationSessionType, TrainingWorkout } from '../types/workout';

const YULIA_STORAGE_KEY = 'ironlog_yulia_program_v1';
const YULIA_PROGRAM_VERSION = 1;
const BODYWEIGHT_STORAGE_KEY = 'ironlog_athlete_bodyweights_v1';

interface YuliaStoredState {
  programVersion: number;
  profileConfigured: boolean;
  bodyweightKg: number;
  macrocycle: number;
  currentIndex: number;
  history: Record<string, WorkoutHistoryEntry>;
  exerciseLogs: ExerciseAdaptiveLog[];
  trainingMaximums: AthleteTrainingMaximums;
  legPressWeightKg?: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function legExerciseForWorkout(workout: TrainingWorkout): LegExerciseId | undefined {
  const id = workout.exercises.find((e) => e.id === 'leg_press' || e.id === 'split_squat')?.id;
  return id === 'leg_press' || id === 'split_squat' ? id : undefined;
}

export function useYuliaProgram() {
  // Стартові дані Юлії Валентинівни: 64 кг (кат. до 67.5 кг), жим 45×6 (TM 50 кг), біцепс 20×10 (TM 22.5 кг), жим ногами 110 кг
  const profileConfigured = ref<boolean>(true);
  const bodyweightKg = ref<number>(64);
  const macrocycle = ref<number>(1);
  const currentIndex = ref<number>(0);
  const history = ref<Record<string, WorkoutHistoryEntry>>({});
  const exerciseLogs = ref<ExerciseAdaptiveLog[]>([]);
  const trainingMaximums = ref<AthleteTrainingMaximums>({
    benchPressKg: 50,
    strictCurlKg: 22.5,
  });
  const legPressWeightKg = ref<number>(110);
  const notificationMessage = ref<string | null>(null);
  const isTransitioning = ref<boolean>(false);

  let notificationTimer: ReturnType<typeof setTimeout> | null = null;
  let transitionTimer: ReturnType<typeof setTimeout> | null = null;
  let isLoading = false;
  let isApplyingRemote = false;

  const benchWeightClass = computed(() =>
    resolveAwpcWeightClass(bodyweightKg.value, AWPC_RAW_BENCH_NORMS_WOMEN),
  );
  const curlWeightClass = computed(() =>
    resolveAwpcWeightClass(bodyweightKg.value, AWPC_RAW_CURL_NORMS_WOMEN),
  );

  const benchGoalKg = computed(() => benchWeightClass.value.norms.kms);
  const curlGoalKg = computed(() => curlWeightClass.value.norms.kms);

  const extraWeeks = computed(() => {
    const currWeek = Math.floor(currentIndex.value / 4) + 1;
    const benchExtra = computeExtraWeeksForGoal({
      currentTmKg: trainingMaximums.value.benchPressKg,
      goalKg: benchGoalKg.value,
      currentDisplayWeek: currWeek,
      stepPerWorkingWeek: 1.5,
      peakAllowanceKg: 2,
    });
    const curlExtra = computeExtraWeeksForGoal({
      currentTmKg: trainingMaximums.value.strictCurlKg,
      goalKg: curlGoalKg.value,
      currentDisplayWeek: currWeek,
      stepPerWorkingWeek: 0.75,
      peakAllowanceKg: 1,
    });
    return Math.max(benchExtra, curlExtra);
  });

  const totalProgramsCount = computed(() => (19 + extraWeeks.value) * 4 + 1);

  const workoutOptions = computed<SharedFourDayOptions>(() => ({
    benchGoalKg: benchGoalKg.value,
    curlGoalKg: curlGoalKg.value,
    legPressWeightKg: legPressWeightKg.value,
    idPrefix: `yulia_v${YULIA_PROGRAM_VERSION}`,
    competitionTitle: `Проходка КМС (жінки): жим ${benchGoalKg.value} кг • біцепс ${curlGoalKg.value} кг`,
    cycleNotice: `Персональна 4-денна програма для Юлії Валентинівни (AWPC RAW, кат. ${benchWeightClass.value.label}): цілі КМС — жим ${benchGoalKg.value} кг і суворий біцепс ${curlGoalKg.value} кг.`,
    dipsNote: 'Віджимання на брусах із резинкою (орієнтир 8–10 чистих повторень). Контролюйте плечі та плавне опускання — чудово посилює жим лежачи.',
  }));

  const currentProgram = computed(() =>
    getKovalWorkout(
      currentIndex.value + 1,
      'leg_press',
      trainingMaximums.value,
      macrocycle.value,
      extraWeeks.value,
      workoutOptions.value,
    ),
  );

  const nextProgram = computed(() => {
    const isLast = currentIndex.value >= totalProgramsCount.value - 1;
    return getKovalWorkout(
      isLast ? 1 : currentIndex.value + 2,
      'leg_press',
      trainingMaximums.value,
      isLast ? macrocycle.value + 1 : macrocycle.value,
      extraWeeks.value,
      workoutOptions.value,
    );
  });

  const formattedProgramNumber = computed(() =>
    String(currentProgram.value.sequenceNumber).padStart(2, '0'),
  );
  const canGoBack = computed(() => currentIndex.value > 0 || macrocycle.value > 1);
  const todayDateInfo = computed(() => formatUkrainianDate(new Date()));

  const restRecommendation = computed(() => {
    const days = [...new Set(
      Object.values(history.value)
        .filter((entry) => entry.status === 'completed' && entry.completedAt)
        .map((entry) => getLocalTodayDateString(new Date(entry.completedAt!))),
    )].sort((a, b) => b.localeCompare(a));
    if (days.length < 2) return null;

    let streak = 1;
    for (let i = 1; i < days.length; i += 1) {
      const curr = Date.parse(`${days[i - 1]}T00:00:00Z`);
      const prev = Date.parse(`${days[i]}T00:00:00Z`);
      if (curr - prev !== 86_400_000) break;
      streak += 1;
    }

    const today = getLocalTodayDateString();
    const daysSince = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${days[0]}T00:00:00Z`)) / 86_400_000;
    return streak >= 2 && daysSince <= 1
      ? `Зафіксовано ${streak} тренувальні дні поспіль. Рекомендується день відпочинку для якісного відновлення.`
      : null;
  });

  const goalStatus = computed<AthleteGoalStatus>(() => {
    let benchBestActualKg: number | null = null;
    let curlBestActualKg: number | null = null;
    for (const log of exerciseLogs.value) {
      for (const set of log.actualSets) {
        if (!Number.isFinite(set.weightKg) || set.weightKg <= 0 || set.reps < 1) continue;
        if (log.exerciseId === 'bench_press_paused') {
          if (benchBestActualKg === null || set.weightKg > benchBestActualKg) {
            benchBestActualKg = set.weightKg;
          }
        } else if (log.exerciseId === 'strict_barbell_curl') {
          if (curlBestActualKg === null || set.weightKg > curlBestActualKg) {
            curlBestActualKg = set.weightKg;
          }
        }
      }
    }
    const benchAchieved = benchBestActualKg !== null && benchBestActualKg >= benchGoalKg.value;
    const curlAchieved = curlBestActualKg !== null && curlBestActualKg >= curlGoalKg.value;
    return {
      benchGoalKg: benchGoalKg.value,
      curlGoalKg: curlGoalKg.value,
      benchBestActualKg,
      curlBestActualKg,
      benchAchieved,
      curlAchieved,
      allAchieved: benchAchieved && curlAchieved,
    };
  });

  function getConsecutiveGreensForExercise(exerciseId: string): number {
    const logs = exerciseLogs.value
      .filter((log) => !log.isControlTest && log.status !== 'NEEDS_REVIEW' && log.exerciseId === exerciseId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    let count = 0;
    for (const log of logs) {
      if (log.status !== 'GREEN') break;
      count += 1;
    }
    return count;
  }

  function getConsecutiveSuccesses(exerciseId: string, sessionType: PreparationSessionType): number {
    const logs = exerciseLogs.value
      .filter((log) => !log.isControlTest && log.status !== 'NEEDS_REVIEW' && log.exerciseId === exerciseId && log.sessionType === sessionType)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    let count = 0;
    for (const log of logs) {
      if (log.status !== 'GREEN') break;
      count += 1;
    }
    return count;
  }

  function getConsecutiveFailures(exerciseId: string, sessionType: PreparationSessionType): number {
    const logs = exerciseLogs.value
      .filter((log) => !log.isControlTest && log.status !== 'NEEDS_REVIEW' && log.exerciseId === exerciseId && log.sessionType === sessionType)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    let count = 0;
    for (const log of logs) {
      if (log.status !== 'ORANGE' && log.status !== 'RED') break;
      count += 1;
    }
    return count;
  }

  function syncBodyweightStorage(val: number) {
    try {
      const raw = JSON.parse(localStorage.getItem(BODYWEIGHT_STORAGE_KEY) ?? '{}');
      const next = typeof raw === 'object' && raw !== null ? raw : {};
      next.yulia = val;
      localStorage.setItem(BODYWEIGHT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  function loadState() {
    isLoading = true;
    try {
      const raw = localStorage.getItem(YULIA_STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (isRecord(parsed)) {
          if (typeof parsed.profileConfigured === 'boolean') {
            profileConfigured.value = parsed.profileConfigured;
          }
          if (typeof parsed.bodyweightKg === 'number' && parsed.bodyweightKg >= 35 && parsed.bodyweightKg <= 160) {
            bodyweightKg.value = parsed.bodyweightKg;
          }
          if (typeof parsed.macrocycle === 'number' && parsed.macrocycle >= 1) {
            macrocycle.value = Math.trunc(parsed.macrocycle);
          }
          if (typeof parsed.currentIndex === 'number' && Number.isFinite(parsed.currentIndex)) {
            currentIndex.value = Math.max(0, Math.min(200, Math.trunc(parsed.currentIndex)));
          }
          if (isRecord(parsed.history)) {
            history.value = parsed.history as Record<string, WorkoutHistoryEntry>;
          }
          if (Array.isArray(parsed.exerciseLogs)) {
            exerciseLogs.value = parsed.exerciseLogs as ExerciseAdaptiveLog[];
          }
          if (isRecord(parsed.trainingMaximums)) {
            const tm = parsed.trainingMaximums;
            if (typeof tm.benchPressKg === 'number' && tm.benchPressKg > 0) {
              trainingMaximums.value.benchPressKg = tm.benchPressKg;
            }
            if (typeof tm.strictCurlKg === 'number' && tm.strictCurlKg > 0) {
              trainingMaximums.value.strictCurlKg = tm.strictCurlKg;
            }
          }
          if (typeof parsed.legPressWeightKg === 'number' && Number.isFinite(parsed.legPressWeightKg) && parsed.legPressWeightKg > 0) {
            legPressWeightKg.value = parsed.legPressWeightKg;
          }
        }
      }
    } catch (error) {
      console.warn('Не вдалося завантажити прогрес Юлії.', error);
    } finally {
      isLoading = false;
      saveState(false);
    }
  }

  function buildStoredState(): YuliaStoredState {
    return {
      programVersion: YULIA_PROGRAM_VERSION,
      profileConfigured: profileConfigured.value,
      bodyweightKg: bodyweightKg.value,
      macrocycle: macrocycle.value,
      currentIndex: currentIndex.value,
      history: history.value,
      exerciseLogs: exerciseLogs.value,
      trainingMaximums: trainingMaximums.value,
      legPressWeightKg: legPressWeightKg.value,
    };
  }

  function applyRemoteState(parsed: YuliaStoredState) {
    if (!isRecord(parsed)) return;
    isApplyingRemote = true;
    try {
      if (typeof parsed.profileConfigured === 'boolean') {
        profileConfigured.value = parsed.profileConfigured;
      }
      if (typeof parsed.bodyweightKg === 'number' && parsed.bodyweightKg >= 35 && parsed.bodyweightKg <= 160) {
        bodyweightKg.value = parsed.bodyweightKg;
      }
      if (typeof parsed.macrocycle === 'number' && parsed.macrocycle >= 1) {
        macrocycle.value = Math.trunc(parsed.macrocycle);
      }
      if (typeof parsed.currentIndex === 'number' && Number.isFinite(parsed.currentIndex)) {
        currentIndex.value = Math.max(0, Math.min(200, Math.trunc(parsed.currentIndex)));
      }
      if (isRecord(parsed.history)) {
        history.value = parsed.history as Record<string, WorkoutHistoryEntry>;
      }
      if (Array.isArray(parsed.exerciseLogs)) {
        exerciseLogs.value = parsed.exerciseLogs as ExerciseAdaptiveLog[];
      }
      if (isRecord(parsed.trainingMaximums)) {
        const tm = parsed.trainingMaximums;
        if (typeof tm.benchPressKg === 'number' && tm.benchPressKg > 0) {
          trainingMaximums.value.benchPressKg = tm.benchPressKg;
        }
        if (typeof tm.strictCurlKg === 'number' && tm.strictCurlKg > 0) {
          trainingMaximums.value.strictCurlKg = tm.strictCurlKg;
        }
      }
      if (typeof parsed.legPressWeightKg === 'number' && Number.isFinite(parsed.legPressWeightKg) && parsed.legPressWeightKg > 0) {
        legPressWeightKg.value = parsed.legPressWeightKg;
      }
      localStorage.setItem(YULIA_STORAGE_KEY, JSON.stringify(buildStoredState()));
    } finally {
      isApplyingRemote = false;
    }
  }

  const cloudSync = createAccountSyncController<YuliaStoredState>('yulia', {
    auxKeys: ['yulia'],
    getLocalProgramState: buildStoredState,
    applyRemoteProgramState: applyRemoteState,
  });

  function saveState(syncToCloud = true) {
    if (isLoading || isApplyingRemote) return;
    try {
      localStorage.setItem(YULIA_STORAGE_KEY, JSON.stringify(buildStoredState()));
      if (syncToCloud) {
        cloudSync.schedulePush();
      }
    } catch (error) {
      console.warn('Не вдалося зберегти прогрес Юлії.', error);
    }
  }

  function showNotification(message: string) {
    notificationMessage.value = message;
    if (notificationTimer) clearTimeout(notificationTimer);
    notificationTimer = setTimeout(() => {
      notificationMessage.value = null;
    }, 4500);
  }

  function saveProfile(input: { bodyweightKg: number; bench1RmKg: number; curl1RmKg: number; resetCycle?: boolean }) {
    const bw = Math.max(35, Math.min(160, Math.round(input.bodyweightKg * 10) / 10));
    const bench = Math.max(20, Math.min(200, Math.round(input.bench1RmKg * 2) / 2));
    const curl = Math.max(8, Math.min(100, Math.round(input.curl1RmKg * 2) / 2));

    bodyweightKg.value = bw;
    trainingMaximums.value = { benchPressKg: bench, strictCurlKg: curl };
    profileConfigured.value = true;
    syncBodyweightStorage(bw);

    if (input.resetCycle) {
      currentIndex.value = 0;
    }
    showNotification(`Програму згенеровано до цілей КМС (жим ${benchGoalKg.value} кг, біцепс ${curlGoalKg.value} кг).`);
  }

  function setBodyweight(valueKg: number) {
    if (!Number.isFinite(valueKg)) return;
    const clamped = Math.max(35, Math.min(160, Math.round(valueKg * 10) / 10));
    bodyweightKg.value = clamped;
    syncBodyweightStorage(clamped);
  }

  function recordExerciseLog(log: ExerciseAdaptiveLog) {
    exerciseLogs.value.push(log);
  }

  function setTrainingMaximum(field: 'benchPressKg' | 'strictCurlKg', valueKg: number) {
    if (!Number.isFinite(valueKg)) return;
    const min = field === 'benchPressKg' ? 20 : 8;
    const max = field === 'benchPressKg' ? 200 : 100;
    const clamped = Math.max(min, Math.min(max, Math.round(valueKg * 2) / 2));
    trainingMaximums.value = { ...trainingMaximums.value, [field]: clamped };
  }

  function updateLegPressProgression(validSets: { weightKg: number; reps: number }[]): string | null {
    if (validSets.length === 0) return null;
    const maxWeight = Math.max(...validSets.map((s) => s.weightKg));
    const roundedWeight = Math.max(20, Math.min(350, Math.round(maxWeight / 2.5) * 2.5));
    const avgReps = validSets.reduce((sum, s) => sum + s.reps, 0) / validSets.length;
    const allHitTopRange = validSets.every((s) => s.reps >= 12 && s.weightKg >= roundedWeight);

    const prevWeight = legPressWeightKg.value;
    if (allHitTopRange && roundedWeight >= prevWeight) {
      const nextWeight = Math.min(350, roundedWeight + 5);
      legPressWeightKg.value = nextWeight;
      return `жим ногами: ${prevWeight} → ${nextWeight} кг`;
    }
    if (roundedWeight > prevWeight && avgReps >= 10) {
      legPressWeightKg.value = roundedWeight;
      return `жим ногами: ${prevWeight} → ${roundedWeight} кг`;
    }
    if (avgReps < 8) {
      const nextWeight = Math.max(20, prevWeight - 5);
      if (nextWeight !== prevWeight) {
        legPressWeightKg.value = nextWeight;
        return `жим ногами: ${prevWeight} → ${nextWeight} кг`;
      }
    }
    return null;
  }

  function markWorkoutStarted() {
    const id = currentProgram.value.id;
    if (!history.value[id]) {
      history.value[id] = { status: 'started', startedAt: new Date().toISOString() };
    }
  }

  function setSessionStatus(status: 'completed' | 'skipped') {
    const id = currentProgram.value.id;
    const ts = new Date().toISOString();
    const legId = legExerciseForWorkout(currentProgram.value);
    history.value[id] = status === 'completed'
      ? { status: 'completed', completedAt: ts, ...(legId ? { legExerciseId: legId } : {}) }
      : { status: 'skipped', skippedAt: ts };
  }

  function finishWorkout(extraNote?: string) {
    const finishedNumber = currentProgram.value.sequenceNumber;
    const finishedCycle = macrocycle.value;
    const wrapped = currentIndex.value >= totalProgramsCount.value - 1;
    if (wrapped) {
      macrocycle.value += 1;
      currentIndex.value = 0;
    } else {
      currentIndex.value += 1;
    }

    isTransitioning.value = true;
    if (transitionTimer) clearTimeout(transitionTimer);
    transitionTimer = setTimeout(() => {
      isTransitioning.value = false;
    }, 350);

    const baseMsg = wrapped
      ? `Цикл ${finishedCycle} завершено — відкрито Цикл ${macrocycle.value} від актуального TM!`
      : `Тренування ${String(finishedNumber).padStart(2, '0')} завершено — відкрите наступне.`;
    showNotification(extraNote ? `${baseMsg} ${extraNote}` : baseMsg);
  }

  function goToPreviousWorkout() {
    if (!canGoBack.value) return;
    if (currentIndex.value > 0) {
      currentIndex.value -= 1;
    } else if (macrocycle.value > 1) {
      macrocycle.value -= 1;
      currentIndex.value = totalProgramsCount.value - 1;
    }

    isTransitioning.value = true;
    if (transitionTimer) clearTimeout(transitionTimer);
    transitionTimer = setTimeout(() => {
      isTransitioning.value = false;
    }, 350);

    showNotification(`Повернулися до тренування ${String(currentProgram.value.sequenceNumber).padStart(2, '0')} (Цикл ${macrocycle.value}).`);
  }

  watch(
    [profileConfigured, bodyweightKg, macrocycle, currentIndex, history, exerciseLogs, trainingMaximums, legPressWeightKg],
    () => saveState(true),
    { deep: true, flush: 'sync' },
  );

  onMounted(() => {
    loadState();
    cloudSync.attach();
  });
  onUnmounted(() => {
    cloudSync.detach();
    if (notificationTimer) clearTimeout(notificationTimer);
    if (transitionTimer) clearTimeout(transitionTimer);
  });

  return {
    profileConfigured,
    bodyweightKg,
    benchWeightClass,
    curlWeightClass,
    benchGoalKg,
    curlGoalKg,
    workoutOptions,
    macrocycle,
    currentIndex,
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
    saveProfile,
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
  };
}
