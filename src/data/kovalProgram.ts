import { EXERCISE_LIBRARY } from './exercises';
import { resolveTemplateWeek } from './dynamicCycle';
import {
  calculateDumbbellCurlWeight,
  calculateHammerCurlDumbbellWeight,
  calculateInclineBarbellWeight,
  calculateInclineDumbbellWeight,
  calculatePreacherCurlWeight,
  roundToIncrement,
} from './preparationProgram';
import type { AthleteTrainingMaximums, LegExerciseId } from './preparationProgram';
import type { Exercise } from '../types/exercise';
import type {
  ExercisePrescription,
  PreparationSessionType,
  PreparationWorkoutType,
  PrescribedSet,
  TrainingWorkout,
} from '../types/workout';

interface PercentSegment {
  sets: number;
  reps: string;
  pct: number;
}

const DELOAD_WEEKS = new Set([4, 8, 12, 16]);
const KOVAL_WORKOUT_TYPES: PreparationWorkoutType[] = ['1', '2', '3', '4'];

export const KOVAL_SESSIONS_PER_CYCLE = 77; // 19 тижнів × 4 тренування + 1 проходка
export const KOVAL_PROGRAM_VERSION = 1;

export const KOVAL_DEFAULT_TM: AthleteTrainingMaximums = {
  benchPressKg: 85, // 80 кг × 4 без паузи -> ~85 кг паузний TM
  strictCurlKg: 42.5, // ~45 кг орієнтир -> 42,5 кг консервативний TM
};

export const KOVAL_BENCH_GOAL_KG = 115;
export const KOVAL_CURL_GOAL_KG: number | null = null;

const seg = (sets: number, reps: string, pct: number): PercentSegment => ({ sets, reps, pct });

const KOVAL_BENCH_STRENGTH: Record<number, PercentSegment[]> = {
  1: [seg(4, '5', 0.78)],
  2: [seg(4, '5', 0.80)],
  3: [seg(4, '5', 0.82)],
  5: [seg(4, '4', 0.84)],
  6: [seg(4, '4', 0.85)],
  7: [seg(4, '4', 0.86)],
  9: [seg(1, '1', 0.90), seg(3, '3', 0.83)],
  10: [seg(1, '1', 0.92), seg(3, '3', 0.85)],
  11: [seg(1, '1', 0.94), seg(3, '3', 0.87)],
  13: [seg(1, '1', 0.95), seg(3, '2', 0.88)],
  14: [seg(1, '1', 0.97), seg(3, '2', 0.90)],
  15: [seg(1, '1', 0.99), seg(3, '2', 0.91)],
  17: [seg(1, '1', 0.95), seg(2, '3', 0.85)],
  18: [seg(1, '1', 0.90), seg(2, '2', 0.80)],
  19: [seg(2, '2', 0.75)],
};

const KOVAL_BENCH_CONTROL: Record<number, { top: number; backoff: number; reps: string }> = {
  4: { top: 0.84, backoff: 0.74, reps: '3' },
  8: { top: 0.86, backoff: 0.76, reps: '3' },
  12: { top: 0.88, backoff: 0.78, reps: '3' },
  16: { top: 0.90, backoff: 0.80, reps: '2' },
};

const KOVAL_BENCH_VOLUME: Record<number, PercentSegment[]> = {
  1: [seg(4, '8', 0.70)],
  2: [seg(4, '8', 0.71)],
  3: [seg(4, '8', 0.73)],
  4: [seg(2, '6', 0.66)],
  5: [seg(4, '6', 0.75)],
  6: [seg(4, '6', 0.76)],
  7: [seg(4, '6', 0.78)],
  8: [seg(2, '5', 0.68)],
  9: [seg(4, '5', 0.78)],
  10: [seg(4, '5', 0.80)],
  11: [seg(3, '5', 0.81)],
  12: [seg(2, '4', 0.70)],
  13: [seg(3, '4', 0.80)],
  14: [seg(3, '4', 0.82)],
  15: [seg(3, '3', 0.82)],
  16: [seg(2, '3', 0.72)],
  17: [seg(2, '3', 0.76)],
  18: [seg(2, '3', 0.72)],
  19: [seg(2, '2', 0.66)],
};

