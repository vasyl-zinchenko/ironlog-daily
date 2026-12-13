import { EXERCISE_LIBRARY } from './exercises';
import type { Exercise } from '../types/exercise';
import type {
  AthleteLoads,
  ExercisePrescription,
  PreparationSessionType,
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
  load: number;
  note?: string;
}

const DELOAD_WEEKS = new Set([4, 8, 12, 16]);
const LEG_EXERCISE_IDS = ['leg_press', 'split_squat'] as const;
const WORKOUT_TYPES: PreparationWorkoutType[] = ['1', '2', '3', '4', '5'];

export const TOTAL_PROGRAM_SESSIONS = 96;
export const PREPARATION_PROGRAM_VERSION = 9;

export type LegExerciseId = typeof LEG_EXERCISE_IDS[number];

const segment = (sets: number, reps: string, athlete1: number, athlete2: number): BenchSegment => ({
  sets,
  reps,
  loads: { athlete_1: athlete1, athlete_2: athlete2 },
});

const BENCH_STRENGTH: BenchSegment[][] = [
  [segment(4, '6', 80, 55)],
  [segment(4, '6', 80, 55)],
  [segment(4, '5', 80, 60)],
  [],
  [segment(4, '5', 85, 60)],
  [segment(4, '4', 85, 65)],
  [segment(4, '4', 90, 65)],
  [],
  [segment(1, '1', 95, 70), segment(3, '4', 85, 65)],
  [segment(1, '1', 100, 70), segment(3, '4', 90, 70)],
  [segment(1, '1', 100, 70), segment(3, '3', 90, 70)],
  [],
  [segment(1, '1', 100, 70), segment(3, '3', 90, 65)],
  [segment(1, '1', 100, 75), segment(3, '2', 90, 70)],
  [segment(1, '1', 105, 75), segment(3, '2', 95, 70)],
  [],
  [segment(2, '4', 90, 70)],
  [segment(2, '3', 90, 70)],
  [segment(1, '3', 70, 50)],
];

const BENCH_VOLUME: BenchSegment[][] = [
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
  [segment(2, '4', 80, 60)],
  [segment(2, '3', 75, 55)],
  [segment(1, '3', 60, 45)],
];

const CURL_STRENGTH: Record<number, CurlPlan> = Object.fromEntries(
  Array.from({ length: 19 }, (_, index) => {
    const week = index + 1;
    const isDeload = DELOAD_WEEKS.has(week);
    const isTaper = week >= 17;
    return [week, {
      sets: isDeload || week === 19 ? 1 : isTaper ? 2 : 3,
      reps: isDeload ? '4-6' : isTaper ? '4-6' : '4-6',
      load: isDeload || week === 19 ? 20 : 25,
      ...(isDeload ? { note: 'Легко, без відмови; контрольний підхід на біцепс — у тренуванні 4.' } : {}),
    }];
  }),
);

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

function benchSetPlan(segments: BenchSegment[], athlete2Reps?: string): PrescribedSet[] {
  const workingSegment = segments.find((item) => item.reps !== '1') ?? segments[0];
  const athlete2WorkingLoad = workingSegment?.loads.athlete_2;

  return segments.flatMap(({ sets, reps, loads }) => {
    const isVasylSingle = reps === '1' && Boolean(athlete2Reps);
    const effectiveLoads: AthleteLoads = isVasylSingle && athlete2WorkingLoad !== undefined
      ? { athlete_1: loads.athlete_1, athlete_2: athlete2WorkingLoad }
      : loads;
    return repeatSets(sets, reps, { athleteLoads: effectiveLoads }).map((set) => ({
      ...set,
      ...(athlete2Reps ? { athleteReps: { athlete_2: athlete2Reps } } : {}),
    }));
  });
}

function benchSummary(segments: BenchSegment[]): string {
  return segments.map(({ sets, reps }) => `${sets}×${reps}`).join(' + ');
}

function curlSetPlan(plan: CurlPlan): PrescribedSet[] {
  return repeatSets(plan.sets, plan.reps, { load: plan.load });
}

