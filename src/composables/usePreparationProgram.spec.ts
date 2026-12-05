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
    expect(program.currentProgram.value.weekNumber).toBe(2);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(stored.athletes.athlete_1.history.training_01).toMatchObject({
      status: 'completed',
      startedAt: expect.any(String),
      completedAt: expect.any(String),
    });
    expect(stored.athletes.athlete_1.history.training_03).toMatchObject({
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
    expect(program.currentProgram.value.sequenceNumber).toBe(1);
    program.finishWorkout();
    expect(program.currentProgram.value.sequenceNumber).toBe(2);

    program.selectedAthlete.value = 'athlete_1';
    expect(program.currentProgram.value.sequenceNumber).toBe(2);
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(stored.athletes.athlete_1.currentIndex).toBe(1);
    expect(stored.athletes.athlete_2.currentIndex).toBe(1);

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
    expect(reloaded.program.currentProgram.value.sequenceNumber).toBe(1);
    expect(reloaded.program.currentStatus.value).toBe('started');
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(stored.athletes.athlete_1.history.training_01.status).toBe('completed');

    reloaded.unmount();
  });

  it('marks the program complete after the final competition workout', () => {
    const mounted = mountPreparationProgram();
    mounted.program.currentIndex.value = 52;

    expect(mounted.program.currentProgram.value.title).toBe('Змагальний день');
    mounted.program.finishWorkout();
    expect(mounted.program.isProgramComplete.value).toBe(true);
    expect(mounted.program.currentStatus.value).toBe('completed');

    mounted.unmount();
  });
});
