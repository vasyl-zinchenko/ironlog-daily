import type { AthleteTrainingMaximums } from './preparationProgram';

const BASE_PRE_COMP_WEEKS = 19;
const BASE_WORKING_WEEKS = new Set([1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15]);
const MAX_EXTRA_WEEKS = 16;

/**
 * Повертає шаблонний номер тижня (1..19) для відображуваного тижня `displayWeek`
 * у динамічному циклі довжиною `totalPreCompWeeks` тижнів перед Днем цілі.
 *
 * - Тижні 1..15 відповідають базовим тижням 1..15.
 * - Додаткові тижні (16 .. totalPreCompWeeks - 4) — додаткові робочі кола (шаблони 13/14/15, кожен 4-й — розвантаження 12).
 * - Останні 4 тижні перед проходкою завжди 16 (контроль/розвантаження), 17–19 (підведення).
 */
export function resolveTemplateWeek(
  displayWeek: number,
  totalPreCompWeeks: number,
): number {
  const safeTotal = Math.max(BASE_PRE_COMP_WEEKS, Math.trunc(totalPreCompWeeks));
  if (displayWeek > safeTotal) return 20;

  const extraWeeks = safeTotal - BASE_PRE_COMP_WEEKS;
  if (extraWeeks === 0) {
    return Math.max(1, Math.min(19, displayWeek));
  }

  if (displayWeek <= 15) return displayWeek;

  const taperStart = safeTotal - 3; // відповідає тижню 16 (контроль)
  if (displayWeek >= taperStart) {
    return 16 + (displayWeek - taperStart); // 16, 17, 18, 19
  }

  // Додаткові робочі тижні між 15-м і 16-м
  const extraIdx = displayWeek - 16; // 0, 1, 2, ...
  if ((extraIdx + 1) % 4 === 0) {
    return 12; // легкий розвантажувальний тиждень кожні 4 додаткові тижні
  }
  const workingTemplates = [13, 14, 15];
  return workingTemplates[extraIdx % workingTemplates.length];
}

export function isWorkingDisplayWeek(
  displayWeek: number,
  totalPreCompWeeks: number,
): boolean {
  if (displayWeek > totalPreCompWeeks) return false;
  return BASE_WORKING_WEEKS.has(resolveTemplateWeek(displayWeek, totalPreCompWeeks));
}

/**
 * Обчислює, скільки додаткових робочих тижнів (кіл) потрібно додати до базового
 * 19-тижневого циклу, щоб дійти від поточного TM до цілі безпечним кроком (+2.5 кг/тиж).
 */
export function computeExtraWeeksForGoal(params: {
  currentTmKg: number;
  goalKg: number | null | undefined;
  currentDisplayWeek: number;
  stepPerWorkingWeek?: number;
  peakAllowanceKg?: number;
}): number {
  const {
    currentTmKg,
    goalKg,
    currentDisplayWeek,
    stepPerWorkingWeek = 2.5,
    peakAllowanceKg = 2.5,
  } = params;

  if (!goalKg || !Number.isFinite(goalKg) || goalKg <= currentTmKg) {
    return 0;
  }

  const gapKg = Math.max(0, goalKg - currentTmKg - peakAllowanceKg);
  const neededWorkingWeeks = Math.ceil(gapKg / stepPerWorkingWeek);

  // Скільки робочих тижнів лишається у базовому 19-тижневому циклі від поточного тижня
  let baseRemainingWorking = 0;
  for (let w = Math.max(1, currentDisplayWeek); w <= BASE_PRE_COMP_WEEKS; w += 1) {
    if (BASE_WORKING_WEEKS.has(w)) baseRemainingWorking += 1;
  }

  if (neededWorkingWeeks <= baseRemainingWorking) {
    return 0;
  }

  const deficitWorking = neededWorkingWeeks - baseRemainingWorking;
  // Кожні 3 додаткові робочі тижні додається 1 розвантажувальний тиждень
  const extraWithDeloads = deficitWorking + Math.floor((deficitWorking - 1) / 3);
  return Math.min(MAX_EXTRA_WEEKS, Math.max(0, extraWithDeloads));
}

/**
 * Прогнозує TM на цільовий тиждень `targetDisplayWeek` у динамічному циклі,
 * плавно підводячи ваги від `currentTm` до `goalTargets` на фінальному тижні.
 */
export function projectDynamicTmForWeek(
  currentTm: AthleteTrainingMaximums,
  currentDisplayWeek: number,
  targetDisplayWeek: number,
  totalPreCompWeeks: number,
  benchStepPerWeek = 2.5,
  curlStepPerWeek = 1.5,
  goalTargets?: { benchGoalKg?: number | null; curlGoalKg?: number | null },
): AthleteTrainingMaximums {
  if (targetDisplayWeek <= currentDisplayWeek) return currentTm;

  let workingBetween = 0;
  let totalRemainingWorking = 0;
  for (let w = Math.max(1, currentDisplayWeek); w <= totalPreCompWeeks; w += 1) {
    if (isWorkingDisplayWeek(w, totalPreCompWeeks)) {
      totalRemainingWorking += 1;
      if (w < targetDisplayWeek) {
        workingBetween += 1;
      }
    }
  }

  const isGoalWeek = targetDisplayWeek > totalPreCompWeeks;

  let benchPressKg = currentTm.benchPressKg + workingBetween * benchStepPerWeek;
  const benchGoal = goalTargets?.benchGoalKg;
  if (benchGoal && benchGoal > currentTm.benchPressKg) {
    if (isGoalWeek || totalRemainingWorking === 0) {
      benchPressKg = benchGoal;
    } else {
      const ratio = workingBetween / totalRemainingWorking;
      benchPressKg = currentTm.benchPressKg + (benchGoal - currentTm.benchPressKg) * ratio;
    }
  }

  let strictCurlKg = currentTm.strictCurlKg + workingBetween * curlStepPerWeek;
  const curlGoal = goalTargets?.curlGoalKg;
  if (curlGoal && curlGoal > currentTm.strictCurlKg) {
    if (isGoalWeek || totalRemainingWorking === 0) {
      strictCurlKg = curlGoal;
    } else {
      const ratio = workingBetween / totalRemainingWorking;
      strictCurlKg = currentTm.strictCurlKg + (curlGoal - currentTm.strictCurlKg) * ratio;
    }
  }

  return {
    benchPressKg: Math.round(benchPressKg * 10) / 10,
    strictCurlKg: Math.round(strictCurlKg * 10) / 10,
  };
}