const KOVAL_CURL_PLAN: Record<number, PercentSegment[]> = {
  1: [seg(3, '5', 0.78)],
  2: [seg(3, '5', 0.80)],
  3: [seg(3, '5', 0.82)],
  4: [seg(2, '4', 0.70)],
  5: [seg(3, '4', 0.84)],
  6: [seg(3, '4', 0.86)],
  7: [seg(3, '4', 0.88)],
  8: [seg(2, '3', 0.72)],
  9: [seg(1, '1', 0.92), seg(2, '3', 0.86)],
  10: [seg(1, '1', 0.94), seg(2, '3', 0.88)],
  11: [seg(1, '1', 0.96), seg(2, '3', 0.90)],
  12: [seg(2, '3', 0.74)],
  13: [seg(1, '1', 0.96), seg(2, '2', 0.90)],
  14: [seg(1, '1', 0.98), seg(2, '2', 0.92)],
  15: [seg(1, '1', 1.00), seg(2, '2', 0.93)],
  16: [seg(2, '2', 0.74)],
  17: [seg(2, '2', 0.86)],
  18: [seg(2, '2', 0.80)],
  19: [seg(2, '2', 0.72)],
};

function expandSingleAthlete(segments: PercentSegment[], tm: number, step: number): PrescribedSet[] {
  return segments.flatMap(({ sets, reps, pct }) =>
    Array.from({ length: sets }, () => {
      const weight = Math.max(step * 4, roundToIncrement(tm * pct, step));
      return {
        reps,
        athleteLoads: { athlete_1: weight, athlete_2: weight },
      };
    }),
  );
}

function summarize(segments: PercentSegment[]): string {
  return segments.map(({ sets, reps }) => `${sets}×${reps}`).join(' + ');
}

function repeatSets(count: number, reps: string, load?: number): PrescribedSet[] {
  return Array.from({ length: count }, () => ({
    reps,
    ...(load !== undefined ? { athleteLoads: { athlete_1: load, athlete_2: load } } : {}),
  }));
}

export function getKovalSessionType(workoutType: PreparationWorkoutType): PreparationSessionType {
  if (workoutType === '1') return 'strength';
  if (workoutType === '3') return 'volume';
  if (workoutType === 'competition') return 'competition';
  return 'technique';
}

function getPhaseLabel(week: number): string {
  if (week <= 3) return 'Адаптація, техніка паузи та бережна розминка плечей';
  if (DELOAD_WEEKS.has(week)) return 'Розвантаження суглобів та контрольний підхід';
  if (week <= 7) return 'Накопичення сили та робочого об’єму';
  if (week <= 11) return 'Силова фаза — вихід на 90–100+ кг';
  if (week <= 15) return 'Пікова фаза — підготовка до 115 кг (AWPC)';
  if (week <= 18) return 'Підведення (зниження втоми перед проходкою)';
  if (week === 19) return 'Легкий тонус і свіжість перед проходкою';
  return 'Проходка на ціль 115 кг (AWPC)';
}

export interface SharedFourDayOptions {
  benchGoalKg?: number;
  curlGoalKg?: number | null;
  legPressWeightKg?: number | null;
  idPrefix?: string;
  competitionTitle?: string;
  cycleNotice?: string;
  dipsNote?: string;
}

