import { createApp, h } from 'vue';
import { beforeEach, describe, expect, it } from 'vitest';
import { usePreparationProgram } from './usePreparationProgram';

const STORAGE_KEY = 'ironlog_20_week_sequential_program_v1';

function mountPreparationProgram() {
  let program!: ReturnType<typeof usePreparationProgram>;
  const host = document.createElement('div');
  const app = createApp({
    setup() {
      program = usePreparationProgram();
      return () => h('div');
    },
  });

  app.mount(host);
  return {
    program,
    unmount() {
      app.unmount();
      host.remove();
    },
  };
}

describe('usePreparationProgram', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('advances through all four fixed templates in order', () => {
    const mounted = mountPreparationProgram();
    const { program } = mounted;

    expect(program.currentProgram.value.sequenceNumber).toBe(1);
    expect(program.currentStatus.value).toBe('pending');
    program.markWorkoutStarted();
    expect(program.currentStatus.value).toBe('started');

    program.finishWorkout();
    expect(program.currentProgram.value.sequenceNumber).toBe(2);
    program.finishWorkout();
    expect(program.currentProgram.value.sequenceNumber).toBe(3);
    expect(program.currentProgram.value.workoutType).toBe('C');
    program.finishWorkout();
    expect(program.currentProgram.value.sequenceNumber).toBe(4);
    expect(program.currentProgram.value.workoutType).toBe('D');
    program.finishWorkout();
    expect(program.currentProgram.value.sequenceNumber).toBe(5);
    expect(program.currentProgram.value.weekNumber).toBe(2);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(stored.athletes.athlete_1.history.training_v7_01).toMatchObject({
      status: 'skipped',
      startedAt: expect.any(String),
      skippedAt: expect.any(String),
    });

    mounted.unmount();
  });

  it('keeps progress and workout history independent for each athlete', () => {
    const mounted = mountPreparationProgram();
    const { program } = mounted;

    program.finishWorkout();
    expect(program.currentProgram.value.sequenceNumber).toBe(2);

    program.selectedAthlete.value = 'athlete_2';
    expect(program.currentProgram.value.sequenceNumber).toBe(2);
    program.finishWorkout();
    expect(program.currentProgram.value.sequenceNumber).toBe(3);

    program.selectedAthlete.value = 'athlete_1';
    expect(program.currentProgram.value.sequenceNumber).toBe(3);

    mounted.unmount();
  });

  it('restores the selected athlete, current sequence position, and in-progress status', () => {
    const first = mountPreparationProgram();
    first.program.markWorkoutStarted();
    first.program.finishWorkout();
    first.program.selectedAthlete.value = 'athlete_2';
    first.program.markWorkoutStarted();
    first.unmount();

    const reloaded = mountPreparationProgram();
    expect(reloaded.program.selectedAthlete.value).toBe('athlete_2');
    expect(reloaded.program.currentProgram.value.sequenceNumber).toBe(2);
    expect(reloaded.program.currentStatus.value).toBe('started');
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(stored.athletes.athlete_1.history.training_v7_01.status).toBe('skipped');

    reloaded.unmount();
  });

  it('marks the program complete after the final competition workout', () => {
    const mounted = mountPreparationProgram();
    mounted.program.currentIndex.value = 76;

    expect(mounted.program.currentProgram.value.title).toBe('Змагальний день');
    mounted.program.finishWorkout();
    expect(mounted.program.isProgramComplete.value).toBe(true);
    expect(mounted.program.currentStatus.value).toBe('skipped');

    mounted.unmount();
  });

  it('resets the old sequence to day one while preserving day-five results for its starting weights', () => {
    const benchLog = {
      athleteId: 'athlete_1',
      exerciseId: 'bench_press_paused',
      sessionId: 'training_05',
      sessionType: 'strength',
      phase: 'week_2',
      trainingWeek: 2,
      plannedSets: [{ weightKg: 80, reps: 5 }],
      actualSets: [{ weightKg: 85, reps: 5 }],
      status: 'GREEN',
      correctionText: 'Збережено',
      nextWeightKg: 82.5,
      createdAt: '2026-01-05T10:00:00.000Z',
    };
    const curlLog = {
      ...benchLog,
      exerciseId: 'strict_barbell_curl',
      actualSets: [{ weightKg: 29, reps: 6 }],
      nextWeightKg: 27,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      programVersion: 1,
      selectedAthlete: 'athlete_1',
      athletes: {
        athlete_1: {
          currentIndex: 4,
          history: { training_05: { status: 'completed', completedAt: '2026-01-05T10:00:00.000Z' } },
          exerciseLogs: [benchLog, curlLog],
        },
        athlete_2: { currentIndex: 4, history: {}, exerciseLogs: [] },
      },
    }));

    const mounted = mountPreparationProgram();
    expect(mounted.program.currentIndex.value).toBe(0);
    expect(mounted.program.currentProgram.value.sequenceNumber).toBe(1);
    expect(mounted.program.currentProgram.value.exercisePrescriptions.bench_press_paused?.sets[0].athleteLoads)
      .toMatchObject({ athlete_1: 85, athlete_2: 55 });
    expect(mounted.program.currentProgram.value.exercisePrescriptions.strict_barbell_curl?.sets[0].athleteLoads)
      .toMatchObject({ athlete_1: 29, athlete_2: 25 });
    expect(mounted.program.getConsecutiveSuccesses(
      'athlete_1',
      'bench_press_paused',
      'strength',
    )).toBe(1);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(stored.athletes.athlete_1.history.training_05.status).toBe('completed');
    expect(stored.athletes.athlete_1.exerciseLogs).toHaveLength(2);
    expect(stored.programVersion).toBe(7);
    mounted.unmount();
  });

  it('preserves the first 65 kg result and migrates to the corrected second workout', () => {
    const firstWorkoutLog = {
      athleteId: 'athlete_1',
      exerciseId: 'bench_press_paused',
      sessionId: 'training_v6_01',
      sessionType: 'strength',
      phase: 'week_1',
      trainingWeek: 1,
      plannedSets: Array.from({ length: 4 }, () => ({ weightKg: 80, reps: 6 })),
      actualSets: Array.from({ length: 4 }, () => ({ weightKg: 65, reps: 6 })),
      status: 'RED',
      correctionText: 'Старий запис, фактична вага 65 кг.',
      nextWeightKg: 62.5,
      createdAt: '2026-03-01T10:00:00.000Z',
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      programVersion: 6,
      selectedAthlete: 'athlete_1',
      athletes: {
        athlete_1: {
          currentIndex: 1,
          history: {
            training_v6_01: { status: 'completed', completedAt: '2026-03-01T10:00:00.000Z' },
          },
          exerciseLogs: [firstWorkoutLog],
        },
        athlete_2: { currentIndex: 1, history: {}, exerciseLogs: [] },
      },
    }));

    const mounted = mountPreparationProgram();
    const { program } = mounted;
    expect(program.currentProgram.value.sequenceNumber).toBe(2);
    const secondBench = program.currentProgram.value.exercisePrescriptions.bench_press_paused;
    expect(secondBench?.sets).toHaveLength(4);
    expect(secondBench?.sets.every((set) =>
      set.athleteLoads?.athlete_1 === 80 && set.athleteReps?.athlete_1 === '6',
    )).toBe(true);
    expect(secondBench?.athleteNotes?.athlete_1).toContain('знизити до 75 кг');
    expect(program.getConsecutiveSuccesses('athlete_1', 'bench_press_paused', 'strength')).toBe(0);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(stored.athletes.athlete_1.exerciseLogs[0].actualSets[0].weightKg).toBe(65);
    expect(stored.athletes.athlete_1.exerciseLogs[0].status).toBe('NEEDS_REVIEW');
    expect(stored.athletes.athlete_1.exerciseLogs[0].nextWeightKg).toBeUndefined();
    expect(stored.athletes.athlete_1.trainingMaximums.benchPressKg).toBe(115);
    expect(stored.programVersion).toBe(7);
    mounted.unmount();
  });

  it('calculates incline loads independently from each athlete training maximum', () => {
    const mounted = mountPreparationProgram();
    const { program } = mounted;
    const firstBarbellIncline = program.currentProgram.value.exercisePrescriptions.incline_barbell_press_20_30;
    expect(firstBarbellIncline?.sets[0].athleteLoads).toEqual({ athlete_1: 60, athlete_2: 45 });

    program.updateTrainingMaximumAfterSuccess('athlete_1', 'bench_press_paused');
    program.updateTrainingMaximumAfterSuccess('athlete_1', 'bench_press_paused');
    program.updateTrainingMaximumAfterSuccess('athlete_1', 'bench_press_paused');
    expect(program.currentProgram.value.exercisePrescriptions.incline_barbell_press_20_30?.sets[0].athleteLoads)
      .toEqual({ athlete_1: 65, athlete_2: 45 });
    mounted.unmount();
  });

  it('alternates legs only after a completed exposure and leaves skipped sessions neutral', () => {
    const mounted = mountPreparationProgram();
    const { program } = mounted;

    program.finishWorkout();
    expect(program.currentProgram.value.exercises.some(({ id }) => id === 'leg_press')).toBe(true);
    program.setAthleteSessionStatus('athlete_1', 'completed');
    program.finishWorkout();

    expect(program.currentProgram.value.workoutType).toBe('C');
    program.finishWorkout();
    program.finishWorkout();
    program.finishWorkout();

    expect(program.currentProgram.value.exercises.some(({ id }) => id === 'split_squat')).toBe(true);
    expect(program.currentProgram.value.exercises.some(({ id }) => id === 'leg_press')).toBe(false);
    program.setAthleteSessionStatus('athlete_1', 'completed');
    program.finishWorkout();
    expect(program.currentProgram.value.sequenceNumber).toBe(7);
    expect(program.currentProgram.value.exercises.some(({ id }) => id === 'leg_press')).toBe(false);

    mounted.unmount();
  });
});
