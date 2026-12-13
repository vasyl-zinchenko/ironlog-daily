import { EXERCISE_LIBRARY } from './exercises';
import type { Exercise } from '../types/exercise';
import type {
  AthleteLoads,
  ExercisePrescription,
  PreparationWorkoutType,
  PrescribedSet,
  TrainingWorkout,
} from '../types/workout';

interface BenchSegment {
  sets: number;
  reps: string;
  loads: AthleteLoads;
}

interface CurlPlan {
  sets: number;
  reps: string;
  displaySets?: string;
  load?: number;
  note?: string;
  optionalFinalSet?: boolean;
}

const DELOAD_WEEKS = new Set([4, 8, 12, 16]);
const OPTIONAL_WORKOUT_WEEKS = [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15, 17, 18];
const LEG_EXERCISE_IDS = ['leg_press', 'split_squat'] as const;
export const PREPARATION_PROGRAM_VERSION = 5;

export type LegExerciseId = typeof LEG_EXERCISE_IDS[number];

const segment = (sets: number, reps: string, athlete1: number, athlete2: number): BenchSegment => ({
  sets,
  reps,
  loads: { athlete_1: athlete1, athlete_2: athlete2 },
});

const BENCH_A: BenchSegment[][] = [
  [segment(4, '6', 75, 55)],
  [segment(4, '6', 80, 55)],
  [segment(5, '5', 80, 60)],
  [segment(3, '5', 65, 45)],
  [segment(5, '5', 85, 60)],
  [segment(5, '4', 85, 65)],
  [segment(5, '4', 90, 65)],
  [segment(3, '4', 70, 50)],
  [segment(5, '4', 90, 65)],
  [segment(5, '3', 90, 70)],
  [segment(5, '3', 95, 70)],
  [segment(3, '3', 70, 50)],
  [segment(1, '1', 100, 70), segment(4, '3', 90, 65)],
  [segment(1, '1', 100, 75), segment(4, '2', 90, 70)],
  [segment(1, '1', 105, 75), segment(4, '2', 95, 70)],
  [segment(3, '3', 70, 50)],
  [segment(1, '1', 105, 75), segment(3, '2', 90, 70)],
  [segment(1, '1', 105, 80), segment(2, '2', 90, 70)],
  [segment(3, '2', 70, 50)],
  [],
];

const BENCH_B: BenchSegment[][] = [
  [segment(4, '8', 65, 45)],
  [segment(4, '8', 65, 50)],
  [segment(4, '8', 70, 50)],
  [segment(3, '6', 60, 45)],
  [segment(4, '6', 70, 55)],
  [segment(4, '6', 75, 55)],
  [segment(4, '5', 80, 55)],
  [segment(3, '5', 65, 45)],
  [segment(4, '5', 80, 55)],
  [segment(4, '5', 80, 60)],
  [segment(4, '4', 85, 60)],
  [segment(3, '4', 65, 45)],
  [segment(4, '4', 80, 60)],
  [segment(4, '4', 85, 60)],
  [segment(3, '3', 85, 65)],
  [segment(3, '4', 65, 45)],
  [segment(3, '3', 80, 60)],
  [segment(3, '3', 75, 55)],
  [segment(2, '3', 60, 45)],
  [],
];

const BENCH_C: Record<number, { sets: number; reps: string; athlete1: number; athlete2: number }> = {
  1: { sets: 6, reps: '3', athlete1: 65, athlete2: 45 },
  2: { sets: 6, reps: '3', athlete1: 65, athlete2: 45 },
  3: { sets: 6, reps: '3', athlete1: 70, athlete2: 50 },
  5: { sets: 6, reps: '3', athlete1: 70, athlete2: 50 },
  6: { sets: 6, reps: '3', athlete1: 70, athlete2: 50 },
  7: { sets: 6, reps: '3', athlete1: 70, athlete2: 50 },
  9: { sets: 6, reps: '3', athlete1: 70, athlete2: 50 },
  10: { sets: 6, reps: '3', athlete1: 70, athlete2: 50 },
  11: { sets: 6, reps: '3', athlete1: 70, athlete2: 50 },
  13: { sets: 5, reps: '3', athlete1: 70, athlete2: 50 },
  14: { sets: 5, reps: '3', athlete1: 70, athlete2: 50 },
  15: { sets: 5, reps: '3', athlete1: 70, athlete2: 50 },
  17: { sets: 4, reps: '2', athlete1: 60, athlete2: 45 },
  18: { sets: 4, reps: '2', athlete1: 60, athlete2: 45 },
};