export function getKovalWorkout(
  sequenceNumber: number,
  _legExerciseId: LegExerciseId = 'leg_press',
  tm: AthleteTrainingMaximums = KOVAL_DEFAULT_TM,
  macrocycle = 1,
  extraWeeks = 0,
  options?: SharedFourDayOptions,
): TrainingWorkout {
  const benchGoal = options?.benchGoalKg ?? KOVAL_BENCH_GOAL_KG;
  const curlGoal = options?.curlGoalKg ?? null;
  const legPressWeight = options?.legPressWeightKg ?? null;
  const idPrefix = options?.idPrefix ?? `koval_v${KOVAL_PROGRAM_VERSION}`;
  const safeExtra = Math.max(0, Math.trunc(extraWeeks));
  const totalPreCompWeeks = 19 + safeExtra;
  const totalSessions = totalPreCompWeeks * 4 + 1;
  const normalizedSeq =
    (((sequenceNumber - 1) % totalSessions) + totalSessions) % totalSessions + 1;
  const isCompetition = normalizedSeq === totalSessions;
  const displayWeek = isCompetition ? totalPreCompWeeks + 1 : Math.floor((normalizedSeq - 1) / 4) + 1;
  const week = isCompetition ? 20 : resolveTemplateWeek(displayWeek, totalPreCompWeeks);
  const workoutType: PreparationWorkoutType = isCompetition
    ? 'competition'
    : KOVAL_WORKOUT_TYPES[(normalizedSeq - 1) % 4];

  const reduced = DELOAD_WEEKS.has(week) || week >= 17;
  const exercises: Exercise[] = [];
  const exercisePrescriptions: Record<string, ExercisePrescription> = {};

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

  if (workoutType === 'competition') {
    const benchAttempt = Math.max(roundToIncrement(tm.benchPressKg, 2.5), benchGoal);
    const curlAttempt = curlGoal && curlGoal > 0
      ? Math.max(roundToIncrement(tm.strictCurlKg, 0.5), curlGoal)
      : roundToIncrement(tm.strictCurlKg * 1.03, 0.5);
    addExercise(
      'bench_press_paused',
      '1×1 проходка',
      [{ reps: '1', athleteLoads: { athlete_1: benchAttempt, athlete_2: benchAttempt } }],
      {
        note: `Контрольна проходка до цілі ${benchGoal} кг (AWPC). Обов’язково зі страхувальником і поступовою розминкою.`,
        barbellTotalWeight: true,
        isControlTest: true,
      },
    );
    addExercise(
      'strict_barbell_curl',
      '1×1 проходка',
      [{ reps: '1', athleteLoads: { athlete_1: curlAttempt, athlete_2: curlAttempt } }],
      {
        note: curlGoal
          ? `Суворий підйом штанги біля стіни до цілі ${curlGoal} кг (AWPC). Якщо ціль ще не досягнута — відкриється наступний цикл від актуального TM.`
          : 'Суворий підйом штанги біля стіни. Якщо ціль ще не досягнута — автоматично відкриється наступний цикл від нового TM.',
        barbellTotalWeight: true,
        isControlTest: true,
      },
    );
    return {
      id: `${idPrefix}_c${macrocycle}_${String(normalizedSeq).padStart(2, '0')}`,
      sequenceNumber: normalizedSeq,
      cycleNumber: macrocycle,
      weekNumber: displayWeek,
      workoutType,
      title: options?.competitionTitle ?? `Проходка: ціль ${benchGoal} кг AWPC (Цикл ${macrocycle})`,
      subtitle: `ЦИКЛ ${macrocycle} • ТРЕНУВАННЯ ${String(normalizedSeq).padStart(2, '0')}`,
      emphasis: 'Фіксуйте фактичний 1×1. Після завершення відкриється наступний цикл від актуального TM.',
      approxMinutes: 45,
      muscleGroupsText: 'Жим лежачи • Суворий біцепс',
      activeMuscles: ['chest', 'biceps'],
      exercises,
      exercisePrescriptions,
      isOptional: false,
    };
  }

  if (workoutType === '1') {
    if (DELOAD_WEEKS.has(week)) {
      const ctrl = KOVAL_BENCH_CONTROL[week];
      const topW = roundToIncrement(tm.benchPressKg * ctrl.top, 2.5);
      const backW = roundToIncrement(tm.benchPressKg * ctrl.backoff, 2.5);
      addExercise(
        'bench_press_paused',
        `1×${ctrl.reps} контрольний + 2×${ctrl.reps} легкі`,
        [
          { reps: ctrl.reps, athleteLoads: { athlete_1: topW, athlete_2: topW } },
          { reps: ctrl.reps, athleteLoads: { athlete_1: backW, athlete_2: backW } },
          { reps: ctrl.reps, athleteLoads: { athlete_1: backW, athlete_2: backW } },
        ],
        {
          note: `Контрольний підхід на ${ctrl.reps} чистих повторення з паузою. Без відмови, зі страхувальником.`,
          barbellTotalWeight: true,
          isControlTest: true,
        },
      );
    } else {
      const plan = KOVAL_BENCH_STRENGTH[week];
      addExercise(
        'bench_press_paused',
        summarize(plan),
        expandSingleAthlete(plan, tm.benchPressKg, 2.5),
        {
          note: 'Основний силовий жим з чіткою паузою на грудях. Ретельно розімніть плечі; відпочинок 3 хв.',
          barbellTotalWeight: true,
        },
      );
    }

    const inclineDbSets = reduced ? 2 : 3;
    const inclineDbW = calculateInclineDumbbellWeight(tm.benchPressKg);
    addExercise(
      'incline_dumbbell_press_20_30',
      `${inclineDbSets}×8–10`,
      repeatSets(inclineDbSets, '8–10', inclineDbW),
      {
        loadUnit: 'per_dumbbell',
        note: 'Лава 20–30°. Щадний для плечей жим гантелей (вага на одну гантель, авто від TM); запас 2 повторення.',
      },
    );

    const rowSets = reduced ? 2 : 3;
    addExercise('chest_supported_row', `${rowSets}×8–12`, repeatSets(rowSets, '8–12'), {
      note: 'Тяга гантелей із грудьми на похилій лавці — баланс для плечей і міцна опора спини в жимі.',
    });

    const curlPlan = KOVAL_CURL_PLAN[week];
    addExercise(
      'strict_barbell_curl',
      summarize(curlPlan),
      expandSingleAthlete(curlPlan, tm.strictCurlKg, 0.5),
      {
        note: 'Суворий підйом штанги біля стіни без розгойдування. Вага перераховується від вашого TM біцепса.',
        barbellTotalWeight: true,
      },
    );
  } else if (workoutType === '2') {
    const legPressSets = reduced ? 2 : 3;
    const legLoad = legPressWeight && legPressWeight > 0 ? legPressWeight : undefined;
    addExercise('leg_press', `${legPressSets}×10–12`, repeatSets(legPressSets, '10–12', legLoad), {
      note: legLoad
        ? 'Базова вправа на квадрицепси без осьового навантаження на хребет. Коли впевнено закриєте всі підходи по 12 повт. — вага автоматично зросте на +5 кг.'
        : 'Впишіть робочу вагу платформи в першому тренуванні — програма запам’ятає її та додаватиме прогресію (+5 кг після впевнених 12 повт.).',
    });
    const splitSets = reduced ? 2 : 3;
    addExercise('split_squat', `${splitSets}×8–10`, repeatSets(splitSets, '8–10'), {
      note: 'Болгарські спліт-присідання з гантелями або гирею 16 кг (на кожну ногу) — глибока проробка квадрицепсів, сідниць і стабільність колін.',
    });
    const hamSets = reduced ? 2 : 3;
    addExercise('sliding_leg_curls', `${hamSets}×10–12`, repeatSets(hamSets, '10–12'), {
      note: 'Прицільна робота на задню поверхню стегна для балансу колінного суглоба. За бажанням можна чергувати з румунською тягою з гантелями/гирею 24 кг.',
    });
    addExercise('hyperextension', '2×12', repeatSets(2, '12'), {
      note: 'Без додаткової ваги, плавно — зміцнює поперек і задній ланцюг.',
    });
    const calfSets = reduced ? 2 : 3;
    addExercise('calf_machine', `${calfSets}×12–15`, repeatSets(calfSets, '12–15'), {
      note: 'Повна амплітуда з короткою паузою вгорі.',
    });
  } else if (workoutType === '3') {
    const plan = KOVAL_BENCH_VOLUME[week];
    addExercise(
      'bench_press_paused',
      summarize(plan),
      expandSingleAthlete(plan, tm.benchPressKg, 2.5),
      {
        note: 'Об’ємний жим з паузою — напрацювання техніки, витривалості та м’язової бази під 115 кг (AWPC).',
        barbellTotalWeight: true,
      },
    );

    const inclineBbSets = reduced ? 2 : 3;
    const inclineBbW = calculateInclineBarbellWeight(tm.benchPressKg);
    addExercise(
      'incline_barbell_press_20_30',
      `${inclineBbSets}×8`,
      repeatSets(inclineBbSets, '8', inclineBbW),
      {
        loadUnit: 'barbell_total',
        barbellTotalWeight: true,
        note: 'Лава 20–30°. Вага загалом зі штангою (авто від Bench TM), залишати 2 повторення в запасі.',
      },
    );

    const triSets = reduced ? 2 : 3;
    if (week % 2 === 1) {
      addExercise('dips', `${triSets}×8–10`, repeatSets(triSets, '8–10'), {
        note: options?.dipsNote ?? 'Віджимання на брусах (за потреби з резинкою). Опускайтеся до комфортного кута 90° без провалу в плечах — потужний перенос на жим лежачи.',
      });
    } else {
      addExercise('french_press', `${triSets}×10–12`, repeatSets(triSets, '10–12'), {
        note: 'Сильний трицепс — ключ до дотискання на важких вагах. Чергується по тижнях із брусами. За дискомфорту в ліктях — розгинання з гантеллю 3×12–15.',
      });
    }

    const latSets = reduced ? 2 : 3;
    addExercise('lateral_raises', `${latSets}×12–18`, repeatSets(latSets, '12–18'), {
      note: 'Помірна вага без ривків — зміцнення середніх дельт.',
    });
  } else {
    const pullSets = reduced ? 2 : 3;
    addExercise('pullups', `${pullSets}×5–8`, repeatSets(pullSets, '5–8'), {
      note: 'Якщо повторень недостатньо — вертикальна тяга прямим хватом 3×8–12.',
    });
    const cableSets = reduced ? 2 : 3;
    addExercise('seated_cable_row', `${cableSets}×8–12`, repeatSets(cableSets, '8–12'), {
      note: 'Тяга до живота зі зведенням лопаток — захист плечей при частому жимі.',
    });
    const rearSets = reduced ? 2 : 3;
    addExercise('rear_delt_fly', `${rearSets}×12–18`, repeatSets(rearSets, '12–18'), {
      note: 'Задня дельта — обов’язкова профілактика болю в плечових суглобах.',
    });
    const bicepsRotation = ['hammer_curls', 'biceps_machine', 'dumbbell_biceps_curl'] as const;
    const bicepsId = bicepsRotation[(week - 1) % bicepsRotation.length];
    const bicepsSets = reduced ? 2 : 3;
    if (bicepsId === 'biceps_machine') {
      const preacherW = calculatePreacherCurlWeight(tm.strictCurlKg);
      addExercise('biceps_machine', `${bicepsSets}×10–12`, repeatSets(bicepsSets, '10–12', preacherW), {
        loadUnit: 'barbell_total',
        barbellTotalWeight: true,
        note: 'Лавка Скотта / тренажер біцепса (вага загалом, авто від TM біцепса). Чиста ізоляція, лікті притиснуті до опори.',
      });
    } else {
      const dbWeight = bicepsId === 'hammer_curls'
        ? calculateHammerCurlDumbbellWeight(tm.strictCurlKg)
        : calculateDumbbellCurlWeight(tm.strictCurlKg);
      addExercise(bicepsId, `${bicepsSets}×10–12`, repeatSets(bicepsSets, '10–12', dbWeight), {
        loadUnit: 'per_dumbbell',
        note: bicepsId === 'hammer_curls'
          ? 'Вага на одну гантель (авто від TM біцепса). Молоти укріплюють ліктьові сухожилля та хват.'
          : 'Вага на одну гантель (авто від TM біцепса). Плавна супінація без розгойдування.',
      });
    }
  }

  const kovalType = workoutType as '1' | '2' | '3' | '4';
  const names: Record<'1' | '2' | '3' | '4', string> = {
    '1': 'Силовий жим, спина і суворий біцепс',
    '2': 'Ноги (акцент), поперек і литки',
    '3': 'Об’ємний жим, трицепс і дельти',
    '4': 'Спина, задня дельта і біцепс',
  };
  const muscles: Record<'1' | '2' | '3' | '4', string> = {
    '1': 'Груди • Верх спини • Біцепс',
    '2': 'Квадрицепси • Задня поверхня стегна • Сідниці • Литки',
    '3': 'Груди • Трицепс • Середня дельта',
    '4': 'Спина • Задня дельта • Біцепс',
  };
  const title = names[kovalType];

  return {
    id: `${idPrefix}_c${macrocycle}_${String(normalizedSeq).padStart(2, '0')}`,
    sequenceNumber: normalizedSeq,
    cycleNumber: macrocycle,
    weekNumber: displayWeek,
    workoutType,
    title: reduced ? `${title} — полегшено` : title,
    subtitle: `ЦИКЛ ${macrocycle} • ТРЕНУВАННЯ ${String(normalizedSeq).padStart(2, '0')}`,
    emphasis: getPhaseLabel(week),
    approxMinutes: 45,
    muscleGroupsText: muscles[kovalType],
    activeMuscles: [...new Set(exercises.flatMap((e) => [e.primaryMuscle, ...e.secondaryMuscles]))],
    exercises,
    exercisePrescriptions,
    isOptional: false,
    cycleVariationNotice:
      options?.cycleNotice ??
      `Програма з акцентом на жим ${benchGoal} кг (AWPC) та збереженням здоров’я суглобів (4-денне коло). Оптимально тренуватись через день або 3–4 рази на тиждень.`,
  };
}
