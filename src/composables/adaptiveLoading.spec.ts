import { describe, expect, it } from 'vitest';
import { evaluateExerciseLoad, roundToStep } from './adaptiveLoading';

function planned(reps = 6, sets = 3, weightKg = 100) {
  return Array.from({ length: sets }, () => ({ weightKg, reps }));
}
function actual(reps = 6, sets = 3, weightKg = 100) {
  return Array.from({ length: sets }, () => ({ weightKg, reps }));
}

describe('adaptive loading v2', () => {
  it('returns GREEN and increases after two successful analogous sessions', () => {
    const first = evaluateExerciseLoad({
      athleteId: 'athlete_1', exerciseId: 'bench_press_paused', sessionType: 'strength',
      plannedSets: planned(), actualSets: actual(), currentWeightKg: 100,
    });
    expect(first.status).toBe('GREEN');
    expect(first.nextWeightKg).toBe(100);
    const second = evaluateExerciseLoad({
      athleteId: 'athlete_1', exerciseId: 'bench_press_paused', sessionType: 'strength',
      plannedSets: planned(), actualSets: actual(), currentWeightKg: 100, consecutiveSuccesses: 1,
    });
    expect(second.nextWeightKg).toBe(102.5);
  });

  it('returns YELLOW for 90–99 percent or lower weight', () => {
    const sets = actual();
    sets[2].reps = 5;
    const result = evaluateExerciseLoad({
      athleteId: 'athlete_2', exerciseId: 'bench_press_paused', sessionType: 'volume',
      plannedSets: planned(), actualSets: sets, currentWeightKg: 85,
    });
    expect(result.status).toBe('YELLOW');
  });

  it('returns YELLOW when all reps are done at lower weight', () => {
    const result = evaluateExerciseLoad({
      athleteId: 'athlete_1', exerciseId: 'bench_press_paused', sessionType: 'strength',
      plannedSets: planned(), actualSets: actual(6, 3, 95), currentWeightKg: 100,
    });
    expect(result.status).toBe('YELLOW');
  });

  it('returns ORANGE for 80–89 percent', () => {
    const result = evaluateExerciseLoad({
      athleteId: 'athlete_1', exerciseId: 'bench_press_paused', sessionType: 'strength',
      plannedSets: planned(6, 4), actualSets: actual(5, 4), currentWeightKg: 100,
    });
    expect(result.status).toBe('ORANGE');
    expect(result.nextWeightKg).toBe(97.5);
  });

  it('returns RED below 80 percent', () => {
    const result = evaluateExerciseLoad({
      athleteId: 'athlete_2', exerciseId: 'bench_press_paused', sessionType: 'strength',
      plannedSets: planned(6, 4), actualSets: actual(4, 4), currentWeightKg: 100,
    });
    expect(result.status).toBe('RED');
    expect(result.nextWeightKg).toBe(95);
  });

  it('does not count missing actual data as a result or failure', () => {
    const result = evaluateExerciseLoad({
      athleteId: 'athlete_2', exerciseId: 'strict_barbell_curl', sessionType: 'volume',
      plannedSets: planned(8, 3, 20), actualSets: [], currentWeightKg: 20,
    });
    expect(result.status).toBe('NEEDS_REVIEW');
    expect(result.completionPercent).toBe(0);
  });

  it('suggests a deload after a second consecutive missed analogous session', () => {
    const result = evaluateExerciseLoad({
      athleteId: 'athlete_1', exerciseId: 'bench_press_paused', sessionType: 'strength',
      plannedSets: planned(6, 4), actualSets: actual(4, 4), currentWeightKg: 100,
      consecutiveFailures: 1,
    });
    expect(result.status).toBe('RED');
    expect(result.correctionText).toContain('друге недовиконання поспіль');
  });

  it('protects deload and taper from increase', () => {
    const result = evaluateExerciseLoad({
      athleteId: 'athlete_1', exerciseId: 'bench_press_paused', sessionType: 'strength',
      plannedSets: planned(), actualSets: actual(), currentWeightKg: 100,
      consecutiveSuccesses: 5, phaseProtected: true,
    });
    expect(result.nextWeightKg).toBe(100);
  });

  it('rounds bench and curl weights to their steps', () => {
    expect(roundToStep(97.3, 2.5)).toBe(97.5);
    expect(roundToStep(20.3, 0.5)).toBe(20.5);
  });
});
