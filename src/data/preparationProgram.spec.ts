import { describe, expect, it } from 'vitest';
import { EXERCISE_LIBRARY } from './exercises';
import { getPreparationWorkout, PREPARATION_PROGRAM } from './preparationProgram';
import type { TrainingWorkout } from '../types/workout';

type BenchSegmentExpectation = [number, string, number, number][];

const expectedBenchA: BenchSegmentExpectation[] = [
  [[4, '6', 75, 55]],
  [[4, '6', 80, 55]],
  [[5, '5', 80, 60]],
  [[3, '5', 65, 45]],
  [[5, '5', 85, 60]],
  [[5, '4', 85, 65]],
  [[5, '4', 90, 65]],
  [[3, '4', 70, 50]],
  [[5, '4', 90, 65]],
  [[5, '3', 90, 70]],
  [[5, '3', 95, 70]],
  [[3, '3', 70, 50]],
  [[1, '1', 100, 70], [4, '3', 90, 65]],
  [[1, '1', 100, 75], [4, '2', 90, 70]],
  [[1, '1', 105, 75], [4, '2', 95, 70]],
  [[3, '3', 70, 50]],
  [[1, '1', 105, 75], [3, '2', 90, 70]],
  [[1, '1', 105, 80], [2, '2', 90, 70]],
  [[3, '2', 70, 50]],
];

const expectedBenchB: BenchSegmentExpectation[] = [
  [[4, '8', 65, 45]],
  [[4, '8', 65, 50]],
  [[4, '8', 70, 50]],
  [[3, '6', 60, 45]],
  [[4, '6', 70, 55]],
  [[4, '6', 75, 55]],
  [[4, '5', 80, 55]],
  [[3, '5', 65, 45]],
  [[4, '5', 80, 55]],
  [[4, '5', 80, 60]],
  [[4, '4', 85, 60]],
  [[3, '4', 65, 45]],
  [[4, '4', 80, 60]],
  [[4, '4', 85, 60]],
  [[3, '3', 85, 65]],
  [[3, '4', 65, 45]],
  [[3, '3', 80, 60]],
  [[3, '3', 75, 55]],
  [[2, '3', 60, 45]],
];

const optionalWeeks = [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15, 17, 18];

function getWorkout(week: number, workoutType: 'A' | 'B' | 'C' | 'D') {
  const workout = PREPARATION_PROGRAM.find(
    (entry) => entry.weekNumber === week && entry.workoutType === workoutType,
  );
  if (!workout) {
    throw new Error(`Missing ${workoutType} workout for week ${week}`);
  }
  return workout;
}

function benchSegments(week: number, workoutType: 'A' | 'B'): BenchSegmentExpectation {
  const sets = getWorkout(week, workoutType).exercisePrescriptions.bench_press_paused?.sets ?? [];
  const segments: BenchSegmentExpectation = [];
  for (const set of sets) {
    const athlete1 = set.athleteLoads?.athlete_1;
    const athlete2 = set.athleteLoads?.athlete_2;
    const previous = segments[segments.length - 1];
    if (athlete1 === undefined || athlete2 === undefined) {
      continue;
    }
    if (previous && previous[1] === set.reps && previous[2] === athlete1 && previous[3] === athlete2) {
      previous[0] += 1;
    } else {
      segments.push([1, set.reps, athlete1, athlete2]);
    }
  }
  return segments;
}

