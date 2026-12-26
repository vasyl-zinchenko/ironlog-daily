export type RankCode = '3p' | '2p' | '1p' | 'kms' | 'ms';

export interface RankStep {
  code: RankCode;
  label: string;
  shortLabel: string;
}

export const RANK_STEPS: RankStep[] = [
  { code: '3p', label: '3 розряд', shortLabel: '3 р.' },
  { code: '2p', label: '2 розряд', shortLabel: '2 р.' },
  { code: '1p', label: '1 розряд', shortLabel: '1 р.' },
  { code: 'kms', label: 'КМС', shortLabel: 'КМС' },
  { code: 'ms', label: 'МС', shortLabel: 'МС' },
];

export interface AwpcWeightClassRow {
  id: string;
  label: string;
  maxBodyweightKg: number | null; // null = понад 140 кг
  norms: Record<RankCode, number>;
}

/**
 * AWPC RAW (без екіпірування, допінг-контроль) — Чоловіки, Жим лежачи (кг).
 */
export const AWPC_RAW_BENCH_NORMS: AwpcWeightClassRow[] = [
  { id: '52', label: 'до 52 кг', maxBodyweightKg: 52, norms: { '3p': 57.5, '2p': 65, '1p': 72.5, kms: 80, ms: 90 } },
  { id: '56', label: 'до 56 кг', maxBodyweightKg: 56, norms: { '3p': 67.5, '2p': 75, '1p': 82.5, kms: 90, ms: 100 } },
  { id: '60', label: 'до 60 кг', maxBodyweightKg: 60, norms: { '3p': 75, '2p': 80, '1p': 90, kms: 97.5, ms: 112.5 } },
  { id: '67.5', label: 'до 67.5 кг', maxBodyweightKg: 67.5, norms: { '3p': 85, '2p': 90, '1p': 100, kms: 115, ms: 125 } },
  { id: '75', label: 'до 75 кг', maxBodyweightKg: 75, norms: { '3p': 92.5, '2p': 100, '1p': 112.5, kms: 125, ms: 137.5 } },
  { id: '82.5', label: 'до 82.5 кг', maxBodyweightKg: 82.5, norms: { '3p': 100, '2p': 110, '1p': 120, kms: 135, ms: 150 } },
  { id: '90', label: 'до 90 кг', maxBodyweightKg: 90, norms: { '3p': 110, '2p': 122.5, '1p': 132.5, kms: 145, ms: 160 } },
  { id: '100', label: 'до 100 кг', maxBodyweightKg: 100, norms: { '3p': 117.5, '2p': 127.5, '1p': 140, kms: 152.5, ms: 167.5 } },
  { id: '110', label: 'до 110 кг', maxBodyweightKg: 110, norms: { '3p': 125, '2p': 135, '1p': 145, kms: 157.5, ms: 175 } },
  { id: '125', label: 'до 125 кг', maxBodyweightKg: 125, norms: { '3p': 130, '2p': 140, '1p': 150, kms: 165, ms: 182.5 } },
  { id: '140', label: 'до 140 кг', maxBodyweightKg: 140, norms: { '3p': 140, '2p': 150, '1p': 160, kms: 172.5, ms: 190 } },
  { id: '140+', label: 'понад 140 кг', maxBodyweightKg: null, norms: { '3p': 147.5, '2p': 157.5, '1p': 167.5, kms: 177.5, ms: 195 } },
];

/**
 * AWPC RAW (допінг-контроль) — Чоловіки, Суворий підйом штанги на біцепс (кг).
 */
export const AWPC_RAW_CURL_NORMS: AwpcWeightClassRow[] = [
  { id: '52', label: 'до 52 кг', maxBodyweightKg: 52, norms: { '3p': 22.5, '2p': 27.5, '1p': 32.5, kms: 37.5, ms: 42.5 } },
  { id: '56', label: 'до 56 кг', maxBodyweightKg: 56, norms: { '3p': 25, '2p': 30, '1p': 35, kms: 40, ms: 45 } },
  { id: '60', label: 'до 60 кг', maxBodyweightKg: 60, norms: { '3p': 27.5, '2p': 32.5, '1p': 37.5, kms: 42.5, ms: 47.5 } },
  { id: '67.5', label: 'до 67.5 кг', maxBodyweightKg: 67.5, norms: { '3p': 30, '2p': 35, '1p': 40, kms: 47.5, ms: 52.5 } },
  { id: '75', label: 'до 75 кг', maxBodyweightKg: 75, norms: { '3p': 32.5, '2p': 37.5, '1p': 45, kms: 52.5, ms: 57.5 } },
  { id: '82.5', label: 'до 82.5 кг', maxBodyweightKg: 82.5, norms: { '3p': 35, '2p': 42.5, '1p': 47.5, kms: 55, ms: 62.5 } },
  { id: '90', label: 'до 90 кг', maxBodyweightKg: 90, norms: { '3p': 37.5, '2p': 45, '1p': 52.5, kms: 60, ms: 67.5 } },
  { id: '100', label: 'до 100 кг', maxBodyweightKg: 100, norms: { '3p': 40, '2p': 47.5, '1p': 57.5, kms: 67.5, ms: 75 } },
  { id: '110', label: 'до 110 кг', maxBodyweightKg: 110, norms: { '3p': 42.5, '2p': 52.5, '1p': 62.5, kms: 72.5, ms: 80 } },
  { id: '125', label: 'до 125 кг', maxBodyweightKg: 125, norms: { '3p': 45, '2p': 55, '1p': 65, kms: 75, ms: 85 } },
  { id: '140', label: 'до 140 кг', maxBodyweightKg: 140, norms: { '3p': 47.5, '2p': 57.5, '1p': 70, kms: 80, ms: 90 } },
  { id: '140+', label: 'понад 140 кг', maxBodyweightKg: null, norms: { '3p': 50, '2p': 60, '1p': 72.5, kms: 85, ms: 95 } },
];