const CURL_A: Record<number, CurlPlan> = {
  1: { sets: 3, reps: '6', load: 25, note: 'Якщо не виходить чисто — зменшити до 20 кг.' },
  2: { sets: 3, reps: '6', load: 25, note: 'Якщо не виходить чисто — зменшити до 20 кг.' },
  3: { sets: 3, reps: '6', load: 25, note: 'Якщо не виходить чисто — зменшити до 20 кг.' },
  4: { sets: 2, reps: '6', load: 20, note: 'Розвантаження.' },
  5: { sets: 4, reps: '5', load: 25, note: 'Сувора техніка, RIR близько 2.' },
  6: { sets: 4, reps: '5', load: 25, note: 'Сувора техніка, RIR близько 2.' },
  7: { sets: 4, reps: '5', load: 25, note: '30 кг лише після успішного контрольного виконання 25 кг.' },
  8: { sets: 2, reps: '5', load: 20, note: 'Розвантаження.' },
  9: { sets: 4, reps: '4', load: 25, note: 'Чисте виконання.' },
  10: { sets: 4, reps: '4', load: 25, note: 'Чисте виконання.' },
  11: { sets: 4, reps: '4', load: 25, note: '30 кг лише якщо 25 кг стабільно легкі.' },
  12: { sets: 2, reps: '5', load: 20, note: 'Розвантаження.' },
  13: { sets: 4, reps: '3', load: 25, note: '30 кг лише після чистого проходження попередньої прогресії.' },
  14: { sets: 4, reps: '3', load: 25, note: 'Не збільшувати вагу заради календаря.' },
  15: { sets: 4, reps: '3', load: 25, note: 'Якщо 30 кг повністю контрольовані, можна використовувати 30 кг.' },
  16: { sets: 2, reps: '5', load: 20, note: 'Розвантаження.' },
  17: { sets: 3, reps: '3', load: 25, note: 'Легка передзмагальна робота.' },
  18: { sets: 3, reps: '3', load: 25, note: 'Без відмови.' },
  19: { sets: 2, reps: '3', load: 20, note: 'Дуже легко.' },
};

const CURL_B: Record<number, CurlPlan> = {
  1: { sets: 2, reps: '8', load: 20 },
  2: { sets: 2, reps: '8', load: 20 },
  3: { sets: 2, reps: '8', load: 20 },
  4: { sets: 2, reps: '8', note: '15–20 кг.' },
  5: { sets: 3, reps: '8', load: 20 },
  6: { sets: 3, reps: '8', load: 20 },
  7: { sets: 3, reps: '8', load: 20, note: '25 кг лише якщо легко й чисто.' },
  8: { sets: 2, reps: '8', note: '15–20 кг.' },
  9: { sets: 3, reps: '6', load: 20, note: '25 кг лише якщо легко й чисто.' },
  10: { sets: 3, reps: '6', load: 20, note: '25 кг лише якщо легко й чисто.' },
  11: { sets: 3, reps: '6', load: 20, note: '25 кг лише якщо легко й чисто.' },
  12: { sets: 2, reps: '6', note: '15–20 кг.' },
  13: { sets: 3, reps: '6', load: 20, note: '25 кг лише якщо легко й чисто.' },
  14: { sets: 3, reps: '6', load: 20, note: '25 кг лише якщо легко й чисто.' },
  15: { sets: 3, reps: '6', load: 20, note: '25 кг лише якщо легко й чисто.' },
  16: { sets: 2, reps: '6', note: '15–20 кг.' },
  17: { sets: 2, reps: '6', load: 20, note: 'Легко.' },
  18: { sets: 2, reps: '6', load: 20, note: 'Легко.' },
  19: { sets: 2, reps: '6', displaySets: '1–2', note: '1–2 підходи, 15–20 кг дуже легко.', optionalFinalSet: true },
};