describe('20-week competition preparation program', () => {
  it('contains 67 sequential workouts with optional C and D sessions in scheduled weeks', () => {
    expect(PREPARATION_PROGRAM).toHaveLength(67);
    expect(PREPARATION_PROGRAM.map(({ sequenceNumber }) => sequenceNumber)).toEqual(
      Array.from({ length: 67 }, (_, index) => index + 1),
    );

    for (let week = 1; week <= 19; week += 1) {
      expect(getWorkout(week, 'A').weekNumber).toBe(week);
      expect(getWorkout(week, 'B').weekNumber).toBe(week);
      expect(PREPARATION_PROGRAM.filter((entry) => entry.weekNumber === week && entry.workoutType === 'C'))
        .toHaveLength(optionalWeeks.includes(week) ? 1 : 0);
      expect(PREPARATION_PROGRAM.filter((entry) => entry.weekNumber === week && entry.workoutType === 'D'))
        .toHaveLength(optionalWeeks.includes(week) ? 1 : 0);
    }
    expect(getPreparationWorkout(67).title).toBe('Змагальний день');
    expect(getPreparationWorkout(67).exercises).toHaveLength(0);
    expect(() => getPreparationWorkout(68)).toThrow(RangeError);
  });

  it('matches every specified weekly A and B paused-bench load without recalculation', () => {
    for (let week = 1; week <= 19; week += 1) {
      expect(benchSegments(week, 'A')).toEqual(expectedBenchA[week - 1]);
      expect(benchSegments(week, 'B')).toEqual(expectedBenchB[week - 1]);
    }
  });

  it('preserves the specified optional C bench loads and set counts', () => {
    for (const week of optionalWeeks) {
      const workout = getWorkout(week, 'C');
      const bench = workout.exercisePrescriptions.bench_press_paused;
      const expected = week <= 2
        ? { sets: 6, reps: '3', athlete_1: 65, athlete_2: 45 }
        : week === 3 || (week >= 5 && week <= 11) || (week >= 13 && week <= 15)
          ? { sets: week >= 13 ? 5 : 6, reps: '3', athlete_1: 70, athlete_2: 50 }
          : { sets: 4, reps: '2', athlete_1: 60, athlete_2: 45 };
      expect(bench.sets).toHaveLength(expected.sets);
      expect(bench.sets[0]).toMatchObject({
        reps: expected.reps,
        athleteLoads: { athlete_1: expected.athlete_1, athlete_2: expected.athlete_2 },
      });
    }
  });

  it('builds the four distinct training templates and alternates the programmed leg exercise', () => {
    const strengthDay = getWorkout(1, 'A');
    const volumeDay = getWorkout(1, 'B');
    const techniqueDay = getWorkout(1, 'C');
    const accessoryDay = getWorkout(1, 'D');
    const exerciseIds = (workout: TrainingWorkout) => workout.exercises.map(({ id }) => id);

    expect(exerciseIds(strengthDay)).toEqual(expect.arrayContaining([
      'bench_press_paused',
      'strict_barbell_curl',
      'chinups_supinated',
      'french_press',
      'dead_bug',
    ]));
    expect(exerciseIds(volumeDay)).toEqual(expect.arrayContaining([
      'bench_press_paused',
      'strict_barbell_curl',
      'pullups',
      'leg_press',
      'side_plank',
    ]));
    expect(exerciseIds(techniqueDay)).toEqual(expect.arrayContaining([
      'incline_dumbbell_press',
      'hyperextension',
      'strict_barbell_curl',
    ]));
    expect(exerciseIds(accessoryDay)).toEqual(expect.arrayContaining([
      'light_deadlift',
      'chest_supported_row',
      'split_squat',
      'dead_bug',
    ]));

    const alternatedLegDay = getPreparationWorkout(2, 'split_squat');
    expect(exerciseIds(alternatedLegDay)).toContain('split_squat');
    expect(exerciseIds(alternatedLegDay)).not.toContain('leg_press');
    expect(alternatedLegDay.exercisePrescriptions.split_squat?.sets).toHaveLength(3);
    expect(alternatedLegDay.exercisePrescriptions.leg_press).toBeUndefined();
  });

  it('keeps the curl progression shared and leaves accessory plan loads unspecified', () => {
    const firstCurl = getWorkout(1, 'A').exercisePrescriptions.strict_barbell_curl;
    expect(firstCurl.sets[0].sharedLoadKg).toBe(25);
    expect(firstCurl.sets[0].athleteLoads).toBeUndefined();

    const taperCurl = getWorkout(19, 'B').exercisePrescriptions.strict_barbell_curl;
    expect(getWorkout(19, 'B').exercises.find(({ id }) => id === 'strict_barbell_curl')?.reps).toBe('1–2×6');
    expect(taperCurl.sets.filter(({ isOptional }) => isOptional)).toHaveLength(1);

    for (const workout of PREPARATION_PROGRAM) {
      for (const [exerciseId, prescription] of Object.entries(workout.exercisePrescriptions)) {
        if (exerciseId === 'bench_press_paused' || exerciseId === 'strict_barbell_curl') {
          continue;
        }
        for (const set of prescription.sets) {
          expect(set.athleteLoads).toBeUndefined();
          expect(set.sharedLoadKg).toBeUndefined();
        }
      }
    }
  });

  it('references exercises from the shared exercise library without duplicate program definitions', () => {
    for (const workout of PREPARATION_PROGRAM) {
      workout.exercises.forEach((exercise) => {
        expect(EXERCISE_LIBRARY[exercise.id]).toBeTruthy();
      });
    }
  });
});
