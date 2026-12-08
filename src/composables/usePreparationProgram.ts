import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { getPreparationWorkout, PREPARATION_PROGRAM } from '../data/preparationProgram';
import { formatUkrainianDate } from './useLocalDate';
import type { AthleteId } from '../types/workout';
import type { ExerciseAdaptiveLog } from '../types/workout';

const STORAGE_KEY = 'ironlog_20_week_sequential_program_v1';
const INITIAL_CURRENT_INDEX = 2;

export type WorkoutHistoryStatus = 'started' | 'completed' | 'skipped';

export interface WorkoutHistoryEntry {
  status: WorkoutHistoryStatus;
  startedAt?: string;
  completedAt?: string;
  skippedAt?: string;
}

interface AthleteProgramProgress {
  currentIndex: number;
  history: Record<string, WorkoutHistoryEntry>;
  exerciseLogs: ExerciseAdaptiveLog[];
}

interface StoredProgramState {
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
    ? Math.max(INITIAL_CURRENT_INDEX, Math.min(PREPARATION_PROGRAM.length - 1, Math.trunc(value.currentIndex)))
    : INITIAL_CURRENT_INDEX;
  const history: Record<string, WorkoutHistoryEntry> = {};
  if (isRecord(value.history)) {
    for (const [workoutId, rawEntry] of Object.entries(value.history)) {
      if (!isRecord(rawEntry)) {
        continue;
      }

      const startedAt = typeof rawEntry.startedAt === 'string' ? rawEntry.startedAt : undefined;
      if (rawEntry.status === 'started' && startedAt) {
        history[workoutId] = { status: 'started', startedAt };
      } else if (rawEntry.status === 'completed' && typeof rawEntry.completedAt === 'string') {
        history[workoutId] = {
          status: 'completed',
          ...(startedAt ? { startedAt } : {}),
          completedAt: rawEntry.completedAt,
        };
      } else if (rawEntry.status === 'skipped' && typeof rawEntry.skippedAt === 'string') {
        history[workoutId] = {
          status: 'skipped',
          ...(startedAt ? { startedAt } : {}),
          skippedAt: rawEntry.skippedAt,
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
  const currentProgram = computed(() => getPreparationWorkout(currentIndex.value + 1));
  const nextProgram = computed(
    () => PREPARATION_PROGRAM[currentIndex.value + 1] ?? currentProgram.value,
  );
  const formattedProgramNumber = computed(() => String(currentProgram.value.sequenceNumber).padStart(2, '0'));
  const todayDateInfo = computed(() => formatUkrainianDate(new Date()));
  const exerciseLogs = computed(() =>
    athleteProgress.value[selectedAthlete.value].exerciseLogs,
  );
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
        athleteProgress.value.athlete_1.currentIndex =
          athleteProgress.value[selectedAthlete.value].currentIndex;
        athleteProgress.value.athlete_2.currentIndex =
          athleteProgress.value[selectedAthlete.value].currentIndex;
      }
    } catch (error) {
      console.warn('Не вдалося завантажити стан послідовної програми.', error);
    } finally {
      isLoading = false;
    }
  }

  function saveState() {
    if (isLoading) {
      return;
    }
    try {
      const state: StoredProgramState = {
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
    progress.history[currentProgram.value.id] = status === 'completed'
      ? { status: 'completed', completedAt: timestamp }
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
    progress.history[currentProgram.value.id] = status === 'completed'
      ? {
          status,
          ...(previousEntry?.startedAt ? { startedAt: previousEntry.startedAt } : {}),
          completedAt: timestamp,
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

    saveCurrentStatus('completed');
    if (currentIndex.value === PREPARATION_PROGRAM.length - 1) {
      showNotification('Змагання завершено — 20-тижневу програму пройдено.');
      return;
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
    recordExerciseLog,
    setAthleteSessionStatus,
    markWorkoutStarted,
    finishWorkout,
    skipWorkout,
  };
}
