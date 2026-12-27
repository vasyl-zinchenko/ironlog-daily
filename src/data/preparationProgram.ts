import { EXERCISE_LIBRARY } from './exercises';
import { resolveTemplateWeek } from './dynamicCycle';
import type { Exercise } from '../types/exercise';
import type {
  AthleteId,
  AthleteLoads,
  ExercisePrescription,
  PreparationSessionType,
  PreparationWorkoutType,
  PrescribedSet,
  TrainingWorkout,
} from '../types/workout';

export interface AthleteTrainingMaximums {
  benchPressKg: number;
  strictCurlKg: number;
}

export type ProgramMaximumsByAthlete = Record<AthleteId, AthleteTrainingMaximums>;

export interface AthleteGoalWeights {
  benchGoalKg?: number | null;
  curlGoalKg?: number | null;
}

export type ProgramGoalsByAthlete = Partial<Record<AthleteId, AthleteGoalWeights>>;

interface PercentSegment {
  sets: number;
  reps: string;
  pct: number;
}

interface DualBenchPlan {
  athlete_1: PercentSegment[];
  athlete_2: PercentSegment[];
}

const DELOAD_WEEKS = new Set([4, 8, 12, 16]);
const LEG_EXERCISE_IDS = ['leg_press', 'split_squat'] as const;
const WORKOUT_TYPES: PreparationWorkoutType[] = ['1', '2', '3', '4', '5'];

export const TOTAL_PROGRAM_SESSIONS = 96;
export const PREPARATION_PROGRAM_VERSION = 11;

export const DEFAULT_TRAINING_MAXIMUMS: ProgramMaximumsByAthlete = {
  athlete_1: { benchPressKg: 120, strictCurlKg: 37.5 },
  athlete_2: { benchPressKg: 92.5, strictCurlKg: 37.5 },
};

export type LegExerciseId = typeof LEG_EXERCISE_IDS[number];

export function roundToIncrement(value: number, step: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(step) || step <= 0) return value;
  return Math.round(value / step) * step;
}

export function calculateInclineBarbellWeight(benchTm: number): number {
  return Math.max(20, Math.floor((benchTm * 0.6) / 2.5) * 2.5);
}

export function calculateInclineDumbbellWeight(benchTm: number): number {
  return Math.max(5, Math.round((benchTm * 0.21) / 2.5) * 2.5);
}

export function calculateHammerCurlDumbbellWeight(curlTm: number): number {
  return Math.max(5, Math.round((curlTm * 0.34) / 2.5) * 2.5);
}

export function calculateDumbbellCurlWeight(curlTm: number): number {
  return Math.max(5, Math.round((curlTm * 0.28) / 2.5) * 2.5);
}

export function calculatePreacherCurlWeight(curlTm: number): number {
  return Math.max(15, Math.round((curlTm * 0.65) / 2.5) * 2.5);
}

const BICEPS_ACCESSORY_ROTATION = ['hammer_curls', 'biceps_machine', 'dumbbell_biceps_curl'] as const;
type BicepsAccessoryId = typeof BICEPS_ACCESSORY_ROTATION[number];

const seg = (sets: number, reps: string, pct: number): PercentSegment => ({ sets, reps, pct });

/**
 * Силовий жим лежачи з паузою (Тренування 1), відсотки від індивідуального Bench TM.
 * Тижні 1–3: адаптація до паузи; 5–7: об'єм-сила; 9–11: силова (з одиночними для Василя);
 * 13–15: інтенсифікація/пік (одиночні для обох); 17–19: підведення (taper).
 */