function repeatSets(
  count: number,
  reps: string,
  options: { load?: number; athleteLoads?: AthleteLoads; isOptional?: boolean; optionalFinalSet?: boolean } = {},
): PrescribedSet[] {
  return Array.from({ length: count }, (_, index) => ({
    reps,
    ...(options.load === undefined ? {} : { sharedLoadKg: options.load }),
    ...(options.athleteLoads === undefined ? {} : { athleteLoads: options.athleteLoads }),
    ...(options.isOptional ? { isOptional: true } : {}),
    ...(options.optionalFinalSet && index === count - 1 ? { isOptional: true } : {}),
  }));
}

function benchSetPlan(segments: BenchSegment[]): PrescribedSet[] {
  return segments.flatMap(({ sets, reps, loads }) => repeatSets(sets, reps, { athleteLoads: loads }));
}

function benchSummary(segments: BenchSegment[]): string {
  return segments.map(({ sets, reps }) => `${sets}×${reps}`).join(' + ');
}

function curlSetPlan(plan: CurlPlan): PrescribedSet[] {
  return repeatSets(plan.sets, plan.reps, {
    load: plan.load,
    optionalFinalSet: plan.optionalFinalSet,
  });
}

function createWorkout(
  sequenceNumber: number,
  week: number,
  workoutType: PreparationWorkoutType,
  legExerciseId: LegExerciseId,
): TrainingWorkout {
  const exercisePrescriptions: Record<string, ExercisePrescription> = {};
  const exercises: Exercise[] = [];

  function addExercise(
    exerciseId: string,
    repsSummary: string,
    sets: PrescribedSet[],
    options: { note?: string; isOptional?: boolean; barbellTotalWeight?: boolean } = {},
  ) {
    exercises.push({ ...EXERCISE_LIBRARY[exerciseId], sets: sets.length, reps: repsSummary });
    exercisePrescriptions[exerciseId] = { sets, ...options };
  }

  function addLatPulldown(
    count: number,
    reps: string,
    summary: string,
    note?: string,
    optionalFinalSet = false,
  ) {
    addExercise(
      'lat_pulldown',
      summary,
      repeatSets(count, reps, { optionalFinalSet }),
      { note: note ?? 'Вагу не задано. Залишати 2–3 повторення в запасі.' },
    );
  }

  function addDeadBug(count: number, reps: string, summary: string, optionalFinalSet = false) {
    addExercise('dead_bug', summary, repeatSets(count, reps, { optionalFinalSet }));
  }

  function addLegExercise(count: number, reps: string, summary: string, note?: string) {
    addExercise(legExerciseId, summary, repeatSets(count, reps, { optionalFinalSet: count > 2 }), {
      note: note ?? 'Контрольована амплітуда; припинити при болю або втраті техніки.',
    });
  }

  function addBench(segments: BenchSegment[], note: string) {
    addExercise('bench_press_paused', benchSummary(segments), benchSetPlan(segments), {
      note: `Усі робочі повторення з паузою на грудях. ${note} Вага штанги вказана загалом разом із грифом.`,
      barbellTotalWeight: true,
    });
  }

  function addStrictCurl(plan: CurlPlan) {
    addExercise('strict_barbell_curl', `${plan.displaySets ?? plan.sets}×${plan.reps}`, curlSetPlan(plan), {
      note: plan.note,
      barbellTotalWeight: true,
    });
  }

  function addRow(reps: string, summary: string, note?: string) {
    const count = summary.startsWith('2–3') ? 3 : Number(summary.match(/^\d+/)?.[0] ?? 2);
    addExercise(
      'chest_supported_row',
      summary,
      repeatSets(count, reps, { optionalFinalSet: count === 3 }),
      { note: note ?? 'Вагу не задано. Залишати 2–3 повторення в запасі.' },
    );
  }

  function addPreacher(sets: number, reps: string, summary: string, note: string, isOptional = false) {
    addExercise(
      'biceps_machine',
      summary,
      repeatSets(sets, reps, { isOptional, optionalFinalSet: summary.startsWith('2–3') }),
      { note: `${note} Вагу не задано; залишати 2–3 повторення в запасі.`, isOptional },
    );
  }

  if (week === 20) {
    return {
      id: `training_v${PREPARATION_PROGRAM_VERSION}_${String(sequenceNumber).padStart(2, '0')}`,
      sequenceNumber,
      cycleNumber: week,
      weekNumber: week,
      workoutType,
      title: 'Змагальний день',
      subtitle: `ТРЕНУВАННЯ ${String(sequenceNumber).padStart(2, '0')} ІЗ 67 • ТИЖДЕНЬ 20`,
      emphasis: 'Не виконувати звичайний тренувальний комплекс. Розминку та спроби визначити за регламентом і фактичними результатами.',
      approxMinutes: 40,
      muscleGroupsText: 'Жим лежачи • Суворий підйом на біцепс',
      activeMuscles: ['chest', 'biceps'],
      exercises: [],
      exercisePrescriptions: {},
      isOptional: false,
    };
  }

  if (workoutType === 'A') {
    const bench = BENCH_A[week - 1] ?? [];
    const curl = CURL_A[week];
    addBench(bench, 'Кожне повторення з повною змагальною паузою; використовувати страхувальника або налаштовані упори.');
    if (curl) {
      addStrictCurl(curl);
    }

    if (week < 19) {
      const reduced = DELOAD_WEEKS.has(week) || week >= 17;
      addExercise('chinups_supinated', reduced ? '2×5–8' : '3×5–8', repeatSets(reduced ? 2 : 3, '5–8'), {
        note: 'Якщо повні підтягування поки не виходять, використати вертикальну тягу зворотним хватом.',
      });
      addExercise('french_press', reduced ? '1×10–12' : '2×10–12', repeatSets(reduced ? 1 : 2, '10–12'), {
        note: 'Контрольовано, не до відмови; за дискомфорту в ліктях замінити на легке розгинання руки з гантеллю 2×12–15.',
      });
      addExercise('lateral_raises', reduced ? '1×12–20' : '2×12–20', repeatSets(reduced ? 1 : 2, '12–20'));
      addDeadBug(reduced ? 1 : 2, '8–10', `${reduced ? '1' : '2'}×8–10 на сторону`);
    }
  } else if (workoutType === 'B') {
    const bench = BENCH_B[week - 1] ?? [];
    const curl = CURL_B[week];
    addBench(bench, 'Об’ємний жим із тією самою чіткою паузою на грудях.');
    if (curl) {
      addStrictCurl(curl);
    }

    if (week < 19) {
      const reduced = DELOAD_WEEKS.has(week) || week >= 17;
      addExercise('pullups', reduced ? '2×4–8' : '3×4–8', repeatSets(reduced ? 2 : 3, '4–8'), {
        note: 'Якщо повторень недостатньо, використати вертикальну тягу прямим хватом 3×8–12.',
      });
      addRow('8–12', reduced ? '2×8–12' : '3×8–12');
      addLegExercise(
        reduced ? 1 : 3,
        '8–12',
        reduced ? '1×8–12' : '2–3×8–12',
      );
      addExercise('rear_delt_fly', reduced ? '1×12–20' : '2×12–20', repeatSets(reduced ? 1 : 2, '12–20'), {
        note: 'Виконувати з опорою грудьми або в комфортному тренажері.',
      });
      addExercise('side_plank', reduced ? '1×20–40 с на сторону' : '2×20–40 с на сторону', repeatSets(reduced ? 1 : 2, '20–40 с на сторону'));
    }
  } else {
    if (workoutType === 'C') {
      const bench = BENCH_C[week];
      if (!bench) {
        throw new RangeError(`Не передбачене технічне тренування для ${week}-го тижня.`);
      }
      addBench(
        [segment(bench.sets, bench.reps, bench.athlete1, bench.athlete2)],
        'Легкий технічний жим із повною паузою; у розвантажувальні та передзмагальні фази обсяг визначає фаза.',
      );
      const baseCurlLoad = CURL_A[week]?.load ?? 20;
      const technicalCurlLoad = Math.round(baseCurlLoad * 0.6 * 2) / 2;
      addExercise('strict_barbell_curl', '2×5–6', repeatSets(2, '5–6', { load: technicalCurlLoad }), {
        note: 'Легко; пропустити, якщо біцепс або лікті не відновилися.',
        barbellTotalWeight: true,
      });
      const reduced = week >= 17;
      addExercise(
        'incline_dumbbell_press',
        reduced ? '2×8–12' : '2–3×8–12',
        repeatSets(reduced ? 2 : 3, '8–12', { optionalFinalSet: !reduced }),
      );
      addRow('10–12', reduced ? '2×10–12' : '3×10–12');
      addExercise('rear_delt_fly', reduced ? '1×12–20' : '2×12–20', repeatSets(reduced ? 1 : 2, '12–20'));
      addExercise(
        'calf_machine',
        reduced ? '1–2×12–20' : '2–3×12–20',
        repeatSets(reduced ? 2 : 3, '12–20', { optionalFinalSet: true }),
      );
      addExercise('hyperextension', reduced ? '1×10–12' : '2×10–12', repeatSets(reduced ? 1 : 2, '10–12'), {
        note: 'Без додаткової ваги; зупинитися у прямій лінії тіла, не перерозгинати спину.',
      });
    } else {
      const reduced = week >= 17;
      addLegExercise(reduced ? 2 : 3, '10–12', reduced ? '2×10–12' : '2–3×10–12');
      addExercise('light_deadlift', reduced ? '1×5–8' : '2×5–8', repeatSets(reduced ? 1 : 2, '5–8'), {
        note: 'Гиря 24 кг або два диски по 20 кг лише за надійного хвату; без відмови та ривків.',
      });
      addRow('8–12', reduced ? '2×8–12' : '3×8–12');
      addLatPulldown(reduced ? 1 : 2, '10–12', reduced ? '1×10–12' : '2×10–12');
      addExercise('lateral_raises', reduced ? '1×12–20' : '2×12–20', repeatSets(reduced ? 1 : 2, '12–20'));
      addPreacher(reduced ? 1 : 2, '10–12', reduced ? '1×10–12' : '2×10–12', 'Легка робота, не до відмови.');
      addExercise(
        'calf_machine',
        reduced ? '1–2×12–20' : '2–3×12–20',
        repeatSets(reduced ? 2 : 3, '12–20', { optionalFinalSet: true }),
      );
      addDeadBug(reduced ? 1 : 2, '8–10', `${reduced ? '1' : '2'}×8–10 на сторону`);
    }
  }

  const title =
    workoutType === 'A'
      ? week === 19 ? 'Легкий жим' : week >= 17 ? 'Передзмагальне силове тренування' : DELOAD_WEEKS.has(week) ? 'Силове тренування — розвантаження' : 'Силовий верх: жим і біцепс'
      : workoutType === 'B'
        ? week === 19 ? 'Дуже легке тренування' : week >= 17 ? 'Об’ємне тренування — легше' : DELOAD_WEEKS.has(week) ? 'Об’ємне тренування — розвантаження' : 'Об’ємний верх і ноги'
        : workoutType === 'C'
          ? 'Технічний жим і додаткова робота на верх'
          : 'Ноги, спина, плечі та корпус';

  return {
    id: `training_v${PREPARATION_PROGRAM_VERSION}_${String(sequenceNumber).padStart(2, '0')}`,
    sequenceNumber,
    cycleNumber: week,
    weekNumber: week,
    workoutType,
    title,
    subtitle: `ТРЕНУВАННЯ ${String(sequenceNumber).padStart(2, '0')} ІЗ 67 • ТИЖДЕНЬ ${week}`,
    emphasis: workoutType === 'C'
      ? 'Легкий жим із паузою, спина, плечі, литки та задній ланцюг.'
      : workoutType === 'D'
        ? 'Повноцінне додаткове заняття для ніг, спини, плечей і корпуса.'
        : workoutType === 'A'
          ? 'Силовий жим із паузою та основний суворий підйом на біцепс.'
          : 'Об’ємний жим із паузою, біцепс, спина та чергування вправ на ноги.',
    approxMinutes: 40,
    muscleGroupsText: workoutType === 'C'
      ? 'Груди • Біцепс • Спина • Корпус'
      : workoutType === 'D'
        ? 'Ноги • Спина • Дельти • Литки • Корпус'
        : workoutType === 'A'
          ? 'Груди • Біцепс • Спина • Корпус'
          : 'Груди • Біцепс • Спина • Ноги',
    activeMuscles: [...new Set(exercises.flatMap((exercise) => [exercise.primaryMuscle, ...exercise.secondaryMuscles]))],
    exercises,
    exercisePrescriptions,
    isOptional: workoutType === 'C' || workoutType === 'D',
    cycleVariationNotice:
      'Перед тренуванням — 3–5 хвилин легкої розминки та поступові розминкові підходи до жиму. У більшості робочих підходів залишати близько 2 повторень у запасі; припинити рух за болю або нестабільної техніки.',
  };
}

