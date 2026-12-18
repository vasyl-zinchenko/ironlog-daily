import type {
  ActualSetInput,
  AdaptiveStatus,
  AthleteId,
  PlannedSetInput,
  PreparationSessionType,
} from '../types/workout';

export interface AdaptiveEvaluation {
  status: AdaptiveStatus;
  nextWeightKg?: number;
  correctionText: string;
  consecutiveSuccessDelta: 1 | 0 | -1;
  completionPercent: number;
}

export function roundToStep(weight: number, step: number): number {
  if (!Number.isFinite(weight) || !Number.isFinite(step) || step <= 0) return weight;
  return Math.round(weight / step) * step;
}

function yellowWeight(
  plannedSets: PlannedSetInput[],
  actualSets: ActualSetInput[],
  currentWeightKg: number,
): number {
  if (actualSets.every((set, index) =>
    set.weightKg >= (plannedSets[index]?.weightKg ?? currentWeightKg),
  )) {
    return currentWeightKg;
  }

  const qualifying = actualSets.filter((set, index) => {
    const planned = plannedSets[index];
    return Boolean(planned && set.reps >= planned.reps);
  });
  if (qualifying.length > 0) {
    const thresholdCount = Math.ceil(actualSets.length * 0.75);
    const weights = [...new Set(qualifying.map((set) => set.weightKg))]
      .sort((a, b) => b - a);
    for (const weight of weights) {
      const count = qualifying.filter((set) => set.weightKg >= weight).length;
      if (count >= thresholdCount) return weight;
    }
  }

  const frequency = new Map<number, number>();
  let bestReps = -1;
  let bestWeights: number[] = [];
  for (const set of actualSets) {
    frequency.set(set.weightKg, (frequency.get(set.weightKg) ?? 0) + 1);
  }
  for (const set of actualSets) {
    if (set.reps > bestReps) {
      bestReps = set.reps;
      bestWeights = [set.weightKg];
    } else if (set.reps === bestReps) {
      bestWeights.push(set.weightKg);
    }
  }
  if (bestWeights.length > 0) {
    const maxFrequency = Math.max(...bestWeights.map((weight) => frequency.get(weight) ?? 0));
    return Math.min(...bestWeights.filter((weight) => (frequency.get(weight) ?? 0) === maxFrequency));
  }
  return currentWeightKg;
}

export function evaluateExerciseLoad(input: {
  athleteId: AthleteId;
  exerciseId: string;
  sessionType: PreparationSessionType;
  plannedSets: PlannedSetInput[];
  actualSets: ActualSetInput[];
  currentWeightKg: number;
  consecutiveSuccesses?: number;
  phaseProtected?: boolean;
  consecutiveFailures?: number;
}): AdaptiveEvaluation {
  const {
    exerciseId,
    plannedSets,
    actualSets,
    currentWeightKg,
    consecutiveSuccesses = 0,
    consecutiveFailures = 0,
    phaseProtected = false,
  } = input;

  if (actualSets.length === 0 || plannedSets.length === 0) {
    return {
      status: 'NEEDS_REVIEW',
      nextWeightKg: currentWeightKg,
      correctionText: 'Немає фактичного запису — результат не враховується, вага не змінюється.',
      consecutiveSuccessDelta: 0,
      completionPercent: 0,
    };
  }

  const plannedReps = plannedSets.reduce((sum, set) => sum + set.reps, 0);
  const actualReps = actualSets.reduce((sum, set) => sum + set.reps, 0);
  const completionPercent = plannedReps > 0 ? (actualReps / plannedReps) * 100 : 0;
  const allPlanWeightAndReps = actualSets.length >= plannedSets.length
    && plannedSets.every((planned, index) => {
      const actual = actualSets[index];
      const targetWeight = planned.weightKg ?? currentWeightKg;
      return Boolean(actual && actual.weightKg >= targetWeight && actual.reps >= planned.reps);
    });
  const step = exerciseId.includes('curl') ? 0.5 : 2.5;
  const increase = exerciseId.includes('curl') ? 1 : 2.5;

  if (allPlanWeightAndReps && completionPercent >= 100) {
    const nextSuccesses = consecutiveSuccesses + 1;
    if (nextSuccesses >= 2 && !phaseProtected) {
      return {
        status: 'GREEN',
        nextWeightKg: roundToStep(currentWeightKg + increase, step),
        correctionText: 'Вага поступово збільшена після двох успішних аналогічних тренувань.',
        consecutiveSuccessDelta: 1,
        completionPercent,
      };
    }
    return {
      status: 'GREEN',
      nextWeightKg: currentWeightKg,
      correctionText: nextSuccesses === 1
        ? 'Вага збережена: це перший успішний аналогічний результат.'
        : 'Виконання успішне; вага збережена.',
      consecutiveSuccessDelta: 1,
      completionPercent,
    };
  }

  if (completionPercent >= 90) {
    return {
      status: 'YELLOW',
      nextWeightKg: phaseProtected
        ? currentWeightKg
        : roundToStep(yellowWeight(plannedSets, actualSets, currentWeightKg), step),
      correctionText: 'Майже повне виконання: вага наступного аналогічного тренування не збільшена.',
      consecutiveSuccessDelta: 0,
      completionPercent,
    };
  }

  if (completionPercent >= 80) {
    const next = phaseProtected
      ? currentWeightKg
      : roundToStep(currentWeightKg * 0.975, step);
    return {
      status: 'ORANGE',
      nextWeightKg: next,
      correctionText: consecutiveFailures >= 1
        ? 'Виконано 80–89%: наступну вагу знижено приблизно на 2,5%. Це друге недовиконання поспіль — скоротити обсяг і розглянути позапланове розвантаження.'
        : 'Виконано 80–89%: наступну вагу знижено приблизно на 2,5%.',
      consecutiveSuccessDelta: -1,
      completionPercent,
    };
  }

  const next = phaseProtected
    ? currentWeightKg
    : roundToStep(currentWeightKg * 0.95, step);
  return {
    status: 'RED',
    nextWeightKg: next,
    correctionText: consecutiveFailures >= 1
      ? 'Виконано менше 80%: наступну вагу знижено приблизно на 5% та за потреби скоротити один робочий підхід. Це друге недовиконання поспіль — розглянути позапланове розвантаження.'
      : 'Виконано менше 80%: наступну вагу знижено приблизно на 5%; за потреби скоротити один робочий підхід.',
    consecutiveSuccessDelta: -1,
    completionPercent,
  };
}