const BENCH_STRENGTH_PLAN: Record<number, DualBenchPlan> = {
  1: { athlete_1: [seg(3, '6', 0.78)], athlete_2: [seg(3, '6', 0.76)] },
  2: { athlete_1: [seg(3, '6', 0.79)], athlete_2: [seg(3, '6', 0.78)] },
  3: { athlete_1: [seg(3, '5', 0.82)], athlete_2: [seg(3, '6', 0.80)] },
  5: { athlete_1: [seg(3, '5', 0.82)], athlete_2: [seg(3, '5', 0.81)] },
  6: { athlete_1: [seg(3, '5', 0.84)], athlete_2: [seg(3, '5', 0.83)] },
  7: { athlete_1: [seg(3, '4', 0.86)], athlete_2: [seg(3, '5', 0.84)] },
  9: { athlete_1: [seg(1, '1', 0.90), seg(2, '4', 0.83)], athlete_2: [seg(3, '4', 0.83)] },
  10: { athlete_1: [seg(1, '1', 0.92), seg(2, '3', 0.85)], athlete_2: [seg(3, '4', 0.85)] },
  11: { athlete_1: [seg(1, '1', 0.94), seg(2, '3', 0.87)], athlete_2: [seg(3, '4', 0.86)] },
  13: { athlete_1: [seg(1, '1', 0.95), seg(2, '3', 0.88)], athlete_2: [seg(1, '1', 0.94), seg(2, '3', 0.87)] },
  14: { athlete_1: [seg(1, '1', 0.97), seg(2, '2', 0.90)], athlete_2: [seg(1, '1', 0.96), seg(2, '2', 0.89)] },
  15: { athlete_1: [seg(1, '1', 0.99), seg(2, '2', 0.91)], athlete_2: [seg(1, '1', 0.98), seg(2, '2', 0.90)] },
  17: { athlete_1: [seg(1, '1', 0.95), seg(2, '3', 0.85)], athlete_2: [seg(1, '1', 0.94), seg(2, '3', 0.84)] },
  18: { athlete_1: [seg(1, '1', 0.90), seg(2, '2', 0.80)], athlete_2: [seg(1, '1', 0.90), seg(2, '2', 0.80)] },
  19: { athlete_1: [seg(2, '2', 0.75)], athlete_2: [seg(2, '2', 0.75)] },
};

/**
 * Контрольні підходи жиму у розвантажувальні тижні (4, 8, 12, 16).
 */
const BENCH_CONTROL_PCT: Record<number, { top: number; backoff: number; reps: string }> = {
  4: { top: 0.84, backoff: 0.74, reps: '3' },
  8: { top: 0.86, backoff: 0.76, reps: '3' },
  12: { top: 0.88, backoff: 0.78, reps: '3' },
  16: { top: 0.90, backoff: 0.80, reps: '2' },
};

/**
 * Об'ємний жим лежачи з паузою (Тренування 3), відсотки від індивідуального Bench TM.
 */
const BENCH_VOLUME_PLAN: Record<number, DualBenchPlan> = {
  1: { athlete_1: [seg(3, '8', 0.70)], athlete_2: [seg(3, '8', 0.70)] },
  2: { athlete_1: [seg(3, '8', 0.71)], athlete_2: [seg(3, '8', 0.71)] },
  3: { athlete_1: [seg(3, '8', 0.73)], athlete_2: [seg(3, '8', 0.73)] },
  4: { athlete_1: [seg(2, '6', 0.66)], athlete_2: [seg(2, '6', 0.66)] },
  5: { athlete_1: [seg(3, '6', 0.75)], athlete_2: [seg(3, '6', 0.74)] },
  6: { athlete_1: [seg(3, '6', 0.76)], athlete_2: [seg(3, '6', 0.75)] },
  7: { athlete_1: [seg(3, '6', 0.78)], athlete_2: [seg(3, '6', 0.77)] },
  8: { athlete_1: [seg(2, '5', 0.68)], athlete_2: [seg(2, '5', 0.68)] },
  9: { athlete_1: [seg(3, '5', 0.78)], athlete_2: [seg(3, '5', 0.77)] },
  10: { athlete_1: [seg(3, '5', 0.80)], athlete_2: [seg(3, '5', 0.79)] },
  11: { athlete_1: [seg(3, '4', 0.81)], athlete_2: [seg(3, '4', 0.80)] },
  12: { athlete_1: [seg(2, '4', 0.70)], athlete_2: [seg(2, '4', 0.70)] },
  13: { athlete_1: [seg(3, '4', 0.80)], athlete_2: [seg(3, '4', 0.80)] },
  14: { athlete_1: [seg(3, '4', 0.82)], athlete_2: [seg(3, '4', 0.81)] },
  15: { athlete_1: [seg(3, '3', 0.82)], athlete_2: [seg(3, '3', 0.82)] },
  16: { athlete_1: [seg(2, '3', 0.72)], athlete_2: [seg(2, '3', 0.72)] },
  17: { athlete_1: [seg(2, '3', 0.76)], athlete_2: [seg(2, '3', 0.76)] },
  18: { athlete_1: [seg(2, '3', 0.72)], athlete_2: [seg(2, '3', 0.72)] },
  19: { athlete_1: [seg(2, '2', 0.66)], athlete_2: [seg(2, '2', 0.66)] },
};

/**
 * Важкий суворий підйом на біцепс (Тренування 1), відсотки від індивідуального Curl TM.
 */
