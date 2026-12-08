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

function createWorkout(sequenceNumber: number, week: number, workoutType: PreparationWorkoutType): TrainingWorkout {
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
    const count = summary.startsWith('2–3') ? 3 : 2;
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
      id: `training_${String(sequenceNumber).padStart(2, '0')}`,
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
    addBench(bench, 'Контрольована пауза, стабільна техніка та страхувальні упори для важких повторень.');
    if (curl) {
      addStrictCurl(curl);
    }

    if (week <= 3 || (week >= 5 && week <= 6) || (week >= 9 && week <= 11)) {
      addLatPulldown(
        week === 5 || week === 6 || (week >= 9 && week <= 11) ? 3 : 2,
        '8–12',
        week === 5 || week === 6 || (week >= 9 && week <= 11) ? '2–3×8–12' : '2×8–12',
        'Вагу не задано; залишати 2–3 повторення в запасі.',
        week === 5 || week === 6 || (week >= 9 && week <= 11),
      );
      addDeadBug(2, '8', '2×8 на сторону');
    } else if (DELOAD_WEEKS.has(week)) {
      addLatPulldown(2, '8–10', '2×8–10 легко', 'Легко, без болю.');
      addDeadBug(2, '8', '1–2×8 на сторону', true);
    } else if (week === 7 || (week >= 13 && week <= 15)) {
      addLatPulldown(2, '8–12', '2×8–12');
      addDeadBug(2, '8', '2×8 на сторону');
    } else if (week === 17 || week === 18) {
      addLatPulldown(2, '8', '2×8 легко', 'Легко або помірно.');
      addDeadBug(2, '8', '1–2×8 на сторону', true);
    } else if (week === 19) {
      addLatPulldown(2, '10', '1–2×10', 'Лише якщо не створює втоми.', true);
    }
  } else if (workoutType === 'B') {
    const bench = BENCH_B[week - 1] ?? [];
    const curl = CURL_B[week];
    addBench(bench, 'Об’ємний жим із тією самою чіткою паузою на грудях.');
    if (curl) {
      addStrictCurl(curl);
    }

    if (week <= 3 || (week >= 5 && week <= 7)) {
      addPreacher(2, '10–12', '2×10–12', 'Звичайний обсяг.');
      addRow('10–12', '2×10–12');
    } else if (week >= 9 && week <= 11) {
      addPreacher(3, '8–10', '2–3×8–10', 'Третій підхід необов’язковий.');
      addRow('10–12', '2×10–12');
    } else if (week >= 13 && week <= 15) {
      addPreacher(2, '8–10', '2×8–10', 'Не виконувати до відмови.');
      addRow('10', '2×10');
    } else if (week === 17 || week === 18) {
      addPreacher(2, '8', '1–2×8 легко або пропустити', 'Легко або пропустити.', true);
      addRow('10', '2×10 легко', 'Легко, без накопичення втоми.');
    } else if (week !== 19) {
      addPreacher(2, '10', '1–2 легкі підходи або пропустити', 'Легко або пропустити.', true);
      addRow('10', '2×10 легко', 'Легко, без накопичення втоми.');
    }

    if ([1, 3, 5, 7, 10, 13, 15].includes(week)) {
      addExercise('split_squat', '2×8 на ногу', repeatSets(2, '8 на ногу'), {
        note: 'Без додаткової ваги; лише без болю та зі стабільним корпусом.',
      });
    } else if ([2, 6, 9, 11, 14].includes(week)) {
      addExercise('calf_machine', '2×12–20', repeatSets(2, '12–20'));
    } else if (week === 4) {
      addExercise('calf_machine', '1–2×12–15', repeatSets(2, '12–15', { isOptional: true }), {
        note: 'За бажанням, легко.',
        isOptional: true,
      });
    }
  } else {
    if (workoutType === 'C') {
      const bench = BENCH_C[week];
      if (!bench) {
        throw new RangeError(`Не передбачене необов’язкове технічне тренування для ${week}-го тижня.`);
      }
      addBench(
        [segment(bench.sets, bench.reps, bench.athlete1, bench.athlete2)],
        'Легкий технічний жим. Пропустити за втоми, болю або браку часу.',
      );
      addExercise('hammer_curls', week >= 17 ? '2×10 легко' : '2×10–12', repeatSets(2, week >= 17 ? '10' : '10–12'), {
        note: 'Легка або помірна вага, без болю та без відмови.',
      });
      if (week < 17) {
        const rowId = week === 1 || week === 2 || week === 3 || week === 5 || week === 6 || week === 7 || week === 9 || week === 10 || week === 11
          ? 'lat_pulldown'
          : 'chest_supported_row';
        addExercise(
          rowId,
          week >= 13 ? '2×10' : '2×10–12',
          repeatSets(2, week >= 13 ? '10' : '10–12'),
          { note: 'Оберіть один комфортний варіант; вагу не задано.' },
        );
        if (rowId === 'chest_supported_row') {
          const rowPrescription = exercisePrescriptions.chest_supported_row;
          if (rowPrescription) {
            rowPrescription.note = 'Оберіть комфортний варіант тяги з опорою грудьми; вагу не задано.';
          }
        }
      }
      addDeadBug(2, '8', week >= 17 ? '1–2×8 на сторону' : '2×8 на сторону', week >= 17);
    } else {
      addExercise('split_squat', '2–3×8–12', repeatSets(3, '8–12', { optionalFinalSet: true }), {
        note: 'Без болю у попереку. Василю не використовувати навантажені нахили або гіперекстензію.',
        isOptional: true,
      });
      addLatPulldown(3, '10–12', '2–3×10–12', 'Вертикальна або горизонтальна тяга; вага не задана.', true);
      addExercise('lateral_raises', '2×12–20', repeatSets(2, '12–20'), {
        note: 'Допоміжна вправа без фіксованої ваги.',
      });
      addExercise('rear_delt_fly', '2×12–20', repeatSets(2, '12–20'), {
        note: 'З опорою грудьми або комфортним тренажером.',
      });
      addExercise('calf_machine', '2–3×12–20', repeatSets(3, '12–20', { optionalFinalSet: true }), {
        note: 'Легко або помірно; вага індивідуальна.',
        isOptional: true,
      });
      addExercise('plank_core', '2×20–40 с', repeatSets(2, '20–40 с'), {
        note: 'Зупинити при втраті техніки.',
      });
    }
  }

  const title =
    workoutType === 'A'
      ? week === 19 ? 'Легкий жим' : week >= 17 ? 'Передзмагальне силове тренування' : DELOAD_WEEKS.has(week) ? 'Силове тренування — розвантаження' : 'Силове тренування'
      : workoutType === 'B'
        ? week === 19 ? 'Дуже легке тренування' : week >= 17 ? 'Об’ємне тренування — легше' : DELOAD_WEEKS.has(week) ? 'Об’ємне тренування — розвантаження' : 'Об’ємне тренування'
        : workoutType === 'C'
          ? 'Легке технічне тренування'
          : 'Допоміжне тренування';

  return {
    id: `training_${String(sequenceNumber).padStart(2, '0')}`,
    sequenceNumber,
    cycleNumber: week,
    weekNumber: week,
    workoutType,
    title,
    subtitle: `ТРЕНУВАННЯ ${String(sequenceNumber).padStart(2, '0')} ІЗ 67 • ТИЖДЕНЬ ${week}`,
    emphasis: workoutType === 'C'
      ? 'Легкий технічний жим і допоміжні вправи. Додатковий крок можна пропустити.'
      : workoutType === 'D'
        ? 'Допоміжна робота для ніг, спини, дельт і корпуса. Вагу підбирати індивідуально.'
        : workoutType === 'A'
          ? 'Силовий жим із паузою та основний суворий підйом на біцепс.'
          : 'Об’ємний жим із паузою, легший біцепс і допоміжна робота.',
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
  for (let week = 1; week <= 19; week += 1) {
    const types: PreparationWorkoutType[] = ['A', 'B'];
    if (BENCH_C[week]) {
      types.push('C');
    }
    if ([1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15, 17, 18].includes(week)) {
      types.push('D');
    }
    for (const workoutType of types) {
      sessions.push(createWorkout(sessions.length + 1, week, workoutType));
    }
  }
  sessions.push(createWorkout(sessions.length + 1, 20, 'A'));
  return sessions;
}

export const PREPARATION_PROGRAM = createProgram();

if (PREPARATION_PROGRAM.length !== 67) {
  throw new Error(`Очікувалось 67 тренувань, отримано ${PREPARATION_PROGRAM.length}.`);
}

export function getPreparationWorkout(sequenceNumber: number): TrainingWorkout {
  const workout = PREPARATION_PROGRAM[sequenceNumber - 1];
  if (!workout) {
    throw new RangeError(`Невідомий номер тренування: ${sequenceNumber}.`);
  }
  return workout;
}
