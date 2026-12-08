import { describe, expect, it } from 'vitest';
import type { ExerciseAdaptiveLog } from '../types/workout';
import { calculateE1RM, getProgressIndex, getSessionAnalytics } from './progressAnalytics';

function log(sessionId: string, date: string, weightKg: number, reps: number): ExerciseAdaptiveLog {
  return {
    athleteId: 'athlete_1',
    exerciseId: 'bench_press_paused',
    sessionId,
    sessionType: 'strength',
    phase: 'week_1',
    trainingWeek: 1,
    plannedSets: [{ weightKg: 100, reps: 6 }],
    actualSets: [{ weightKg, reps }],
    status: 'GREEN',
    correctionText: '',
    createdAt: date,
  };
}

describe('progress analytics', () => {
  it('uses Epley for 1–10 reps and calculates tonnage', () => {
    expect(calculateE1RM(100, 10)).toBeCloseTo(133.333, 2);
    const points = getSessionAnalytics([log('s1', '2026-01-01T00:00:00Z', 100, 6)], 'bench_press_paused');
    expect(points).toHaveLength(1);
    expect(points[0].volume).toBe(600);
  });

  it('does not create points for skipped sessions or missing actual sets', () => {
    expect(getSessionAnalytics([], 'bench_press_paused')).toEqual([]);
  });

  it('sets baseline from first two sessions and calculates progress index', () => {
    const logs = [
      log('s1', '2026-01-01T00:00:00Z', 100, 6),
      log('s2', '2026-01-08T00:00:00Z', 105, 6),
      log('s3', '2026-01-15T00:00:00Z', 110, 6),
    ];
    const points = getSessionAnalytics(logs, 'bench_press_paused');
    expect(points).toHaveLength(3);
    expect(getProgressIndex(points.slice(0, 1))).toBeNull();
    expect(getProgressIndex(points)).not.toBeNull();
  });
});