const CURL_STRENGTH_PLAN: Record<number, PercentSegment[]> = {
  1: [seg(3, '5', 0.78)],
  2: [seg(3, '5', 0.80)],
  3: [seg(3, '4', 0.82)],
  4: [seg(2, '4', 0.70)],
  5: [seg(3, '4', 0.82)],
  6: [seg(3, '4', 0.84)],
  7: [seg(3, '3', 0.86)],
  8: [seg(2, '3', 0.72)],
  9: [seg(1, '1', 0.90), seg(2, '3', 0.84)],
  10: [seg(1, '1', 0.92), seg(2, '3', 0.86)],
  11: [seg(1, '1', 0.94), seg(2, '3', 0.88)],
  12: [seg(2, '3', 0.74)],
  13: [seg(1, '1', 0.95), seg(2, '2', 0.89)],
  14: [seg(1, '1', 0.97), seg(2, '2', 0.91)],
  15: [seg(1, '1', 0.99), seg(2, '2', 0.92)],
  16: [seg(2, '2', 0.74)],
  17: [seg(1, '1', 0.95), seg(2, '2', 0.86)],
  18: [seg(2, '2', 0.82)],
  19: [seg(2, '2', 0.74)],
};

/**
 * Об'ємний суворий підйом на біцепс (Тренування 4, перша вправа).
 */
const CURL_VOLUME_PLAN: Record<number, PercentSegment[]> = {
  1: [seg(3, '7', 0.70)],
  2: [seg(3, '7', 0.71)],
  3: [seg(3, '7', 0.73)],
  5: [seg(3, '6', 0.74)],
  6: [seg(3, '6', 0.75)],
  7: [seg(3, '6', 0.77)],
  9: [seg(3, '6', 0.77)],
  10: [seg(3, '6', 0.79)],
  11: [seg(3, '6', 0.80)],
  13: [seg(3, '5', 0.80)],
  14: [seg(3, '5', 0.82)],
  15: [seg(3, '5', 0.82)],
  17: [seg(2, '5', 0.74)],
  18: [seg(2, '5', 0.70)],
  19: [seg(2, '3', 0.65)],
};

const CURL_CONTROL_PCT: Record<number, { pct: number; reps: string }> = {
  4: { pct: 0.84, reps: '3' },
  8: { pct: 0.86, reps: '3' },
  12: { pct: 0.88, reps: '3' },
  16: { pct: 0.90, reps: '2' },
};

function expandSegments(segments: PercentSegment[], tm: number, step: number): { reps: string; weight: number }[] {
  return segments.flatMap(({ sets, reps, pct }) =>
    Array.from({ length: sets }, () => ({
      reps,
      weight: Math.max(step * 4, roundToIncrement(tm * pct, step)),
    })),
  );
}

function buildDualBenchSets(
  plan: DualBenchPlan,
  maximums: ProgramMaximumsByAthlete,
): PrescribedSet[] {
  const a1 = expandSegments(plan.athlete_1, maximums.athlete_1.benchPressKg, 2.5);
  const a2 = expandSegments(plan.athlete_2, maximums.athlete_2.benchPressKg, 2.5);
  const maxLen = Math.max(a1.length, a2.length);
  const sets: PrescribedSet[] = [];
  for (let i = 0; i < maxLen; i += 1) {
    const s1 = a1[i] ?? a1[a1.length - 1];
    const s2 = a2[i] ?? a2[a2.length - 1];
    const repsMatch = s1.reps === s2.reps;
    sets.push({
      reps: s1.reps,
      ...(repsMatch ? {} : { athleteReps: { athlete_1: s1.reps, athlete_2: s2.reps } }),
      athleteLoads: { athlete_1: s1.weight, athlete_2: s2.weight },
      ...(i >= a2.length ? { isOptional: false } : {}),
    });
  }
  return sets;
}

function buildCurlSets(
  segments: PercentSegment[],
  maximums: ProgramMaximumsByAthlete,
): PrescribedSet[] {
  const a1 = expandSegments(segments, maximums.athlete_1.strictCurlKg, 0.5);
  const a2 = expandSegments(segments, maximums.athlete_2.strictCurlKg, 0.5);
  return a1.map((s1, i) => ({
    reps: s1.reps,
    athleteLoads: { athlete_1: s1.weight, athlete_2: (a2[i] ?? s1).weight },
  }));
}

function summarizeSegments(segments: PercentSegment[]): string {
  return segments.map(({ sets, reps }) => `${sets}×${reps}`).join(' + ');
}

