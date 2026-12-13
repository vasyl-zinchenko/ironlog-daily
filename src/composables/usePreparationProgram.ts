import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  getPreparationSessionType,
  getPreparationWorkout,
  PREPARATION_PROGRAM,
  PREPARATION_PROGRAM_VERSION,
} from '../data/preparationProgram';
import type { LegExerciseId } from '../data/preparationProgram';
import { formatUkrainianDate, getLocalTodayDateString } from './useLocalDate';
import type {
  AthleteId,
  AthleteLoads,
  ExerciseAdaptiveLog,
  PreparationSessionType,
  PrescribedSet,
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

export interface AthleteTargetCategories {
  benchCategory: string | null;
  curlCategory: string | null;
}

interface AthleteProgramProgress {
  currentIndex: number;
  history: Record<string, WorkoutHistoryEntry>;
  exerciseLogs: ExerciseAdaptiveLog[];
  trainingMaximums: {
    benchPressKg: number;
    strictCurlKg: number;
  };
  targetCategories: AthleteTargetCategories;
}

const INITIAL_TRAINING_MAXIMUMS: Record<AthleteId, AthleteProgramProgress['trainingMaximums']> = {
  athlete_1: { benchPressKg: 115, strictCurlKg: 35 },
  athlete_2: { benchPressKg: 85, strictCurlKg: 35 },
};

const INITIAL_TARGET_CATEGORIES: Record<AthleteId, AthleteTargetCategories> = {
  athlete_1: { benchCategory: '83', curlCategory: '90' },
  athlete_2: { benchCategory: '90', curlCategory: '90' },
};

interface StoredProgramState {
  programVersion: number;
  selectedAthlete: AthleteId;
  introVolumeOverridePending?: boolean;
  athletes: Record<AthleteId, AthleteProgramProgress>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function emptyAthleteProgress(athleteId: AthleteId): AthleteProgramProgress {
  return {
    currentIndex: INITIAL_CURRENT_INDEX,
    history: {},
    exerciseLogs: [],
    trainingMaximums: { ...INITIAL_TRAINING_MAXIMUMS[athleteId] },
    targetCategories: { ...INITIAL_TARGET_CATEGORIES[athleteId] },
  };
}

function normalizeAthleteProgress(value: unknown, athleteId: AthleteId): AthleteProgramProgress {
  if (!isRecord(value)) {
    return emptyAthleteProgress(athleteId);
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
  const rawMaximums = isRecord(value.trainingMaximums) ? value.trainingMaximums : {};
  const trainingMaximums = { ...INITIAL_TRAINING_MAXIMUMS[athleteId] };
  if (typeof rawMaximums.benchPressKg === 'number' && Number.isFinite(rawMaximums.benchPressKg) && rawMaximums.benchPressKg > 0) {
    trainingMaximums.benchPressKg = rawMaximums.benchPressKg;
  }
  if (typeof rawMaximums.strictCurlKg === 'number' && Number.isFinite(rawMaximums.strictCurlKg) && rawMaximums.strictCurlKg > 0) {
    trainingMaximums.strictCurlKg = rawMaximums.strictCurlKg;
  }
  const rawCategories = isRecord(value.targetCategories) ? value.targetCategories : {};
  const targetCategories: AthleteTargetCategories = {
    benchCategory: rawCategories.benchCategory === null || typeof rawCategories.benchCategory === 'string'
      ? rawCategories.benchCategory
      : INITIAL_TARGET_CATEGORIES[athleteId].benchCategory,
    curlCategory: rawCategories.curlCategory === null || typeof rawCategories.curlCategory === 'string'
      ? rawCategories.curlCategory
      : INITIAL_TARGET_CATEGORIES[athleteId].curlCategory,
  };
  return { currentIndex: index, history, exerciseLogs, trainingMaximums, targetCategories };
}

function isAthleteId(value: unknown): value is AthleteId {
  return value === 'athlete_1' || value === 'athlete_2';
}

function legExerciseForWorkout(workout: TrainingWorkout): LegExerciseId | undefined {
  const exerciseId = workout.exercises.find((exercise) =>
    exercise.id === 'leg_press' || exercise.id === 'split_squat',
  )?.id;
  return exerciseId === 'leg_press' || exerciseId === 'split_squat' ? exerciseId : undefined;
}

function completedFirstWorkout(progress: AthleteProgramProgress): boolean {
  const firstWorkoutIds = [
    'training_v7_01',
    'training_v6_01',
    'training_v5_01',
    'training_01',
  ];
  return firstWorkoutIds.some((sessionId) =>
    progress.history[sessionId]?.status === 'completed'
    || progress.exerciseLogs.some((log) =>
      log.sessionId === sessionId
      && (log.exerciseId === 'bench_press_paused' || log.exerciseId === 'strict_barbell_curl')
      && log.actualSets.length > 0,
    ),
  );
}

function correctFirstWorkoutSelectionError(progress: AthleteProgramProgress) {
  for (const log of progress.exerciseLogs) {
    if (
      (
        log.sessionId === 'training_v6_01'
        || log.sessionId === 'training_v7_01'
        || log.sessionId === 'training_v5_01'
        || log.sessionId === 'training_01'
      )
      && log.exerciseId === 'bench_press_paused'
      && log.actualSets.some((set) => set.weightKg === 65)
    ) {
      log.status = 'NEEDS_REVIEW';
      log.correctionText = 'Фактичні 65 кг збережено; помилка вибору ваги не вважається невиконанням плану.';
      delete log.nextWeightKg;
    }
  }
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
  const introVolumeOverridePending = ref(true);
  const athleteProgress = ref<Record<AthleteId, AthleteProgramProgress>>({
    athlete_1: emptyAthleteProgress('athlete_1'),
    athlete_2: emptyAthleteProgress('athlete_2'),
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
    const completedLegSessions = Object.values(athleteProgress.value)
      .flatMap((progress) => Object.values(progress.history))
      .filter((entry) => entry.status === 'completed' && entry.legExerciseId && entry.completedAt)
      .sort((a, b) => (a.completedAt ?? '').localeCompare(b.completedAt ?? ''));
    const lastLegExerciseId = completedLegSessions.at(-1)?.legExerciseId;
    return lastLegExerciseId === 'leg_press' ? 'split_squat' : 'leg_press';
  }

  function getLatestAnalogousLog(
    workout: TrainingWorkout,
    athleteId: AthleteId,
    exerciseId: string,
  ): ExerciseAdaptiveLog | undefined {
    const logs = athleteProgress.value[athleteId].exerciseLogs;
    const sessionType = getPreparationSessionType(workout.workoutType);
    const isAnalogousLog = (log: ExerciseAdaptiveLog) =>
      !log.isControlTest
      && log.status !== 'NEEDS_REVIEW'
      && log.sessionType === sessionType
      && log.exerciseId === exerciseId;
    const analogousLogs = logs.filter((log) =>
      isAnalogousLog(log) && log.sessionId.startsWith(`training_v${PREPARATION_PROGRAM_VERSION}_`),
    );
    if (analogousLogs.length > 0) {
      return analogousLogs.reduce((latest, log) =>
        log.createdAt > latest.createdAt ? log : latest,
      );
    }
    const previousProgramLogs = logs.filter((log) =>
      isAnalogousLog(log)
      && (/^training_v\d+_/.test(log.sessionId) || log.sessionId === LEGACY_DAY_FIVE_SESSION_ID),
    );
    if (previousProgramLogs.length > 0) {
      return previousProgramLogs.reduce((latest, log) =>
        log.createdAt > latest.createdAt ? log : latest,
      );
    }
    return undefined;
  }

  function applyRecordedWeights(workout: TrainingWorkout): TrainingWorkout {
    const exercisePrescriptions = { ...workout.exercisePrescriptions };
    const isIntroVolumeSession = introVolumeOverridePending.value && workout.workoutType === '3';
    for (const exerciseId of ['bench_press_paused', 'strict_barbell_curl']) {
      const prescription = exercisePrescriptions[exerciseId];
      if (!prescription || prescription.isControlTest) {
        continue;
      }
      const sourceSets = prescription.sets;
      const setsToAdjust = isIntroVolumeSession && exerciseId === 'bench_press_paused'
        ? Array.from({ length: 4 }, (_, index) =>
            sourceSets[Math.min(index, sourceSets.length - 1)],
          ).filter((set): set is PrescribedSet => Boolean(set))
        : sourceSets;
      const sets = setsToAdjust.map((set) => {
        let athleteLoads: AthleteLoads | undefined = set.athleteLoads ?? (
          set.sharedLoadKg === undefined
            ? undefined
            : { athlete_1: set.sharedLoadKg, athlete_2: set.sharedLoadKg }
        );
        for (const athleteId of ['athlete_1', 'athlete_2'] as const) {
          if (
            exerciseId === 'bench_press_paused'
            && athleteId === 'athlete_1'
            && (
              isIntroVolumeSession
              || (workout.workoutType === '1' && set.reps === '1')
            )
          ) {
            continue;
          }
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
        const athleteReps = isIntroVolumeSession && exerciseId === 'bench_press_paused'
          ? { ...set.athleteReps, athlete_1: '6' }
          : set.athleteReps;
        const correctedLoads = isIntroVolumeSession && exerciseId === 'bench_press_paused'
          ? { ...(athleteLoads ?? { athlete_1: 80, athlete_2: 45 }), athlete_1: 80 }
          : athleteLoads;
        return {
          ...set,
          ...(correctedLoads ? { athleteLoads: correctedLoads } : {}),
          ...(athleteReps ? { athleteReps } : {}),
          sharedLoadKg: undefined,
        };
      });
      exercisePrescriptions[exerciseId] = {
        ...prescription,
        sets,
        ...(isIntroVolumeSession && exerciseId === 'bench_press_paused'
          ? {
              athleteNotes: {
                ...prescription.athleteNotes,
                athlete_1: 'Василю: 80 кг на 4×6. За нестабільної розминки знизити до 75 кг; за болю припинити вправу.',
              },
            }
          : {}),
      };
    }
    return { ...workout, exercisePrescriptions };
  }

  function applyInclineWeights(workout: TrainingWorkout): TrainingWorkout {
    const exercisePrescriptions = { ...workout.exercisePrescriptions };
    const inclineIds = ['incline_barbell_press_20_30', 'incline_dumbbell_press_20_30'];
    for (const exerciseId of inclineIds) {
      const prescription = exercisePrescriptions[exerciseId];
      if (!prescription) continue;
      const isBarbell = exerciseId === 'incline_barbell_press_20_30';
      const sets = prescription.sets.map((set) => {
        const getLoad = (athleteId: AthleteId) => {
          const tm = athleteProgress.value[athleteId].trainingMaximums.benchPressKg;
          return isBarbell
            ? Math.floor((tm * 0.55) / 5) * 5
            : Math.round((tm * 0.175) / 2.5) * 2.5;
        };
        const athleteLoads: AthleteLoads = {
          athlete_1: getLoad('athlete_1'),
          athlete_2: getLoad('athlete_2'),
        };
        return { ...set, athleteLoads, sharedLoadKg: undefined };
      });
      exercisePrescriptions[exerciseId] = { ...prescription, sets };
    }
    return { ...workout, exercisePrescriptions };
  }

  const currentProgram = computed(() => applyInclineWeights(
    applyRecordedWeights(getPreparationWorkout(currentIndex.value + 1, getNextLegExerciseId())),
  ));
  const nextProgram = computed(
    () => applyInclineWeights(
      applyRecordedWeights(
        getPreparationWorkout(
          Math.min(currentIndex.value + 2, PREPARATION_PROGRAM.length),
          getNextLegExerciseId(),
        ),
      ),
    ),
  );
  const formattedProgramNumber = computed(() => String(currentProgram.value.sequenceNumber).padStart(2, '0'));
  const todayDateInfo = computed(() => formatUkrainianDate(new Date()));
  const restRecommendation = computed(() => {
    const days = [...new Set(
      Object.values(athleteProgress.value.athlete_1.history)
        .filter((entry) => entry.status === 'completed' && entry.completedAt)
        .map((entry) => getLocalTodayDateString(new Date(entry.completedAt!))),
    )].sort((a, b) => b.localeCompare(a));
    if (days.length < 2) return null;

    let streak = 1;
    for (let index = 1; index < days.length; index += 1) {
      const currentDay = Date.parse(`${days[index - 1]}T00:00:00Z`);
      const previousDay = Date.parse(`${days[index]}T00:00:00Z`);
      if (currentDay - previousDay !== 86_400_000) break;
      streak += 1;
    }

    const today = getLocalTodayDateString();
    const lastTrainingDay = Date.parse(`${days[0]}T00:00:00Z`);
    const todayTime = Date.parse(`${today}T00:00:00Z`);
    const daysSinceTraining = (todayTime - lastTrainingDay) / 86_400_000;
    return streak >= 2 && daysSinceTraining <= 1
      ? `Зафіксовано ${streak} тренувальні дні поспіль. Рекомендується день відпочинку; він не змінює чергу тренувань.`
      : null;
  });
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
        !log.isControlTest
        && log.status !== 'NEEDS_REVIEW'
        && log.exerciseId === exerciseId
        && log.sessionType === sessionType
        && (/^training_v\d+_/.test(log.sessionId) || log.sessionId === LEGACY_DAY_FIVE_SESSION_ID),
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
  function getConsecutiveFailures(
    athleteId: AthleteId,
    exerciseId: string,
    sessionType: PreparationSessionType,
  ) {
    const logs = athleteProgress.value[athleteId].exerciseLogs
      .filter((log) =>
        !log.isControlTest
        && log.status !== 'NEEDS_REVIEW'
        && log.exerciseId === exerciseId
        && log.sessionType === sessionType
        && (/^training_v\d+_/.test(log.sessionId) || log.sessionId === LEGACY_DAY_FIVE_SESSION_ID),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    let failures = 0;
    for (const log of logs) {
      if (log.status !== 'ORANGE' && log.status !== 'RED') break;
      failures += 1;
    }
    return failures;
  }
  const currentStatus = computed<WorkoutHistoryStatus | 'pending'>(() => {
    return athleteProgress.value[selectedAthlete.value].history[currentProgram.value.id]?.status ?? 'pending';
  });
  const isProgramComplete = computed(() => {
    return (
      currentIndex.value === PREPARATION_PROGRAM.length - 1 &&
      (currentStatus.value === 'completed' || currentStatus.value === 'skipped')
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
          athlete_1: normalizeAthleteProgress(parsed.athletes.athlete_1, 'athlete_1'),
          athlete_2: normalizeAthleteProgress(parsed.athletes.athlete_2, 'athlete_2'),
        };
        if (parsed.programVersion !== PREPARATION_PROGRAM_VERSION) {
          correctFirstWorkoutSelectionError(athleteProgress.value.athlete_1);
          const previousIndex = Math.max(
            athleteProgress.value.athlete_1.currentIndex,
            athleteProgress.value.athlete_2.currentIndex,
          );
          const migratedIndex = previousIndex === 0 && completedFirstWorkout(athleteProgress.value.athlete_1)
            ? 1
            : previousIndex;
          athleteProgress.value.athlete_1.currentIndex = migratedIndex;
          athleteProgress.value.athlete_2.currentIndex = migratedIndex;
          introVolumeOverridePending.value = true;
        } else {
          introVolumeOverridePending.value = parsed.introVolumeOverridePending === true;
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
        introVolumeOverridePending: introVolumeOverridePending.value,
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
    if (
      athleteId === 'athlete_1'
      && log.exerciseId === 'bench_press_paused'
      && currentProgram.value.workoutType === '3'
      && introVolumeOverridePending.value
    ) {
      introVolumeOverridePending.value = false;
    }
  }

  function updateTrainingMaximumAfterSuccess(athleteId: AthleteId, exerciseId: string) {
    const maximums = athleteProgress.value[athleteId].trainingMaximums;
    if (exerciseId === 'bench_press_paused') {
      maximums.benchPressKg = Math.round((maximums.benchPressKg + 2.5) * 10) / 10;
    } else if (exerciseId === 'strict_barbell_curl') {
      maximums.strictCurlKg = Math.round((maximums.strictCurlKg + 0.5) * 10) / 10;
    }
  }

  function updateTrainingMaximumAfterFailure(athleteId: AthleteId, exerciseId: string) {
    const maximums = athleteProgress.value[athleteId].trainingMaximums;
    if (exerciseId === 'bench_press_paused') {
      maximums.benchPressKg = Math.max(40, Math.round((maximums.benchPressKg - 2.5) * 10) / 10);
    } else if (exerciseId === 'strict_barbell_curl') {
      maximums.strictCurlKg = Math.max(15, Math.round((maximums.strictCurlKg - 0.5) * 10) / 10);
    }
  }

  const targetCategories = computed(() =>
    athleteProgress.value[selectedAthlete.value].targetCategories,
  );

  function setTargetCategory(
    athleteId: AthleteId,
    field: 'benchCategory' | 'curlCategory',
    category: string | null,
  ) {
    athleteProgress.value[athleteId].targetCategories = {
      ...athleteProgress.value[athleteId].targetCategories,
      [field]: category,
    };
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
      if (currentStatus.value === 'pending' || currentStatus.value === 'started') {
        saveCurrentStatus('skipped');
      }
      showNotification('Змагання завершено — 20-тижневу програму пройдено.');
      return;
    }

    if (currentStatus.value === 'pending' || currentStatus.value === 'started') {
      saveCurrentStatus('skipped');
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

  watch([selectedAthlete, athleteProgress, introVolumeOverridePending], saveState, { deep: true, flush: 'sync' });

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
    restRecommendation,
    notificationMessage,
    isTransitioning,
    currentStatus,
    isProgramComplete,
    exerciseLogs,
    targetCategories,
    setTargetCategory,
    getConsecutiveSuccesses,
    getConsecutiveFailures,
    recordExerciseLog,
    updateTrainingMaximumAfterSuccess,
    updateTrainingMaximumAfterFailure,
    setAthleteSessionStatus,
    markWorkoutStarted,
    finishWorkout,
    skipWorkout,
  };
}
