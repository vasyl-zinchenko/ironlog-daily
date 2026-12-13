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

  it('advances through the sequence and skips an optional workout to the next session', () => {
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
    expect(program.currentProgram.value.isOptional).toBe(true);

    program.skipWorkout();
    expect(program.currentProgram.value.sequenceNumber).toBe(4);
    expect(program.currentProgram.value.weekNumber).toBe(1);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(stored.athletes.athlete_1.history.training_v5_01).toMatchObject({
      status: 'completed',
      startedAt: expect.any(String),
      completedAt: expect.any(String),
    });
    expect(stored.athletes.athlete_1.history.training_v5_03).toMatchObject({
      status: 'skipped',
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
    expect(stored.athletes.athlete_1.history.training_v5_01.status).toBe('completed');

    reloaded.unmount();
  });

  it('marks the program complete after the final competition workout', () => {
    const mounted = mountPreparationProgram();
    mounted.program.currentIndex.value = 66;

    expect(mounted.program.currentProgram.value.title).toBe('Змагальний день');
    mounted.program.finishWorkout();
    expect(mounted.program.isProgramComplete.value).toBe(true);
    expect(mounted.program.currentStatus.value).toBe('completed');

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
    expect(stored.programVersion).toBe(5);
    mounted.unmount();
  });

  it('alternates leg exercises based on completed exposures and ignores a skipped extra day', () => {
    const mounted = mountPreparationProgram();
    const { program } = mounted;

    program.finishWorkout();
    expect(program.currentProgram.value.exercises.some(({ id }) => id === 'leg_press')).toBe(true);
    program.setAthleteSessionStatus('athlete_1', 'completed');
    program.finishWorkout();
    program.skipWorkout();

    expect(program.currentProgram.value.exercises.some(({ id }) => id === 'split_squat')).toBe(true);
    program.setAthleteSessionStatus('athlete_1', 'completed');
    program.finishWorkout();
    program.finishWorkout();
    expect(program.currentProgram.value.sequenceNumber).toBe(6);
    expect(program.currentProgram.value.exercises.some(({ id }) => id === 'leg_press')).toBe(true);

    mounted.unmount();
  });
});
