import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  getPreparationWorkout,
  PREPARATION_PROGRAM,
  PREPARATION_PROGRAM_VERSION,
} from '../data/preparationProgram';
import type { LegExerciseId } from '../data/preparationProgram';
import { formatUkrainianDate } from './useLocalDate';
import type {
  AthleteId,
  AthleteLoads,
  ExerciseAdaptiveLog,
  PreparationSessionType,
  PreparationWorkoutType,
  TrainingWorkout,
} from '../types/workout';

const STORAGE_KEY = 'ironlog_20_week_sequential_program_v1';
const INITIAL_CURRENT_INDEX = 0;
const LEGACY_DAY_FIVE_SESSION_ID = 'training_05';

export type WorkoutHistoryStatus = 'started' | 'completed' | 'skipped';

export interface WorkoutHistoryEntry {
  status: WorkoutHistoryStatus;
  startedAt?: string;
  completedAt?: string;
  skippedAt?: string;
  legExerciseId?: LegExerciseId;
}

interface AthleteProgramProgress {
  currentIndex: number;
  history: Record<string, WorkoutHistoryEntry>;
  exerciseLogs: ExerciseAdaptiveLog[];
}

interface StoredProgramState {
  programVersion: number;
  selectedAthlete: AthleteId;
  athletes: Record<AthleteId, AthleteProgramProgress>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function emptyAthleteProgress(): AthleteProgramProgress {
  return { currentIndex: INITIAL_CURRENT_INDEX, history: {}, exerciseLogs: [] };
}

function normalizeAthleteProgress(value: unknown): AthleteProgramProgress {
  if (!isRecord(value)) {
    return emptyAthleteProgress();
  }

  const index = typeof value.currentIndex === 'number' && Number.isFinite(value.currentIndex)
    ? Math.max(0, Math.min(PREPARATION_PROGRAM.length - 1, Math.trunc(value.currentIndex)))
    : INITIAL_CURRENT_INDEX;
  const history: Record<string, WorkoutHistoryEntry> = {};
  if (isRecord(value.history)) {
    for (const [workoutId, rawEntry] of Object.entries(value.history)) {
      if (!isRecord(rawEntry)) {
        continue;
      }

      const startedAt = typeof rawEntry.startedAt === 'string' ? rawEntry.startedAt : undefined;
      const legExerciseId = rawEntry.legExerciseId === 'leg_press' || rawEntry.legExerciseId === 'split_squat'
        ? rawEntry.legExerciseId
        : undefined;
      if (rawEntry.status === 'started' && startedAt) {
        history[workoutId] = { status: 'started', startedAt, ...(legExerciseId ? { legExerciseId } : {}) };
      } else if (rawEntry.status === 'completed' && typeof rawEntry.completedAt === 'string') {
        history[workoutId] = {
          status: 'completed',
          ...(startedAt ? { startedAt } : {}),
          completedAt: rawEntry.completedAt,
          ...(legExerciseId ? { legExerciseId } : {}),
        };
      } else if (rawEntry.status === 'skipped' && typeof rawEntry.skippedAt === 'string') {
        history[workoutId] = {
          status: 'skipped',
          ...(startedAt ? { startedAt } : {}),
          skippedAt: rawEntry.skippedAt,
          ...(legExerciseId ? { legExerciseId } : {}),
        };
      }
    }
  }
  const exerciseLogs: ExerciseAdaptiveLog[] = Array.isArray(value.exerciseLogs)
    ? value.exerciseLogs.filter((entry): entry is ExerciseAdaptiveLog =>
        isRecord(entry)
        && typeof entry.exerciseId === 'string'
        && typeof entry.createdAt === 'string'
        && Array.isArray(entry.actualSets)
        && Array.isArray(entry.plannedSets),
      )
    : [];
  return { currentIndex: index, history, exerciseLogs };
}

function isAthleteId(value: unknown): value is AthleteId {
  return value === 'athlete_1' || value === 'athlete_2';
}

function sessionTypeFor(workoutType: PreparationWorkoutType): PreparationSessionType {
  return workoutType === 'A'
    ? 'strength'
    : workoutType === 'B'
      ? 'volume'
      : workoutType === 'C'
        ? 'technique'
        : 'competition';
}

function legExerciseForWorkout(workout: TrainingWorkout): LegExerciseId | undefined {
  const exerciseId = workout.exercises.find((exercise) =>
    exercise.id === 'leg_press' || exercise.id === 'split_squat',
  )?.id;
  return exerciseId === 'leg_press' || exerciseId === 'split_squat' ? exerciseId : undefined;
}

function getRecordedWeight(
  log: ExerciseAdaptiveLog,
  preferSuccessfulActualWeight = false,
): number | undefined {
  if (preferSuccessfulActualWeight) {
    const successfulWeights = log.actualSets
      .filter((set, index) =>
        Number.isFinite(set.weightKg)
        && set.weightKg > 0
        && set.reps >= (log.plannedSets[index]?.reps ?? Number.POSITIVE_INFINITY),
      )
      .map(({ weightKg }) => weightKg);
    if (successfulWeights.length > 0) {
      return Math.max(...successfulWeights);
    }
  }
  if (typeof log.nextWeightKg === 'number' && Number.isFinite(log.nextWeightKg) && log.nextWeightKg > 0) {
    return log.nextWeightKg;
  }
  const validWeights = log.actualSets
    .map(({ weightKg }) => weightKg)
    .filter((weight) => Number.isFinite(weight) && weight > 0);
  if (validWeights.length === 0) {
    return undefined;
  }
  const frequency = new Map<number, number>();
  for (const weight of validWeights) {
    frequency.set(weight, (frequency.get(weight) ?? 0) + 1);
  }
  const maxFrequency = Math.max(...frequency.values());
  return Math.min(...[...frequency.entries()]
    .filter(([, count]) => count === maxFrequency)
    .map(([weight]) => weight));
}

export function usePreparationProgram() {
  const selectedAthlete = ref<AthleteId>('athlete_1');
  const athleteProgress = ref<Record<AthleteId, AthleteProgramProgress>>({
    athlete_1: emptyAthleteProgress(),
    athlete_2: emptyAthleteProgress(),
  });
  const notificationMessage = ref<string | null>(null);
  const isTransitioning = ref(false);
  let notificationTimer: ReturnType<typeof setTimeout> | null = null;
  let transitionTimer: ReturnType<typeof setTimeout> | null = null;
  let isLoading = false;

  const currentIndex = computed({
    get: () => athleteProgress.value[selectedAthlete.value].currentIndex,
    set: (index: number) => {
      athleteProgress.value[selectedAthlete.value].currentIndex = Math.max(
        0,
        Math.min(PREPARATION_PROGRAM.length - 1, Math.trunc(index)),
      );
    },
  });
  function getNextLegExerciseId(): LegExerciseId {
    let lastLegExerciseId: LegExerciseId | undefined;
    const mainAthleteHistory = athleteProgress.value.athlete_1.history;
    for (let index = 0; index < currentIndex.value; index += 1) {
      const workout = PREPARATION_PROGRAM[index];
      if (!workout || (workout.workoutType !== 'B' && workout.workoutType !== 'D')) {
        continue;
      }
      const history = mainAthleteHistory[workout.id];
      if (history?.status === 'completed') {
        lastLegExerciseId = history.legExerciseId
          ?? legExerciseForWorkout(workout);
      }
    }
    return lastLegExerciseId === 'leg_press' ? 'split_squat' : 'leg_press';
  }

  function getLatestAnalogousLog(
    workout: TrainingWorkout,
    athleteId: AthleteId,
    exerciseId: string,
  ): ExerciseAdaptiveLog | undefined {
    const logs = athleteProgress.value[athleteId].exerciseLogs;
    const sessionType = sessionTypeFor(workout.workoutType);
    const isNewProgramLog = (log: ExerciseAdaptiveLog) =>
      log.sessionId.startsWith(`training_v${PREPARATION_PROGRAM_VERSION}_`)
      && log.sessionType === sessionType
      && log.exerciseId === exerciseId;
    const analogousLogs = logs.filter(isNewProgramLog);
    if (analogousLogs.length > 0) {
      return analogousLogs.reduce((latest, log) =>
        log.createdAt > latest.createdAt ? log : latest,
      );
    }
    if (workout.sequenceNumber === 1) {
      return logs
        .filter((log) => log.sessionId === LEGACY_DAY_FIVE_SESSION_ID && log.exerciseId === exerciseId)
        .reduce<ExerciseAdaptiveLog | undefined>((latest, log) =>
          !latest || log.createdAt > latest.createdAt ? log : latest,
        undefined);
    }
    return undefined;
  }

  function applyRecordedWeights(workout: TrainingWorkout): TrainingWorkout {
    const exercisePrescriptions = { ...workout.exercisePrescriptions };
    for (const exerciseId of ['bench_press_paused', 'strict_barbell_curl']) {
      const prescription = exercisePrescriptions[exerciseId];
      if (!prescription) {
        continue;
      }
      const sets = prescription.sets.map((set) => {
        let athleteLoads: AthleteLoads | undefined = set.athleteLoads ?? (
          set.sharedLoadKg === undefined
            ? undefined
            : { athlete_1: set.sharedLoadKg, athlete_2: set.sharedLoadKg }
        );
        for (const athleteId of ['athlete_1', 'athlete_2'] as const) {
          const previousLog = getLatestAnalogousLog(workout, athleteId, exerciseId);
          const nextWeight = previousLog
            ? getRecordedWeight(previousLog, previousLog.sessionId === LEGACY_DAY_FIVE_SESSION_ID)
            : undefined;
          if (nextWeight === undefined) {
            continue;
          }
          athleteLoads = {
            ...(athleteLoads ?? { athlete_1: nextWeight, athlete_2: nextWeight }),
            [athleteId]: nextWeight,
          };
        }
        return athleteLoads ? { ...set, athleteLoads, sharedLoadKg: undefined } : set;
      });
      exercisePrescriptions[exerciseId] = { ...prescription, sets };
    }
    return { ...workout, exercisePrescriptions };
  }

  const currentProgram = computed(() =>
    applyRecordedWeights(getPreparationWorkout(currentIndex.value + 1, getNextLegExerciseId())),
  );
  const nextProgram = computed(
    () => PREPARATION_PROGRAM[currentIndex.value + 1] ?? currentProgram.value,
  );
  const formattedProgramNumber = computed(() => String(currentProgram.value.sequenceNumber).padStart(2, '0'));
  const todayDateInfo = computed(() => formatUkrainianDate(new Date()));
  const exerciseLogs = computed(() =>
    athleteProgress.value[selectedAthlete.value].exerciseLogs,
  );
  function getConsecutiveSuccesses(
    athleteId: AthleteId,
    exerciseId: string,
    sessionType: PreparationSessionType,
  ) {
    const athleteLogs = athleteProgress.value[athleteId].exerciseLogs;
    const logs = athleteLogs
      .filter((log) =>
        log.exerciseId === exerciseId
        && log.sessionType === sessionType
        && log.sessionId.startsWith(`training_v${PREPARATION_PROGRAM_VERSION}_`),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (logs.length === 0) {
      return athleteLogs.some((log) =>
        log.sessionId === LEGACY_DAY_FIVE_SESSION_ID
        && log.exerciseId === exerciseId
        && log.sessionType === sessionType
        && log.status === 'GREEN',
      ) ? 1 : 0;
    }
    let successes = 0;
    for (const log of logs) {
      if (log.status !== 'GREEN') {
        break;
      }
      successes += 1;
    }
    return successes;
  }
  const currentStatus = computed<WorkoutHistoryStatus | 'pending'>(() => {
    return athleteProgress.value[selectedAthlete.value].history[currentProgram.value.id]?.status ?? 'pending';
  });
  const isProgramComplete = computed(() => {
    return (
      currentIndex.value === PREPARATION_PROGRAM.length - 1 &&
      currentStatus.value === 'completed'
    );
  });

  function loadState() {
    isLoading = true;
    let shouldSave = true;
    try {
      const savedState = localStorage.getItem(STORAGE_KEY);
      if (savedState) {
        const parsed: unknown = JSON.parse(savedState);
        if (!isRecord(parsed) || !isRecord(parsed.athletes) || !isAthleteId(parsed.selectedAthlete)) {
          throw new Error('Збережений стан послідовної програми має некоректний формат.');
        }
        selectedAthlete.value = parsed.selectedAthlete;
        athleteProgress.value = {
          athlete_1: normalizeAthleteProgress(parsed.athletes.athlete_1),
          athlete_2: normalizeAthleteProgress(parsed.athletes.athlete_2),
        };
        if (parsed.programVersion !== PREPARATION_PROGRAM_VERSION) {
          athleteProgress.value.athlete_1.currentIndex = INITIAL_CURRENT_INDEX;
          athleteProgress.value.athlete_2.currentIndex = INITIAL_CURRENT_INDEX;
        }
        athleteProgress.value.athlete_1.currentIndex =
          athleteProgress.value[selectedAthlete.value].currentIndex;
        athleteProgress.value.athlete_2.currentIndex =
          athleteProgress.value[selectedAthlete.value].currentIndex;
      }
    } catch (error) {
      console.warn('Не вдалося завантажити стан послідовної програми.', error);
      shouldSave = false;
    } finally {
      isLoading = false;
      if (shouldSave) {
        saveState();
      }
    }
  }

  function saveState() {
    if (isLoading) {
      return;
    }
    try {
      const state: StoredProgramState = {
        programVersion: PREPARATION_PROGRAM_VERSION,
        selectedAthlete: selectedAthlete.value,
        athletes: athleteProgress.value,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      console.warn('Не вдалося зберегти стан послідовної програми.', error);
    }
  }

  function showNotification(message: string) {
    notificationMessage.value = message;
    if (notificationTimer) {
      clearTimeout(notificationTimer);
    }
    notificationTimer = setTimeout(() => {
      notificationMessage.value = null;
    }, 4000);
  }

  function recordExerciseLog(log: ExerciseAdaptiveLog, athleteId: AthleteId = selectedAthlete.value) {
    const progress = athleteProgress.value[athleteId];
    progress.exerciseLogs.push(log);
  }

  function setAthleteSessionStatus(
    athleteId: AthleteId,
    status: 'completed' | 'skipped',
  ) {
    const progress = athleteProgress.value[athleteId];
    const timestamp = new Date().toISOString();
    const legExerciseId = legExerciseForWorkout(currentProgram.value);
    progress.history[currentProgram.value.id] = status === 'completed'
      ? { status: 'completed', completedAt: timestamp, ...(legExerciseId ? { legExerciseId } : {}) }
      : { status: 'skipped', skippedAt: timestamp };
  }

  function transitionToNextWorkout() {
    const nextIndex = Math.min(currentIndex.value + 1, PREPARATION_PROGRAM.length - 1);
    athleteProgress.value.athlete_1.currentIndex = nextIndex;
    athleteProgress.value.athlete_2.currentIndex = nextIndex;
    isTransitioning.value = true;
    if (transitionTimer) {
      clearTimeout(transitionTimer);
    }
    transitionTimer = setTimeout(() => {
      isTransitioning.value = false;
    }, 350);
  }

  function markWorkoutStarted() {
    const timestamp = new Date().toISOString();
    const progress = athleteProgress.value[selectedAthlete.value];
    if (!progress.history[currentProgram.value.id]) {
      progress.history[currentProgram.value.id] = {
        status: 'started',
        startedAt: timestamp,
      };
    }
  }

  function saveCurrentStatus(status: Exclude<WorkoutHistoryStatus, 'started'>) {
    const timestamp = new Date().toISOString();
    const progress = athleteProgress.value[selectedAthlete.value];
    const previousEntry = progress.history[currentProgram.value.id];
    const legExerciseId = legExerciseForWorkout(currentProgram.value);
    progress.history[currentProgram.value.id] = status === 'completed'
      ? {
          status,
          ...(previousEntry?.startedAt ? { startedAt: previousEntry.startedAt } : {}),
          completedAt: timestamp,
          ...(legExerciseId ? { legExerciseId } : {}),
        }
      : {
          status,
          ...(previousEntry?.startedAt ? { startedAt: previousEntry.startedAt } : {}),
          skippedAt: timestamp,
        };
  }

  function finishWorkout() {
    if (isProgramComplete.value) {
      showNotification('20-тижневу програму завершено.');
      return;
    }

    if (currentIndex.value === PREPARATION_PROGRAM.length - 1) {
      saveCurrentStatus('completed');
      showNotification('Змагання завершено — 20-тижневу програму пройдено.');
      return;
    }

    if (currentStatus.value === 'pending' || currentStatus.value === 'started') {
      saveCurrentStatus('completed');
    }

    const finishedNumber = currentProgram.value.sequenceNumber;
    transitionToNextWorkout();
    showNotification(`Тренування ${String(finishedNumber).padStart(2, '0')} завершено — відкрите наступне.`);
  }

  function skipWorkout() {
    if (!currentProgram.value.isOptional) {
      console.warn('Пропустити можна лише необов’язкове технічне тренування.');
      return;
    }

    saveCurrentStatus('skipped');
    const skippedNumber = currentProgram.value.sequenceNumber;
    transitionToNextWorkout();
    showNotification(`Тренування ${String(skippedNumber).padStart(2, '0')} пропущено — відкрите наступне.`);
  }

  watch([selectedAthlete, athleteProgress], saveState, { deep: true, flush: 'sync' });

  onMounted(loadState);
  onUnmounted(() => {
    if (notificationTimer) {
      clearTimeout(notificationTimer);
    }
    if (transitionTimer) {
      clearTimeout(transitionTimer);
    }
  });

  return {
    selectedAthlete,
    currentIndex,
    currentProgram,
    nextProgram,
    formattedProgramNumber,
    totalProgramsCount: PREPARATION_PROGRAM.length,
    todayDateInfo,
    notificationMessage,
    isTransitioning,
    currentStatus,
    isProgramComplete,
    exerciseLogs,
    getConsecutiveSuccesses,
    recordExerciseLog,
    setAthleteSessionStatus,
    markWorkoutStarted,
    finishWorkout,
    skipWorkout,
  };
}