export interface TmAdjustmentResult {
  newTmKg: number;
  deltaKg: number;
  reason: string | null;
}

/**
 * Обчислює негайний перерахунок TM після завершеної сесії, щоб наступний день
 * автоматично підлаштувався під фактичні кілограми та повторення.
 */
export function calculateTmAdjustment(input: {
  exerciseId: string;
  currentTmKg: number;
  status: AdaptiveStatus;
  plannedSets: PlannedSetInput[];
  actualSets: ActualSetInput[];
  consecutiveExerciseGreensAfterThis: number;
  phaseProtected: boolean;
}): TmAdjustmentResult {
  const {
    exerciseId,
    currentTmKg,
    status,
    plannedSets,
    actualSets,
    consecutiveExerciseGreensAfterThis,
    phaseProtected,
  } = input;

  if (actualSets.length === 0 || plannedSets.length === 0 || status === 'NEEDS_REVIEW') {
    return { newTmKg: currentTmKg, deltaKg: 0, reason: null };
  }

  const isCurl = exerciseId.includes('curl');
  const step = isCurl ? 0.5 : 2.5;
  const weeklyBump = isCurl ? 1.5 : 2.5;
  const minTm = isCurl ? 15 : 40;
  const maxDrop = Math.max(step, roundToStep(currentTmKg * 0.1, step));

  const plannedWeights = plannedSets
    .map((s) => s.weightKg)
    .filter((w): w is number => typeof w === 'number' && Number.isFinite(w) && w > 0);
  const actualWeights = actualSets
    .map((s) => s.weightKg)
    .filter((w) => Number.isFinite(w) && w > 0);
  const plannedAvg = plannedWeights.length > 0
    ? plannedWeights.reduce((a, b) => a + b, 0) / plannedWeights.length
    : 0;
  const actualAvg = actualWeights.length > 0
    ? actualWeights.reduce((a, b) => a + b, 0) / actualWeights.length
    : 0;

  if (status === 'GREEN') {
    if (phaseProtected) {
      return { newTmKg: currentTmKg, deltaKg: 0, reason: null };
    }
    const surplus = actualAvg - plannedAvg;
    const surplusThreshold = isCurl ? 2 : 5;
    if (surplus >= surplusThreshold) {
      const bump = Math.max(weeklyBump, roundToStep(surplus * 0.5, step));
      const newTmKg = Math.round((currentTmKg + bump) * 10) / 10;
      return { newTmKg, deltaKg: bump, reason: 'фактична вага вища за план' };
    }
    if (consecutiveExerciseGreensAfterThis > 0 && consecutiveExerciseGreensAfterThis % 2 === 0) {
      const newTmKg = Math.round((currentTmKg + weeklyBump) * 10) / 10;
      return { newTmKg, deltaKg: weeklyBump, reason: '2 успішні сесії поспіль' };
    }
    return { newTmKg: currentTmKg, deltaKg: 0, reason: null };
  }

  // Нижча фактична вага або менше повторень -> негайний перерахунок наступного дня
  if (status === 'YELLOW') {
    const deficit = plannedAvg - actualAvg;
    if (deficit >= step) {
      const drop = Math.min(maxDrop, Math.max(step, roundToStep(deficit, step)));
      const newTmKg = Math.max(minTm, Math.round((currentTmKg - drop) * 10) / 10);
      return { newTmKg, deltaKg: -(currentTmKg - newTmKg), reason: 'виконано з меншою вагою' };
    }
    return { newTmKg: currentTmKg, deltaKg: 0, reason: null };
  }

  if (status === 'ORANGE') {
    const pctDrop = Math.max(isCurl ? 1 : 2.5, roundToStep(currentTmKg * 0.025, step));
    const weightDeficit = plannedAvg > actualAvg ? roundToStep(plannedAvg - actualAvg, step) : 0;
    const drop = Math.min(maxDrop, Math.max(pctDrop, weightDeficit));
    const newTmKg = Math.max(minTm, Math.round((currentTmKg - drop) * 10) / 10);
    return { newTmKg, deltaKg: -(currentTmKg - newTmKg), reason: 'виконано 80–89% плану' };
  }

  // RED (< 80%)
  const pctDrop = Math.max(isCurl ? 1.5 : 5, roundToStep(currentTmKg * 0.05, step));
  const weightDeficit = plannedAvg > actualAvg ? roundToStep(plannedAvg - actualAvg, step) : 0;
  const drop = Math.min(maxDrop, Math.max(pctDrop, weightDeficit));
  const newTmKg = Math.max(minTm, Math.round((currentTmKg - drop) * 10) / 10);
  return { newTmKg, deltaKg: -(currentTmKg - newTmKg), reason: 'виконано менше 80% плану' };
}