function createProgram(): TrainingWorkout[] {
  const sessions: TrainingWorkout[] = [];
  let legExposureIndex = 0;
  for (let week = 1; week <= 19; week += 1) {
    const types: PreparationWorkoutType[] = ['A', 'B'];
    if (BENCH_C[week]) {
      types.push('C');
    }
    if (OPTIONAL_WORKOUT_WEEKS.includes(week)) {
      types.push('D');
    }
    for (const workoutType of types) {
      const needsLegExercise = week < 19 && (workoutType === 'B' || workoutType === 'D');
      const legExerciseId = legExposureIndex % 2 === 0 ? 'leg_press' : 'split_squat';
      sessions.push(createWorkout(sessions.length + 1, week, workoutType, legExerciseId));
      if (needsLegExercise) {
        legExposureIndex += 1;
      }
    }
  }
  sessions.push(createWorkout(sessions.length + 1, 20, 'A', 'leg_press'));
  return sessions;
}

export const PREPARATION_PROGRAM = createProgram();

if (PREPARATION_PROGRAM.length !== 67) {
  throw new Error(`Очікувалось 67 тренувань, отримано ${PREPARATION_PROGRAM.length}.`);
}

export function getPreparationWorkout(
  sequenceNumber: number,
  legExerciseId?: LegExerciseId,
): TrainingWorkout {
  const workout = PREPARATION_PROGRAM[sequenceNumber - 1];
  if (!workout) {
    throw new RangeError(`Невідомий номер тренування: ${sequenceNumber}.`);
  }
  if (!legExerciseId || (workout.workoutType !== 'B' && workout.workoutType !== 'D')) {
    return workout;
  }

  const existingLegExercise = workout.exercises.find((exercise) =>
    LEG_EXERCISE_IDS.some((id) => id === exercise.id),
  );
  if (!existingLegExercise || existingLegExercise.id === legExerciseId) {
    return workout;
  }
  const {
    [existingLegExercise.id]: previousLegPrescription,
    ...remainingPrescriptions
  } = workout.exercisePrescriptions;
  if (!previousLegPrescription) {
    return workout;
  }

  return {
    ...workout,
    exercises: workout.exercises.map((exercise) =>
      exercise.id === existingLegExercise.id
        ? { ...EXERCISE_LIBRARY[legExerciseId], sets: exercise.sets, reps: exercise.reps }
        : exercise,
    ),
    exercisePrescriptions: {
      ...remainingPrescriptions,
      [legExerciseId]: previousLegPrescription,
    },
  };
}