export function getPreparationSessionType(workoutType: PreparationWorkoutType): PreparationSessionType {
  if (workoutType === '1') return 'strength';
  if (workoutType === '3') return 'volume';
  if (workoutType === 'competition') return 'competition';
  return 'technique';
}

function createWorkout(
  sequenceNumber: number,
  week: number,
  workoutType: PreparationWorkoutType,
  legExerciseId: LegExerciseId,
): TrainingWorkout {
  const exercisePrescriptions: Record<string, ExercisePrescription> = {};
  const exercises: Exercise[] = [];
  const reduced = DELOAD_WEEKS.has(week) || week >= 17;

  function addExercise(
    exerciseId: string,
    summary: string,
    sets: PrescribedSet[],
    options: {
      note?: string;
      barbellTotalWeight?: boolean;
      loadUnit?: 'barbell_total' | 'per_dumbbell';
      isControlTest?: boolean;
    } = {},
  ) {
    exercises.push({ ...EXERCISE_LIBRARY[exerciseId], sets: sets.length, reps: summary });
    exercisePrescriptions[exerciseId] = { sets, ...options };
  }

  function addBench(segments: BenchSegment[], note: string, athlete2Reps?: string) {
    addExercise('bench_press_paused', benchSummary(segments), benchSetPlan(segments, athlete2Reps), {
      note: `Усі повторення виконувати з повною змагальною паузою. ${note}`,
      barbellTotalWeight: true,
    });
  }

  function addStrictCurl(plan: CurlPlan, isControlTest = false) {
    addExercise('strict_barbell_curl', `${plan.sets}×${plan.reps}`, curlSetPlan(plan), {
      note: plan.note ?? 'Стіна, повне розгинання рук на старті, без допомоги ніг, стегон чи попереку.',
      barbellTotalWeight: true,
      ...(isControlTest ? { isControlTest: true } : {}),
    });
  }

  function addInclineBarbellPress() {
    const sets = reduced ? 1 : 2;
    addExercise(
      'incline_barbell_press_20_30',
      `${sets}×8`,
      repeatSets(sets, '8', { athleteLoads: { athlete_1: 60, athlete_2: 45 } }),
      {
        loadUnit: 'barbell_total',
        barbellTotalWeight: true,
        note: 'Лава 20–30°. Планова вага автоматично розрахована від індивідуального TM жиму; залишати 2–3 повторення в запасі.',
      },
    );
  }

  function addInclineDumbbellPress() {
    const sets = reduced ? 1 : 2;
    addExercise(
      'incline_dumbbell_press_20_30',
      `${sets}×10`,
      repeatSets(sets, '10', { athleteLoads: { athlete_1: 20, athlete_2: 15 } }),
      {
        loadUnit: 'per_dumbbell',
        note: 'Лава 20–30°. Планова вага вказана на одну гантель і автоматично розрахована від індивідуального TM жиму.',
      },
    );
  }

  function addLegExercise(sets: number, reps: string, note: string) {
    addExercise(legExerciseId, `${sets}×${reps}`, repeatSets(sets, reps), { note });
  }

  function addCalfRaise() {
    const sets = reduced ? 1 : 2;
    addExercise('calf_machine', `${sets}×12–20`, repeatSets(sets, '12–20'));
  }

  if (workoutType === 'competition') {
    return {
      id: `training_v${PREPARATION_PROGRAM_VERSION}_${String(sequenceNumber).padStart(2, '0')}`,
      sequenceNumber,
      cycleNumber: week,
      weekNumber: week,
      workoutType,
      title: 'Змагальний день',
      subtitle: `ТРЕНУВАННЯ ${String(sequenceNumber).padStart(2, '0')} ІЗ ${TOTAL_PROGRAM_SESSIONS} • ТИЖДЕНЬ 20`,
      emphasis: 'Змагання або контрольний старт після підведення. Не виконувати звичайний тренувальний комплекс.',
      approxMinutes: 40,
      muscleGroupsText: 'Жим лежачи • Суворий підйом на біцепс',
      activeMuscles: ['chest', 'biceps'],
      exercises: [],
      exercisePrescriptions: {},
      isOptional: false,
    };
  }

  if (workoutType === '1') {
    if (DELOAD_WEEKS.has(week)) {
      const loads = week === 4
        ? { athlete_1: 65, athlete_2: 45 }
        : week === 8
          ? { athlete_1: 70, athlete_2: 50 }
          : week === 12
            ? { athlete_1: 75, athlete_2: 55 }
            : { athlete_1: 80, athlete_2: 60 };
      const controlSets = [
        { reps: '3', athleteLoads: loads },
        { reps: '3', athleteLoads: { athlete_1: loads.athlete_1 - 5, athlete_2: loads.athlete_2 - 5 } },
        { reps: '3', athleteLoads: { athlete_1: loads.athlete_1 - 5, athlete_2: loads.athlete_2 - 5 } },
      ];
      addExercise('bench_press_paused', '1×3 контрольний + 1–2×3 легкі', controlSets, {
        note: 'Контрольна трійка з повною змагальною паузою; не намагайтеся виконати четверте повторення. Другий і третій підходи легші.',
        barbellTotalWeight: true,
        isControlTest: true,
      });
    } else {
      const bench = BENCH_STRENGTH[week - 1] ?? [];
      addBench(
        bench,
        'Використовувати страхувальника або налаштовані упори.',
        week >= 19 ? '3' : week >= 17 ? '4-6' : '6-8',
      );
    }

    addInclineBarbellPress();
    addStrictCurl(CURL_STRENGTH[week] ?? { sets: 1, reps: '4-6', load: 20 });
    const chinupSets = reduced ? 2 : 3;
    addExercise('chinups_supinated', `${chinupSets}×5–8`, repeatSets(chinupSets, '5–8'), {
      note: 'Якщо повні повторення не виходять, замінити вертикальною тягою зворотним хватом — 2–3×8–12.',
    });
  } else if (workoutType === '2') {
    addLegExercise(
      reduced ? 1 : 2,
      '8–12',
      'Жим ногами або спліт-присідання. Чергувати лише після фактично завершеної вправи на ноги.',
    );
    const deadliftSets = reduced ? 1 : 2;
    addExercise('light_deadlift', `${deadliftSets}×5–8`, repeatSets(deadliftSets, '5–8'), {
      note: 'Гиря 24 кг або два диски по 20 кг (по одному в кожній руці), лише за надійного хвату. Без відмови; залишати 2–3 повторення в запасі.',
    });
    const plankSets = reduced ? 1 : 2;
    addExercise('side_plank', `${plankSets}×20–40 с на сторону`, repeatSets(plankSets, '20–40 с на сторону'));
    addCalfRaise();
  } else if (workoutType === '3') {
    const volume = BENCH_VOLUME[week - 1] ?? [];
    const reducedVolume = reduced
      ? volume.map((item) => ({ ...item, sets: Math.min(item.sets, 2) }))
      : volume;
    addBench(
      reducedVolume,
      'Об’ємний жим із повною паузою; за потреби знизити вагу наступних підходів на 2,5–5%.',
      week >= 17 ? '6' : '8-10',
    );
    addInclineDumbbellPress();
    const tricepsSets = reduced ? 1 : 2;
    addExercise('french_press', `${tricepsSets}×10–12`, repeatSets(tricepsSets, '10–12'), {
      note: 'Контрольовано, без відмови. За дискомфорту в ліктях замінити легким розгинанням руки з гантеллю — 2×12–15.',
    });
    const lateralSets = reduced ? 1 : 2;
    addExercise('lateral_raises', `${lateralSets}×12–20`, repeatSets(lateralSets, '12–20'), {
      note: 'Помірна вага, без розгойдування.',
    });
  } else if (workoutType === '4') {
    if (DELOAD_WEEKS.has(week)) {
      addStrictCurl({
        sets: 1,
        reps: '3',
        load: 25,
        note: 'Контрольна трійка замість лавки Скотта: стіна, повне розгинання рук, без допомоги ніг, стегон чи попереку. Не намагайтеся виконати четверте повторення.',
      }, true);
    }
    const pullupSets = reduced ? 2 : 3;
    addExercise('pullups', `${pullupSets}×4–8`, repeatSets(pullupSets, '4–8'), {
      note: 'Якщо повторень недостатньо, використовувати вертикальну тягу прямим хватом — 3×8–12.',
    });
    const rowSets = reduced ? 2 : 3;
    addExercise('chest_supported_row', `${rowSets}×8–12`, repeatSets(rowSets, '8–12'), {
      note: 'Тяга гантелей із грудьми на похилій лавці; не розгойдувати тулуб.',
    });
    if (!DELOAD_WEEKS.has(week)) {
      const curlSets = reduced ? 1 : 2;
      addExercise('preacher_curl', `${curlSets}×10–12`, repeatSets(curlSets, '10–12'), {
        note: 'Помірна ізоляційна робота на біцепс, не до відмови; не замінює суворий підйом штанги.',
      });
    }
    const rearDeltSets = reduced ? 1 : 2;
    addExercise('rear_delt_fly', `${rearDeltSets}×12–20`, repeatSets(rearDeltSets, '12–20'));
  } else {
    addLegExercise(
      reduced ? 1 : 2,
      '10–12',
      'Жим ногами або спліт-присідання — наступний фактично виконаний варіант чергування.',
    );
    const backExtensionSets = reduced ? 1 : 2;
    addExercise('hyperextension', `${backExtensionSets}×10–12`, repeatSets(backExtensionSets, '10–12'), {
      note: 'Без додаткової ваги, контрольовано, без ривків і перерозгинання; залишати щонайменше 48 годин після легкої станової тяги.',
    });
    addCalfRaise();
    const absSets = reduced ? 1 : 2;
    addExercise('situp_bench', `${absSets}×12–15`, repeatSets(absSets, '12–15'), {
      note: 'Контрольовано, без ривків.',
    });
  }

  const names: Record<Exclude<PreparationWorkoutType, 'competition'>, string> = {
    '1': 'Силовий жим і суворий біцепс',
    '2': 'Ноги, легка станова та корпус',
    '3': 'Об’ємний жим і трицепс',
    '4': 'Спина та біцепс на лавці Скотта',
    '5': 'Ноги, гіперекстензія та корпус',
  };
  const muscles: Record<Exclude<PreparationWorkoutType, 'competition'>, string> = {
    '1': 'Груди • Біцепс • Спина',
    '2': 'Ноги • Задній ланцюг • Корпус • Литки',
    '3': 'Груди • Трицепс • Дельти',
    '4': 'Спина • Біцепс • Задні дельти',
    '5': 'Ноги • Задній ланцюг • Корпус • Литки',
  };
  const title = names[workoutType];

  return {
    id: `training_v${PREPARATION_PROGRAM_VERSION}_${String(sequenceNumber).padStart(2, '0')}`,
    sequenceNumber,
    cycleNumber: week,
    weekNumber: week,
    workoutType,
    title: reduced ? `${title} — полегшено` : title,
    subtitle: `ТРЕНУВАННЯ ${String(sequenceNumber).padStart(2, '0')} ІЗ ${TOTAL_PROGRAM_SESSIONS} • ТИЖДЕНЬ ${week}`,
    emphasis: week >= 17
      ? 'Передзмагальний період: зменшений обсяг, без відмови та без надолужування пропусків.'
      : DELOAD_WEEKS.has(week)
        ? 'Розвантажувальний тиждень: контрольні підходи виконувати лише за стабільної техніки та належного самопочуття.'
        : title,
    approxMinutes: 45,
    muscleGroupsText: muscles[workoutType],
    activeMuscles: [...new Set(exercises.flatMap((exercise) => [exercise.primaryMuscle, ...exercise.secondaryMuscles]))],
    exercises,
    exercisePrescriptions,
    isOptional: false,
    cycleVariationNotice:
      'Послідовність тренувань 1→2→3→4→5 не прив’язана до днів тижня. Після 2–3 послідовних тренувальних днів рекомендується день відпочинку; він не змінює чергу. За болю, незвичної втоми або погіршення розминки відпочити.',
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
): TrainingWorkout {
  const workout = PREPARATION_PROGRAM[sequenceNumber - 1];
  if (!workout) {
    throw new RangeError(`Невідомий номер тренування: ${sequenceNumber}.`);
  }
  if (!legExerciseId || (workout.workoutType !== '2' && workout.workoutType !== '5')) {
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