function repeatSets(
  count: number,
  reps: string,
  options: { load?: number; athleteLoads?: AthleteLoads } = {},
): PrescribedSet[] {
  return Array.from({ length: count }, () => ({
    reps,
    ...(options.load === undefined ? {} : { sharedLoadKg: options.load }),
    ...(options.athleteLoads === undefined ? {} : { athleteLoads: options.athleteLoads }),
  }));
}

export function getPreparationSessionType(workoutType: PreparationWorkoutType): PreparationSessionType {
  if (workoutType === '1') return 'strength';
  if (workoutType === '3' || workoutType === '4') return 'volume';
  if (workoutType === 'competition') return 'competition';
  return 'technique';
}

function getPhaseLabel(week: number): string {
  if (week <= 3) return 'Адаптація до змагальної паузи та техніки';
  if (DELOAD_WEEKS.has(week)) return 'Розвантаження та контрольний підхід';
  if (week <= 7) return 'Накопичення об’єму та сили';
  if (week <= 11) return 'Силова фаза';
  if (week <= 15) return 'Інтенсифікація та пікові ваги';
  if (week <= 18) return 'Підведення (taper)';
  if (week === 19) return 'Збереження свіжості перед стартом';
  return 'Змагання або контрольна проходка';
}

function createWorkout(
  sequenceNumber: number,
  week: number,
  workoutType: PreparationWorkoutType,
  legExerciseId: LegExerciseId,
  maximums: ProgramMaximumsByAthlete = DEFAULT_TRAINING_MAXIMUMS,
  macrocycle = 1,
  goalWeights?: ProgramGoalsByAthlete,
  displayWeek?: number,
): TrainingWorkout {
  const shownWeek = displayWeek ?? week;
  const exercisePrescriptions: Record<string, ExercisePrescription> = {};
  const exercises: Exercise[] = [];
  const reduced = DELOAD_WEEKS.has(week) || week >= 17;

  function addExercise(
    exerciseId: string,
    summary: string,
    sets: PrescribedSet[],
    options: {
      note?: string;
      athleteNotes?: Partial<Record<AthleteId, string>>;
      barbellTotalWeight?: boolean;
      loadUnit?: 'barbell_total' | 'per_dumbbell';
      isControlTest?: boolean;
    } = {},
  ) {
    exercises.push({ ...EXERCISE_LIBRARY[exerciseId], sets: sets.length, reps: summary });
    exercisePrescriptions[exerciseId] = { sets, ...options };
  }

  function addInclineBarbellPress() {
    const sets = reduced ? 2 : 3;
    const w1 = calculateInclineBarbellWeight(maximums.athlete_1.benchPressKg);
    const w2 = calculateInclineBarbellWeight(maximums.athlete_2.benchPressKg);
    addExercise(
      'incline_barbell_press_20_30',
      `${sets}×6–8`,
      repeatSets(sets, '6–8', { athleteLoads: { athlete_1: w1, athlete_2: w2 } }),
      {
        loadUnit: 'barbell_total',
        barbellTotalWeight: true,
        note: 'Лава 20–30°. Вага автоматично розрахована від 60% Bench TM; працюйте контрольовано із запасом 2 повторення.',
      },
    );
  }

  function addInclineDumbbellPress() {
    const sets = reduced ? 2 : 3;
    const w1 = calculateInclineDumbbellWeight(maximums.athlete_1.benchPressKg);
    const w2 = calculateInclineDumbbellWeight(maximums.athlete_2.benchPressKg);
    addExercise(
      'incline_dumbbell_press_20_30',
      `${sets}×8–10`,
      repeatSets(sets, '8–10', { athleteLoads: { athlete_1: w1, athlete_2: w2 } }),
      {
        loadUnit: 'per_dumbbell',
        note: 'Лава 20–30°. Вага вказана на одну гантель (21% Bench TM); залишайте 2 повторення в запасі.',
      },
    );
  }

  function addLegExercise(sets: number, reps: string, note: string) {
    addExercise(legExerciseId, `${sets}×${reps}`, repeatSets(sets, reps), { note });
  }

  function addCalfRaise() {
    const sets = reduced ? 2 : 3;
    addExercise('calf_machine', `${sets}×12–15`, repeatSets(sets, '12–15'));
  }

  function addBicepsAccessory(variant: BicepsAccessoryId) {
    const sets = reduced ? 2 : 3;
    if (variant === 'biceps_machine') {
      const w1 = calculatePreacherCurlWeight(maximums.athlete_1.strictCurlKg);
      const w2 = calculatePreacherCurlWeight(maximums.athlete_2.strictCurlKg);
      addExercise(
        'biceps_machine',
        `${sets}×10–12`,
        repeatSets(sets, '10–12', { athleteLoads: { athlete_1: w1, athlete_2: w2 } }),
        {
          loadUnit: 'barbell_total',
          barbellTotalWeight: true,
          note: 'Лавка Скотта / тренажер біцепса (вага загалом, авто від TM біцепса). Чиста ізоляція без ривків, лікті притиснуті до опори.',
        },
      );
      return;
    }

    const isHammer = variant === 'hammer_curls';
    const w1 = isHammer
      ? calculateHammerCurlDumbbellWeight(maximums.athlete_1.strictCurlKg)
      : calculateDumbbellCurlWeight(maximums.athlete_1.strictCurlKg);
    const w2 = isHammer
      ? calculateHammerCurlDumbbellWeight(maximums.athlete_2.strictCurlKg)
      : calculateDumbbellCurlWeight(maximums.athlete_2.strictCurlKg);
    addExercise(
      variant,
      `${sets}×10–12`,
      repeatSets(sets, '10–12', { athleteLoads: { athlete_1: w1, athlete_2: w2 } }),
      {
        loadUnit: 'per_dumbbell',
        note: isHammer
          ? 'Вага вказана на одну гантель (авто від TM біцепса). Нейтральний хват — укріплює брахіаліс, передпліччя та лікті для суворого підйому.'
          : 'Вага вказана на одну гантель (авто від TM біцепса). Плавна супінація без розгойдування — вирівнює силу обох рук.',
      },
    );
  }

  if (workoutType === 'competition') {
    const a1BenchGoal = goalWeights?.athlete_1?.benchGoalKg;
    const a2BenchGoal = goalWeights?.athlete_2?.benchGoalKg;
    const a1CurlGoal = goalWeights?.athlete_1?.curlGoalKg;
    const a2CurlGoal = goalWeights?.athlete_2?.curlGoalKg;
    const benchA1 = a1BenchGoal && a1BenchGoal > 0
      ? Math.max(roundToIncrement(maximums.athlete_1.benchPressKg, 2.5), a1BenchGoal)
      : roundToIncrement(maximums.athlete_1.benchPressKg * 1.015, 2.5);
    const benchA2 = a2BenchGoal && a2BenchGoal > 0
      ? Math.max(roundToIncrement(maximums.athlete_2.benchPressKg, 2.5), a2BenchGoal)
      : roundToIncrement(maximums.athlete_2.benchPressKg * 1.015, 2.5);
    const curlA1 = a1CurlGoal && a1CurlGoal > 0
      ? Math.max(roundToIncrement(maximums.athlete_1.strictCurlKg, 0.5), a1CurlGoal)
      : roundToIncrement(maximums.athlete_1.strictCurlKg * 1.045, 0.5);
    const curlA2 = a2CurlGoal && a2CurlGoal > 0
      ? Math.max(roundToIncrement(maximums.athlete_2.strictCurlKg, 0.5), a2CurlGoal)
      : roundToIncrement(maximums.athlete_2.strictCurlKg * 1.045, 0.5);
    addExercise(
      'bench_press_paused',
      '1×1 проходка',
      [{ reps: '1', athleteLoads: { athlete_1: benchA1, athlete_2: benchA2 } }],
      {
        note: 'Контрольна проходка або змагання з повною паузою. Впишіть фактично піднятий максимум; якщо ціль ще не досягнута — автоматично запуститься наступний цикл від нового TM.',
        barbellTotalWeight: true,
        isControlTest: true,
      },
    );
    addExercise(
      'strict_barbell_curl',
      '1×1 проходка',
      [{ reps: '1', athleteLoads: { athlete_1: curlA1, athlete_2: curlA2 } }],
      {
        note: 'Контрольна проходка або змагання біля стіни (УФНП). Впишіть фактично піднятий максимум.',
        barbellTotalWeight: true,
        isControlTest: true,
      },
    );
    return {
      id: `training_v${PREPARATION_PROGRAM_VERSION}_c${macrocycle}_${String(sequenceNumber).padStart(2, '0')}`,
      sequenceNumber,
      cycleNumber: macrocycle,
      weekNumber: shownWeek,
      workoutType,
      title: `Проходка / Змагальний день (Цикл ${macrocycle})`,
      subtitle: `ЦИКЛ ${macrocycle} • ТРЕНУВАННЯ ${String(sequenceNumber).padStart(2, '0')} • ТИЖДЕНЬ ${shownWeek}`,
      emphasis: 'Фіксуйте фактичні 1×1. Після завершення відкриється наступний цикл від вашого актуального TM.',
      approxMinutes: 45,
      muscleGroupsText: 'Жим лежачи • Суворий підйом на біцепс',
      activeMuscles: ['chest', 'biceps'],
      exercises,
      exercisePrescriptions,
      isOptional: false,
    };
  }

  if (workoutType === '1') {
    if (DELOAD_WEEKS.has(week)) {
      const ctrl = BENCH_CONTROL_PCT[week];
      const topA1 = roundToIncrement(maximums.athlete_1.benchPressKg * ctrl.top, 2.5);
      const topA2 = roundToIncrement(maximums.athlete_2.benchPressKg * ctrl.top, 2.5);
      const backA1 = roundToIncrement(maximums.athlete_1.benchPressKg * ctrl.backoff, 2.5);
      const backA2 = roundToIncrement(maximums.athlete_2.benchPressKg * ctrl.backoff, 2.5);
      addExercise(
        'bench_press_paused',
        `1×${ctrl.reps} контрольний + 2×${ctrl.reps} легкі`,
        [
          { reps: ctrl.reps, athleteLoads: { athlete_1: topA1, athlete_2: topA2 } },
          { reps: ctrl.reps, athleteLoads: { athlete_1: backA1, athlete_2: backA2 } },
          { reps: ctrl.reps, athleteLoads: { athlete_1: backA1, athlete_2: backA2 } },
        ],
        {
          note: `Контрольний підхід на ${ctrl.reps} чистих повторення з повною змагальною паузою (без додаткового повторення). Якщо розминка важка — зменште вагу.`,
          barbellTotalWeight: true,
          isControlTest: true,
        },
      );
    } else {
      const plan = BENCH_STRENGTH_PLAN[week];
      addExercise(
        'bench_press_paused',
        summarizeSegments(plan.athlete_1),
        buildDualBenchSets(plan, maximums),
        {
          note: 'Усі повторення з повною змагальною паузою на грудях. Використовуйте страхувальника або упори; відпочинок 3–4 хв.',
          barbellTotalWeight: true,
        },
      );
    }

    addInclineBarbellPress();

    const curlPlan = CURL_STRENGTH_PLAN[week];
    addExercise(
      'strict_barbell_curl',
      summarizeSegments(curlPlan),
      buildCurlSets(curlPlan, maximums),
      {
        note: DELOAD_WEEKS.has(week)
          ? 'Легка робота зі штангою без відмови; контрольний підхід на біцепс — у тренуванні 4.'
          : 'Важкий суворий біцепс зі штангою (УФНП): плечі та сідниці біля стіни, повне розгинання рук, без ривків.',
        barbellTotalWeight: true,
      },
    );

    // Чергування допоміжного біцепса по тижнях: молоти → Скотт → гантелі стоячи
    addBicepsAccessory(BICEPS_ACCESSORY_ROTATION[(week - 1) % BICEPS_ACCESSORY_ROTATION.length]);

    const chinupSets = reduced ? 2 : 3;
    addExercise('chinups_supinated', `${chinupSets}×6–8`, repeatSets(chinupSets, '6–8'), {
      note: 'Якщо повні повторення не виходять, замінити вертикальною тягою зворотним хватом — 3×8–12.',
    });
  } else if (workoutType === '2') {
    addLegExercise(
      reduced ? 2 : 3,
      '8–10',
      'Жим ногами або спліт-присідання. Чергується автоматично після кожної завершеної сесії ніг.',
    );
    const deadliftSets = reduced ? 1 : 2;
    addExercise('light_deadlift', `${deadliftSets}×5–6`, repeatSets(deadliftSets, '5–6'), {
      note: 'Гиря 24 кг або два диски по 20 кг (по одному в кожній руці). Технічна робота, залишати 2–3 повторення в запасі.',
    });
    const absSets = reduced ? 2 : 3;
    addExercise('situp_bench', `${absSets}×12–15`, repeatSets(absSets, '12–15'), {
      note: 'Контрольовано, без ривків.',
    });
    addCalfRaise();
  } else if (workoutType === '3') {
    const plan = BENCH_VOLUME_PLAN[week];
    addExercise(
      'bench_press_paused',
      summarizeSegments(plan.athlete_1),
      buildDualBenchSets(plan, maximums),
      {
        note: 'Об’ємний жим із повною паузою. Фокус на стабільну траєкторію та вибуховий зрив; за потреби знизьте вагу наступних підходів на 2,5–5%.',
        barbellTotalWeight: true,
      },
    );
    addInclineDumbbellPress();
    const tricepsSets = reduced ? 2 : 3;
    addExercise('french_press', `${tricepsSets}×8–12`, repeatSets(tricepsSets, '8–12'), {
      note: 'Робота на трицепс для потужного локауту в жимі. За дискомфорту в ліктях — розгинання руки з гантеллю 3×12–15.',
    });
    const lateralSets = reduced ? 2 : 3;
    addExercise('lateral_raises', `${lateralSets}×12–18`, repeatSets(lateralSets, '12–18'), {
      note: 'Помірна вага, без розгойдування — підтримка середньої дельти.',
    });
  } else if (workoutType === '4') {
    if (DELOAD_WEEKS.has(week)) {
      const ctrl = CURL_CONTROL_PCT[week];
      const w1 = roundToIncrement(maximums.athlete_1.strictCurlKg * ctrl.pct, 0.5);
      const w2 = roundToIncrement(maximums.athlete_2.strictCurlKg * ctrl.pct, 0.5);
      addExercise(
        'strict_barbell_curl',
        `1×${ctrl.reps} контрольний`,
        [{ reps: ctrl.reps, athleteLoads: { athlete_1: w1, athlete_2: w2 } }],
        {
          note: `Контрольний підхід на ${ctrl.reps} чистих повторення біля стіни (УФНП) першою вправою. Без 4-го повторення.`,
          barbellTotalWeight: true,
          isControlTest: true,
        },
      );
    } else {
      const curlVol = CURL_VOLUME_PLAN[week];
      addExercise(
        'strict_barbell_curl',
        summarizeSegments(curlVol),
        buildCurlSets(curlVol, maximums),
        {
          note: 'Другий суворий біцепс у циклі (об’єм і техніка). Плечі й сідниці біля стіни, пауза внизу, повний контроль.',
          barbellTotalWeight: true,
        },
      );
    }
    const pullupSets = reduced ? 2 : 3;
    addExercise('pullups', `${pullupSets}×5–8`, repeatSets(pullupSets, '5–8'), {
      note: 'Якщо повторень недостатньо — вертикальна тяга прямим хватом 3×8–12.',
    });
    const rowSets = reduced ? 2 : 3;
    addExercise('chest_supported_row', `${rowSets}×8–12`, repeatSets(rowSets, '8–12'), {
      note: 'Тяга гантелей із грудьми на похилій лавці — укріплює верх спини для жорсткого мосту в жимі.',
    });
    // Наступний варіант допоміжного біцепса (чергується з тренуванням 1: молоти / Скотт / гантелі)
    addBicepsAccessory(BICEPS_ACCESSORY_ROTATION[week % BICEPS_ACCESSORY_ROTATION.length]);
    const rearDeltSets = reduced ? 2 : 3;
    addExercise('rear_delt_fly', `${rearDeltSets}×12–18`, repeatSets(rearDeltSets, '12–18'), {
      note: 'Акцент на задню дельту для балансу та здоров’я плечових суглобів.',
    });
  } else {
    addLegExercise(
      reduced ? 2 : 3,
      '10–12',
      'Наступний варіант чергування ніг після тренування 2.',
    );
    const backExtensionSets = reduced ? 2 : 3;
    addExercise('hyperextension', `${backExtensionSets}×10–12`, repeatSets(backExtensionSets, '10–12'), {
      note: 'Без додаткової ваги, нейтральна спина, без перерозгинання.',
    });
    addCalfRaise();
    const absSets = reduced ? 2 : 3;
    addExercise('situp_bench', `${absSets}×12–15`, repeatSets(absSets, '12–15'), {
      note: 'Контрольовано, без ривків.',
    });
  }

  const names: Record<Exclude<PreparationWorkoutType, 'competition'>, string> = {
    '1': 'Силовий жим і важкий біцепс',
    '2': 'Ноги, легка станова, прес і литки',
    '3': 'Об’ємний жим, трицепс і дельта',
    '4': 'Об’ємний біцепс і спина',
    '5': 'Ноги, гіперекстензія та корпус',
  };
  const muscles: Record<Exclude<PreparationWorkoutType, 'competition'>, string> = {
    '1': 'Груди • Біцепс • Брахіаліс • Спина',
    '2': 'Ноги • Задній ланцюг • Прес • Литки',
    '3': 'Груди • Трицепс • Середня дельта',
    '4': 'Біцепс • Брахіаліс • Спина • Задня дельта',
    '5': 'Ноги • Задній ланцюг • Корпус • Литки',
  };
  const title = names[workoutType];

  return {
    id: macrocycle === 1
      ? `training_v${PREPARATION_PROGRAM_VERSION}_${String(sequenceNumber).padStart(2, '0')}`
      : `training_v${PREPARATION_PROGRAM_VERSION}_c${macrocycle}_${String(sequenceNumber).padStart(2, '0')}`,
    sequenceNumber,
    cycleNumber: macrocycle,
    weekNumber: shownWeek,
    workoutType,
    title: reduced ? `${title} — полегшено` : title,
    subtitle: `ЦИКЛ ${macrocycle} • ТРЕНУВАННЯ ${String(sequenceNumber).padStart(2, '0')} • ТИЖДЕНЬ ${shownWeek}`,
    emphasis: getPhaseLabel(week),
    approxMinutes: 45,
    muscleGroupsText: muscles[workoutType],
    activeMuscles: [...new Set(exercises.flatMap((exercise) => [exercise.primaryMuscle, ...exercise.secondaryMuscles]))],
    exercises,
    exercisePrescriptions,
    isOptional: false,
    cycleVariationNotice:
      'Програма триває безперервно доки не будуть виконані фактичні цілі по жиму та біцепсу. Після 2–3 тренувальних днів поспіль рекомендується день відпочинку.',
  };
}

