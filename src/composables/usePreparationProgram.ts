import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  DEFAULT_TRAINING_MAXIMUMS,
  getPreparationWorkout,
  PREPARATION_PROGRAM_VERSION,
} from '../data/preparationProgram';
import { computeExtraWeeksForGoal } from '../data/dynamicCycle';
import type { LegExerciseId, ProgramGoalsByAthlete, ProgramMaximumsByAthlete } from '../data/preparationProgram';
import { formatUkrainianDate, getLocalTodayDateString } from './useLocalDate';
import { createAccountSyncController } from '../services/cloudSync';
import type {
  AthleteId,
  ExerciseAdaptiveLog,
  PreparationSessionType,
  TrainingWorkout,
} from '../types/workout';

const STORAGE_KEY = 'ironlog_20_week_sequential_program_v1';
const INITIAL_CURRENT_INDEX = 6;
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
  athlete_1: { ...DEFAULT_TRAINING_MAXIMUMS.athlete_1 },
  athlete_2: { ...DEFAULT_TRAINING_MAXIMUMS.athlete_2 },
};

const INITIAL_TARGET_CATEGORIES: Record<AthleteId, AthleteTargetCategories> = {
  athlete_1: { benchCategory: '83', curlCategory: '82.5' },
  athlete_2: { benchCategory: '82.5', curlCategory: '82.5' },
};

interface StoredProgramState {
  programVersion: number;
  selectedAthlete: AthleteId;
  macrocycle?: number;
  introVolumeOverridePending?: boolean;
  athletes: Record<AthleteId, AthleteProgramProgress>;
}

export interface AthleteGoalStatus {
  benchGoalKg: number | null;
  curlGoalKg: number | null;
  benchBestActualKg: number | null;
  curlBestActualKg: number | null;
  benchAchieved: boolean;
  curlAchieved: boolean;
  allAchieved: boolean;
}

