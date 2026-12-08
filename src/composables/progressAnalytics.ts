import type { ExerciseAdaptiveLog } from '../types/workout';

export type ProgressExerciseId = 'bench_press_paused' | 'strict_barbell_curl';

export interface SessionPoint {
  date: string;
  exerciseId: ProgressExerciseId;
  weightKg: number;
  reps: number;
  e1rm: number;
  volume: number;
}

export function calculateE1RM(weightKg: number, reps: number): number {
  return weightKg * (1 + reps / 30);
}

export function getSessionAnalytics(
  logs: ExerciseAdaptiveLog[],
  exerciseId: ProgressExerciseId,
): SessionPoint[] {
  const grouped = new Map<string, ExerciseAdaptiveLog[]>();
  for (const log of logs) {
    if (log.exerciseId !== exerciseId) continue;
    const key = log.sessionId;
    grouped.set(key, [...(grouped.get(key) ?? []), log]);
  }

  const points: SessionPoint[] = [];
  for (const [sessionId, sessionLogs] of grouped) {
    const sets = sessionLogs.flatMap((log) => log.actualSets);
    if (sets.length === 0) continue;
    const volume = sets.reduce((sum, set) => sum + set.weightKg * set.reps, 0);
    const repLimit = exerciseId === 'bench_press_paused' ? 10 : 8;
    const eligible = sets.filter((set) => set.reps >= 1 && set.reps <= repLimit);
    if (eligible.length === 0) continue;
    const withE1rm = eligible.map((set) => ({
      set,
      e1rm: calculateE1RM(set.weightKg, set.reps),
    }));
    const best = withE1rm.reduce((current, candidate) =>
      candidate.e1rm > current.e1rm ? candidate : current,
    );
    const date = sessionLogs[0]?.createdAt.slice(0, 10) ?? sessionId;
    points.push({
      date,
      exerciseId,
      weightKg: best.set.weightKg,
      reps: best.set.reps,
      e1rm: best.e1rm,
      volume,
    });
  }
  return points.sort((a, b) => a.date.localeCompare(b.date));
}

export function getProgressIndex(points: SessionPoint[]): number | null {
  if (points.length < 2) return null;
  const baseline = points.slice(0, 2).reduce((sum, point) => sum + point.e1rm, 0) / 2;
  if (baseline <= 0) return null;
  const current = points[points.length - 1].e1rm;
  return (current / baseline) * 100;
}

export function getBestSingle(points: SessionPoint[]): SessionPoint | null {
  const singles = points.filter((point) => point.reps === 1);
  if (singles.length === 0) return null;
  return singles.reduce((best, point) => point.weightKg > best.weightKg ? point : best);
}