function createProgram(): TrainingWorkout[] {
  const sessions: TrainingWorkout[] = [];
  let legExposureIndex = 0;
  for (let week = 1; week <= 19; week += 1) {
    for (const workoutType of WORKOUT_TYPES) {
      const legExerciseId = legExposureIndex % 2 === 0 ? 'leg_press' : 'split_squat';
      sessions.push(createWorkout(sessions.length + 1, week, workoutType, legExerciseId));
      if (workoutType === '2' || workoutType === '5') legExposureIndex += 1;
    }
  }
  sessions.push(createWorkout(sessions.length + 1, 20, 'competition', 'leg_press'));
  return sessions;
}

export const PREPARATION_PROGRAM = createProgram();

if (PREPARATION_PROGRAM.length !== TOTAL_PROGRAM_SESSIONS) {
  throw new Error(`Очікувалось ${TOTAL_PROGRAM_SESSIONS} тренувань, отримано ${PREPARATION_PROGRAM.length}.`);
}

export function getPreparationWorkout(
  sequenceNumber: number,
  legExerciseId?: LegExerciseId,
  maximums?: ProgramMaximumsByAthlete,
  macrocycle = 1,
  goalWeights?: ProgramGoalsByAthlete,
  extraWeeks = 0,
): TrainingWorkout {
  const safeExtra = Math.max(0, Math.trunc(extraWeeks));
  const totalPreCompWeeks = 19 + safeExtra;
  const totalSessions = totalPreCompWeeks * 5 + 1;
  const normalizedSeq = ((sequenceNumber - 1) % totalSessions + totalSessions) % totalSessions + 1;
  const isCompetition = normalizedSeq === totalSessions;
  const displayWeek = isCompetition ? totalPreCompWeeks + 1 : Math.floor((normalizedSeq - 1) / 5) + 1;
  const templateWeek = isCompetition ? 20 : resolveTemplateWeek(displayWeek, totalPreCompWeeks);
  const workoutType: PreparationWorkoutType = isCompetition
    ? 'competition'
    : WORKOUT_TYPES[(normalizedSeq - 1) % 5];

  const defaultLegId: LegExerciseId = (Math.floor((normalizedSeq - 1) / 5) + (workoutType === '5' ? 1 : 0)) % 2 === 0
    ? 'leg_press'
    : 'split_squat';
  const effectiveLegId: LegExerciseId =
    legExerciseId && (workoutType === '2' || workoutType === '5')
      ? legExerciseId
      : defaultLegId;

  if (!maximums && !goalWeights && macrocycle === 1 && safeExtra === 0) {
    const baseWorkout = PREPARATION_PROGRAM[normalizedSeq - 1];
    if (baseWorkout && (!legExerciseId || (workoutType !== '2' && workoutType !== '5'))) {
      return baseWorkout;
    }
  }

  return createWorkout(
    normalizedSeq,
    templateWeek,
    workoutType,
    effectiveLegId,
    maximums ?? DEFAULT_TRAINING_MAXIMUMS,
    Math.max(1, Math.trunc(macrocycle)),
    goalWeights,
    displayWeek,
  );
}