export function resolveAwpcWeightClass(
  bodyweightKg: number,
  table: AwpcWeightClassRow[],
): AwpcWeightClassRow {
  const safeBw = Number.isFinite(bodyweightKg) && bodyweightKg > 0 ? bodyweightKg : 82;
  for (const row of table) {
    if (row.maxBodyweightKg === null || safeBw <= row.maxBodyweightKg) {
      return row;
    }
  }
  return table[table.length - 1];
}

export interface RankEvaluation {
  achievedRank: RankStep | null;
  nextRank: RankStep | null;
  nextTargetValue: number | null;
  remainingToNext: number | null;
  norms: Record<RankCode, number>;
}

export function evaluateRankByTable(
  currentValue: number,
  norms: Record<RankCode, number>,
): RankEvaluation {
  let achievedRank: RankStep | null = null;
  let nextRank: RankStep | null = null;

  for (const step of RANK_STEPS) {
    if (currentValue >= norms[step.code]) {
      achievedRank = step;
    } else if (!nextRank) {
      nextRank = step;
    }
  }

  const nextTargetValue = nextRank ? norms[nextRank.code] : null;
  const remainingToNext = nextTargetValue !== null
    ? Math.max(0, Math.round((nextTargetValue - currentValue) * 10) / 10)
    : null;

  return {
    achievedRank,
    nextRank,
    nextTargetValue,
    remainingToNext,
    norms,
  };
}

/**
 * Багатоповторний жим (ФБЖУ) — коефіцієнти Індексу Атлетизму (ІА) для фіксованої штанги 55 / 75 / 100 кг.
 * Необхідні повторення = ceil((ІА * власна_вага) / вага_штанги).
 */
export interface MultiRepNomination {
  barWeightKg: 55 | 75 | 100;
  iaNorms: Record<RankCode, number>;
}

export const MULTIREP_NOMINATIONS: MultiRepNomination[] = [
  { barWeightKg: 55, iaNorms: { '3p': 24, '2p': 32, '1p': 40, kms: 50, ms: 60 } },
  { barWeightKg: 75, iaNorms: { '3p': 20, '2p': 26, '1p': 32, kms: 39, ms: 50 } },
  { barWeightKg: 100, iaNorms: { '3p': 14, '2p': 18, '1p': 22, kms: 26, ms: 34 } },
];

export interface MultiRepAnalysisItem {
  barWeightKg: 55 | 75 | 100;
  predictedReps: number;
  effectiveReps: number;
  athleticismIndex: number;
  requiredRepsByRank: Record<RankCode, number>;
  achievedRank: RankStep | null;
  nextRank: RankStep | null;
  nextTargetReps: number | null;
  remainingReps: number | null;
}

/**
 * Орієнтовна кількість повторень на штанзі `barWeightKg` від поточного 1RM (зворотна формула Еплі).
 */
export function estimateRepsForBarWeight(benchOneRmKg: number, barWeightKg: number): number {
  if (!Number.isFinite(benchOneRmKg) || benchOneRmKg <= 0 || barWeightKg <= 0) return 0;
  if (benchOneRmKg < barWeightKg) return 0;
  if (benchOneRmKg === barWeightKg) return 1;
  return Math.max(1, Math.floor(30 * (benchOneRmKg / barWeightKg - 1)));
}

export function evaluateMultiRepBench(
  benchOneRmKg: number,
  bodyweightKg: number,
  customReps?: Partial<Record<55 | 75 | 100, number>>,
): MultiRepAnalysisItem[] {
  const safeBw = Number.isFinite(bodyweightKg) && bodyweightKg > 0 ? bodyweightKg : 82;

  return MULTIREP_NOMINATIONS.map((nom) => {
    const predictedReps = estimateRepsForBarWeight(benchOneRmKg, nom.barWeightKg);
    const saved = customReps?.[nom.barWeightKg];
    const effectiveReps = typeof saved === 'number' && Number.isFinite(saved) && saved >= 0
      ? Math.max(saved, predictedReps)
      : predictedReps;
    const athleticismIndex = Math.round(((nom.barWeightKg * effectiveReps) / safeBw) * 10) / 10;

    const requiredRepsByRank: Record<RankCode, number> = {
      '3p': Math.ceil((nom.iaNorms['3p'] * safeBw) / nom.barWeightKg),
      '2p': Math.ceil((nom.iaNorms['2p'] * safeBw) / nom.barWeightKg),
      '1p': Math.ceil((nom.iaNorms['1p'] * safeBw) / nom.barWeightKg),
      kms: Math.ceil((nom.iaNorms.kms * safeBw) / nom.barWeightKg),
      ms: Math.ceil((nom.iaNorms.ms * safeBw) / nom.barWeightKg),
    };

    const evaluation = evaluateRankByTable(effectiveReps, requiredRepsByRank);

    return {
      barWeightKg: nom.barWeightKg,
      predictedReps,
      effectiveReps,
      athleticismIndex,
      requiredRepsByRank,
      achievedRank: evaluation.achievedRank,
      nextRank: evaluation.nextRank,
      nextTargetReps: evaluation.nextTargetValue,
      remainingReps: evaluation.remainingToNext !== null ? Math.ceil(evaluation.remainingToNext) : null,
    };
  });
}