export function resolveGoalKg(
  athleteId: AthleteId,
  field: 'benchCategory' | 'curlCategory',
  category: string | null,
): number | null {
  if (!category) return null;
  if (field === 'curlCategory') {
    if (category === '82.5') return 58;
    if (category === '90') return 57.5;
    return null;
  }
  if (athleteId === 'athlete_1') {
    if (category === '83') return 152.5;
    if (category === '93') return 162.5;
    return null;
  }
  if (category === '82.5') return 132.5;
  if (category === '90') return 140;
  return null;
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
    ? Math.max(0, Math.min(200, Math.trunc(value.currentIndex)))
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


export function usePreparationProgram() {
  const selectedAthlete = ref<AthleteId>('athlete_1');
  const macrocycle = ref<number>(1);
  const introVolumeOverridePending = ref(false);
  const athleteProgress = ref<Record<AthleteId, AthleteProgramProgress>>({
    athlete_1: emptyAthleteProgress('athlete_1'),
    athlete_2: emptyAthleteProgress('athlete_2'),
  });
  const notificationMessage = ref<string | null>(null);
  const isTransitioning = ref(false);
  let notificationTimer: ReturnType<typeof setTimeout> | null = null;
  let transitionTimer: ReturnType<typeof setTimeout> | null = null;
  let isLoading = false;
  let isApplyingRemote = false;

  const currentIndex = computed({
    get: () => athleteProgress.value[selectedAthlete.value].currentIndex,
    set: (index: number) => {
      athleteProgress.value[selectedAthlete.value].currentIndex = Math.max(
        0,
        Math.min(totalProgramsCount.value - 1, Math.trunc(index)),
      );
    },
  });
  function getNextLegExerciseId(): LegExerciseId {
    const completedLegSessions = Object.values(athleteProgress.value)
      .flatMap((progress) => Object.values(progress.history))
      .filter((entry) => entry.status === 'completed' && entry.legExerciseId && entry.completedAt)
      .sort((a, b) => (a.completedAt ?? '').localeCompare(b.completedAt ?? ''));
    const lastLegExerciseId = completedLegSessions.at(-1)?.legExerciseId;
    return lastLegExerciseId === 'split_squat' ? 'leg_press' : 'split_squat';
  }


  const liveMaximums = computed<ProgramMaximumsByAthlete>(() => ({
    athlete_1: athleteProgress.value.athlete_1.trainingMaximums,
    athlete_2: athleteProgress.value.athlete_2.trainingMaximums,
  }));

  const liveGoalWeights = computed<ProgramGoalsByAthlete>(() => ({
    athlete_1: {
      benchGoalKg: resolveGoalKg('athlete_1', 'benchCategory', athleteProgress.value.athlete_1.targetCategories.benchCategory),
      curlGoalKg: resolveGoalKg('athlete_1', 'curlCategory', athleteProgress.value.athlete_1.targetCategories.curlCategory),
    },
    athlete_2: {
      benchGoalKg: resolveGoalKg('athlete_2', 'benchCategory', athleteProgress.value.athlete_2.targetCategories.benchCategory),
      curlGoalKg: resolveGoalKg('athlete_2', 'curlCategory', athleteProgress.value.athlete_2.targetCategories.curlCategory),
    },
  }));

  const extraWeeks = computed(() => {
    const athleteId = selectedAthlete.value;
    const currWeek = Math.floor(athleteProgress.value[athleteId].currentIndex / 5) + 1;
    return computeExtraWeeksForGoal({
      currentTmKg: liveMaximums.value[athleteId].benchPressKg,
      goalKg: liveGoalWeights.value[athleteId]?.benchGoalKg,
      currentDisplayWeek: currWeek,
      stepPerWorkingWeek: 2.5,
      peakAllowanceKg: 2.5,
    });
  });

  const totalProgramsCount = computed(() => (19 + extraWeeks.value) * 5 + 1);

  const currentProgram = computed(() =>
    getPreparationWorkout(
      currentIndex.value + 1,
      getNextLegExerciseId(),
      liveMaximums.value,
      macrocycle.value,
      liveGoalWeights.value,
      extraWeeks.value,
    ),
  );
  const nextProgram = computed(() => {
    const isLastInCycle = currentIndex.value >= totalProgramsCount.value - 1;
    const nextSeq = isLastInCycle ? 1 : currentIndex.value + 2;
    const nextCycle = isLastInCycle ? macrocycle.value + 1 : macrocycle.value;
    return getPreparationWorkout(
      nextSeq,
      getNextLegExerciseId(),
      liveMaximums.value,
      nextCycle,
      liveGoalWeights.value,
      extraWeeks.value,
    );
  });

  const goalStatus = computed<AthleteGoalStatus>(() => {
    const athleteId = selectedAthlete.value;
    const progress = athleteProgress.value[athleteId];
    const benchGoalKg = resolveGoalKg(athleteId, 'benchCategory', progress.targetCategories.benchCategory);
    const curlGoalKg = resolveGoalKg(athleteId, 'curlCategory', progress.targetCategories.curlCategory);

    let benchBestActualKg: number | null = null;
    let curlBestActualKg: number | null = null;
    for (const log of progress.exerciseLogs) {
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

    const benchAchieved = benchGoalKg !== null && benchBestActualKg !== null && benchBestActualKg >= benchGoalKg;
    const curlAchieved = curlGoalKg !== null && curlBestActualKg !== null && curlBestActualKg >= curlGoalKg;
    return {
      benchGoalKg,
      curlGoalKg,
      benchBestActualKg,
      curlBestActualKg,
      benchAchieved,
      curlAchieved,
      allAchieved: benchAchieved && curlAchieved,
    };
  });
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
  function getConsecutiveGreensForExercise(
    athleteId: AthleteId,
    exerciseId: string,
  ): number {
    const logs = athleteProgress.value[athleteId].exerciseLogs
      .filter((log) =>
        !log.isControlTest
        && log.status !== 'NEEDS_REVIEW'
        && log.exerciseId === exerciseId,
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    let count = 0;
    for (const log of logs) {
      if (log.status !== 'GREEN') break;
      count += 1;
    }
    return count;
  }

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
  const canGoBack = computed(() => currentIndex.value > 0 || macrocycle.value > 1);
  const isProgramComplete = computed(() => false);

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
        macrocycle.value = typeof parsed.macrocycle === 'number' && Number.isFinite(parsed.macrocycle) && parsed.macrocycle >= 1
          ? Math.trunc(parsed.macrocycle)
          : 1;
        athleteProgress.value = {
          athlete_1: normalizeAthleteProgress(parsed.athletes.athlete_1, 'athlete_1'),
          athlete_2: normalizeAthleteProgress(parsed.athletes.athlete_2, 'athlete_2'),
        };
        if (parsed.programVersion !== PREPARATION_PROGRAM_VERSION) {
          correctFirstWorkoutSelectionError(athleteProgress.value.athlete_1);
          const previousVersion = typeof parsed.programVersion === 'number' ? parsed.programVersion : 0;
          if (previousVersion < 10) {
            const a1Tm = athleteProgress.value.athlete_1.trainingMaximums;
            const a2Tm = athleteProgress.value.athlete_2.trainingMaximums;
            if (a1Tm.benchPressKg === 115) a1Tm.benchPressKg = DEFAULT_TRAINING_MAXIMUMS.athlete_1.benchPressKg;
            if (a1Tm.strictCurlKg === 35) a1Tm.strictCurlKg = DEFAULT_TRAINING_MAXIMUMS.athlete_1.strictCurlKg;
            if (a2Tm.benchPressKg === 85) a2Tm.benchPressKg = DEFAULT_TRAINING_MAXIMUMS.athlete_2.benchPressKg;
            if (a2Tm.strictCurlKg === 35) a2Tm.strictCurlKg = DEFAULT_TRAINING_MAXIMUMS.athlete_2.strictCurlKg;
            if (athleteProgress.value.athlete_2.targetCategories.benchCategory === '90') {
              athleteProgress.value.athlete_2.targetCategories.benchCategory = '82.5';
            }
          }
          if (previousVersion < 11) {
            if (athleteProgress.value.athlete_1.targetCategories.curlCategory === '90') {
              athleteProgress.value.athlete_1.targetCategories.curlCategory = '82.5';
            }
            if (athleteProgress.value.athlete_2.targetCategories.curlCategory === '90') {
              athleteProgress.value.athlete_2.targetCategories.curlCategory = '82.5';
            }
          }
          const previousIndex = Math.max(
            athleteProgress.value.athlete_1.currentIndex,
            athleteProgress.value.athlete_2.currentIndex,
          );
          const migratedIndex = previousIndex === 0 && completedFirstWorkout(athleteProgress.value.athlete_1)
            ? 1
            : previousIndex;
          athleteProgress.value.athlete_1.currentIndex = migratedIndex;
          athleteProgress.value.athlete_2.currentIndex = migratedIndex;
          introVolumeOverridePending.value = false;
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
        saveState(false);
      }
    }
  }

  function buildStoredState(): StoredProgramState {
    return {
      programVersion: PREPARATION_PROGRAM_VERSION,
      selectedAthlete: selectedAthlete.value,
      macrocycle: macrocycle.value,
      introVolumeOverridePending: introVolumeOverridePending.value,
      athletes: athleteProgress.value,
    };
  }

  function applyRemoteState(remote: StoredProgramState) {
    if (!isRecord(remote) || !isRecord(remote.athletes)) return;
    isApplyingRemote = true;
    try {
      if (isAthleteId(remote.selectedAthlete)) {
        selectedAthlete.value = remote.selectedAthlete;
      }
      if (typeof remote.macrocycle === 'number' && Number.isFinite(remote.macrocycle) && remote.macrocycle >= 1) {
        macrocycle.value = Math.trunc(remote.macrocycle);
      }
      athleteProgress.value = {
        athlete_1: normalizeAthleteProgress(remote.athletes.athlete_1, 'athlete_1'),
        athlete_2: normalizeAthleteProgress(remote.athletes.athlete_2, 'athlete_2'),
      };
      introVolumeOverridePending.value = remote.introVolumeOverridePending === true;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(buildStoredState()));
    } finally {
      isApplyingRemote = false;
    }
  }

  const cloudSync = createAccountSyncController<StoredProgramState>('admin', {
    auxKeys: ['admin_athlete_1', 'admin_athlete_2'],
    getLocalProgramState: buildStoredState,
    applyRemoteProgramState: applyRemoteState,
  });

  function saveState(syncToCloud = true) {
    if (isLoading || isApplyingRemote) {
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(buildStoredState()));
      if (syncToCloud) {
        cloudSync.schedulePush();
      }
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
      maximums.strictCurlKg = Math.round((maximums.strictCurlKg + 1) * 10) / 10;
    }
  }

  function updateTrainingMaximumAfterFailure(athleteId: AthleteId, exerciseId: string) {
    const maximums = athleteProgress.value[athleteId].trainingMaximums;
    if (exerciseId === 'bench_press_paused') {
      maximums.benchPressKg = Math.max(40, Math.round((maximums.benchPressKg - 2.5) * 10) / 10);
    } else if (exerciseId === 'strict_barbell_curl') {
      maximums.strictCurlKg = Math.max(15, Math.round((maximums.strictCurlKg - 1) * 10) / 10);
    }
  }

  const trainingMaximums = computed(() =>
    athleteProgress.value[selectedAthlete.value].trainingMaximums,
  );

  function getTrainingMaximum(athleteId: AthleteId, field: 'benchPressKg' | 'strictCurlKg'): number {
    return athleteProgress.value[athleteId].trainingMaximums[field];
  }

  function setTrainingMaximum(
    athleteId: AthleteId,
    field: 'benchPressKg' | 'strictCurlKg',
    valueKg: number,
  ) {
    if (!Number.isFinite(valueKg)) return;
    const min = field === 'benchPressKg' ? 40 : 15;
    const max = field === 'benchPressKg' ? 250 : 120;
    const clamped = Math.max(min, Math.min(max, Math.round(valueKg * 2) / 2));
    athleteProgress.value[athleteId].trainingMaximums = {
      ...athleteProgress.value[athleteId].trainingMaximums,
      [field]: clamped,
    };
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

  function transitionToNextWorkout(): boolean {
    const wrappedToNewCycle = currentIndex.value >= totalProgramsCount.value - 1;
    const nextIndex = wrappedToNewCycle ? 0 : currentIndex.value + 1;
    if (wrappedToNewCycle) {
      macrocycle.value += 1;
    }
    athleteProgress.value.athlete_1.currentIndex = nextIndex;
    athleteProgress.value.athlete_2.currentIndex = nextIndex;
    isTransitioning.value = true;
    if (transitionTimer) {
      clearTimeout(transitionTimer);
    }
    transitionTimer = setTimeout(() => {
      isTransitioning.value = false;
    }, 350);
    return wrappedToNewCycle;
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

  function finishWorkout(extraNote?: string) {
    if (currentStatus.value === 'pending' || currentStatus.value === 'started') {
      saveCurrentStatus('skipped');
    }

    const finishedNumber = currentProgram.value.sequenceNumber;
    const finishedCycle = macrocycle.value;
    const wrappedToNewCycle = transitionToNextWorkout();
    const baseMsg = wrappedToNewCycle
      ? `Цикл ${finishedCycle} завершено — відкрито Цикл ${macrocycle.value} від актуального TM!`
      : `Тренування ${String(finishedNumber).padStart(2, '0')} завершено — відкрите наступне.`;
    showNotification(extraNote ? `${baseMsg} ${extraNote}` : baseMsg);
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

  function goToPreviousWorkout() {
    if (!canGoBack.value) return;
    if (currentIndex.value > 0) {
      const prevIndex = currentIndex.value - 1;
      athleteProgress.value.athlete_1.currentIndex = prevIndex;
      athleteProgress.value.athlete_2.currentIndex = prevIndex;
    } else if (macrocycle.value > 1) {
      macrocycle.value -= 1;
      const lastIndex = totalProgramsCount.value - 1;
      athleteProgress.value.athlete_1.currentIndex = lastIndex;
      athleteProgress.value.athlete_2.currentIndex = lastIndex;
    }
    isTransitioning.value = true;
    if (transitionTimer) {
      clearTimeout(transitionTimer);
    }
    transitionTimer = setTimeout(() => {
      isTransitioning.value = false;
    }, 350);
    showNotification(`Повернулися до тренування ${String(currentProgram.value.sequenceNumber).padStart(2, '0')} (Цикл ${macrocycle.value}).`);
  }

  watch([selectedAthlete, macrocycle, athleteProgress, introVolumeOverridePending], () => saveState(true), { deep: true, flush: 'sync' });

  onMounted(() => {
    loadState();
    cloudSync.attach();
  });
  onUnmounted(() => {
    cloudSync.detach();
    if (notificationTimer) {
      clearTimeout(notificationTimer);
    }
    if (transitionTimer) {
      clearTimeout(transitionTimer);
    }
  });

  return {
    selectedAthlete,
    macrocycle,
    goalStatus,
    liveGoalWeights,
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
    currentStatus,
    isProgramComplete,
    exerciseLogs,
    trainingMaximums,
    getTrainingMaximum,
    setTrainingMaximum,
    targetCategories,
    setTargetCategory,
    getConsecutiveGreensForExercise,
    getConsecutiveSuccesses,
    getConsecutiveFailures,
    recordExerciseLog,
    updateTrainingMaximumAfterSuccess,
    updateTrainingMaximumAfterFailure,
    setAthleteSessionStatus,
    markWorkoutStarted,
    finishWorkout,
    skipWorkout,
    canGoBack,
    goToPreviousWorkout,
  };
}
