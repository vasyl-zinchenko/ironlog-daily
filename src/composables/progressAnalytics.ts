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

export interface SessionVolumePoint {
  date: string;
  weightKg: number;
  reps: number;
  volume: number;
}

export interface SingleSetPoint {
  date: string;
  weightKg: number;
  reps: 1;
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

  const points: (SessionPoint & { _sortKey: string })[] = [];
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
    const createdAt = sessionLogs[0]?.createdAt ?? sessionId;
    const date = createdAt.slice(0, 10);
    points.push({
      date,
      exerciseId,
      weightKg: best.set.weightKg,
      reps: best.set.reps,
      e1rm: best.e1rm,
      volume,
      _sortKey: createdAt,
    });
  }
  return points
    .sort((a, b) => a._sortKey.localeCompare(b._sortKey))
    .map(({ _sortKey: _, ...point }) => point);
}

export function getSessionVolumeAnalytics(
  logs: ExerciseAdaptiveLog[],
  exerciseId: ProgressExerciseId,
): SessionVolumePoint[] {
  const grouped = new Map<string, ExerciseAdaptiveLog[]>();
  for (const log of logs) {
    if (log.exerciseId !== exerciseId) continue;
    grouped.set(log.sessionId, [...(grouped.get(log.sessionId) ?? []), log]);
  }

  const points: (SessionVolumePoint & { _sortKey: string })[] = [];
  for (const [sessionId, sessionLogs] of grouped) {
    const sets = sessionLogs.flatMap((log) => log.actualSets)
      .filter((set) => Number.isFinite(set.weightKg) && set.weightKg > 0 && set.reps > 0);
    if (sets.length === 0) continue;
    const representativeSet = sets.reduce((best, set) =>
      set.weightKg * set.reps > best.weightKg * best.reps ? set : best,
    );
    const createdAt = sessionLogs[0]?.createdAt ?? sessionId;
    points.push({
      date: createdAt.slice(0, 10),
      weightKg: representativeSet.weightKg,
      reps: representativeSet.reps,
      volume: sets.reduce((sum, set) => sum + set.weightKg * set.reps, 0),
      _sortKey: createdAt,
    });
  }
  return points
    .sort((a, b) => a._sortKey.localeCompare(b._sortKey))
    .map(({ _sortKey: _, ...point }) => point);
}

export function getProgressIndex(points: SessionPoint[]): number | null {
  if (points.length < 2) return null;
  const baseline = points.slice(0, 2).reduce((sum, point) => sum + point.e1rm, 0) / 2;
  if (baseline <= 0) return null;
  const current = points[points.length - 1].e1rm;
  return (current / baseline) * 100;
}

export function getBestSingle(
  logs: ExerciseAdaptiveLog[],
  exerciseId: ProgressExerciseId,
): SingleSetPoint | null {
  let best: SingleSetPoint | null = null;
  for (const log of logs) {
    if (log.exerciseId !== exerciseId) continue;
    for (const set of log.actualSets) {
      if (set.reps !== 1 || !Number.isFinite(set.weightKg) || set.weightKg <= 0) continue;
      if (!best || set.weightKg > best.weightKg) {
        best = {
          date: log.createdAt.slice(0, 10),
          weightKg: set.weightKg,
          reps: 1,
        };
      }
    }
  }
  return best;
}
