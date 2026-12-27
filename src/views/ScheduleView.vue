<script lang="ts">
import type { AthleteId, TrainingWorkout } from '../types/workout';
import type { AthleteTrainingMaximums } from '../data/preparationProgram';

const WORKING_WEEKS = [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15];

export function projectTmForWeek(
  currentTm: AthleteTrainingMaximums,
  currentWeek: number,
  targetWeek: number,
  benchStepPerWeek = 2.5,
  curlStepPerWeek = 1.5,
  goalTargets?: { benchGoalKg?: number | null; curlGoalKg?: number | null },
): AthleteTrainingMaximums {
  if (targetWeek <= currentWeek) return currentTm;
  const workingWeeksBetween = WORKING_WEEKS.filter(
    (w) => w >= currentWeek && w < targetWeek,
  ).length;
  const totalRemainingWorkingWeeks = WORKING_WEEKS.filter(
    (w) => w >= currentWeek,
  ).length;

  let benchPressKg = currentTm.benchPressKg + workingWeeksBetween * benchStepPerWeek;
  const benchGoal = goalTargets?.benchGoalKg;
  if (benchGoal && benchGoal > currentTm.benchPressKg) {
    if (targetWeek >= 20 || totalRemainingWorkingWeeks === 0) {
      benchPressKg = benchGoal;
    } else {
      const ratio = workingWeeksBetween / totalRemainingWorkingWeeks;
      benchPressKg = currentTm.benchPressKg + (benchGoal - currentTm.benchPressKg) * ratio;
    }
  }

  let strictCurlKg = currentTm.strictCurlKg + workingWeeksBetween * curlStepPerWeek;
  const curlGoal = goalTargets?.curlGoalKg;
  if (curlGoal && curlGoal > currentTm.strictCurlKg) {
    if (targetWeek >= 20 || totalRemainingWorkingWeeks === 0) {
      strictCurlKg = curlGoal;
    } else {
      const ratio = workingWeeksBetween / totalRemainingWorkingWeeks;
      strictCurlKg = currentTm.strictCurlKg + (curlGoal - currentTm.strictCurlKg) * ratio;
    }
  }

  return {
    benchPressKg: Math.round(benchPressKg * 10) / 10,
    strictCurlKg: Math.round(strictCurlKg * 10) / 10,
  };
}

export interface ScheduleExerciseSummary {
  name: string;
  scheme: string;
  highlight?: 'bench' | 'curl';
}

export interface ScheduleDayItem {
  sequenceNumber: number;
  weekNumber: number;
  title: string;
  emphasis: string;
  exercises: ScheduleExerciseSummary[];
  isDeloadControl?: boolean;
  isPeak?: boolean;
  isGoalDay: boolean;
}

export function buildScheduleExercises(
  workout: TrainingWorkout,
  athleteId: AthleteId,
  options: { highlightCurl?: boolean } = {},
): ScheduleExerciseSummary[] {
  return workout.exercises.map((exercise) => {
    const prescription = workout.exercisePrescriptions[exercise.id];
    const highlight: 'bench' | 'curl' | undefined =
      exercise.id === 'bench_press_paused'
        ? 'bench'
        : exercise.id === 'strict_barbell_curl' && options.highlightCurl
          ? 'curl'
          : undefined;
    if (!prescription || prescription.sets.length === 0) {
      return { name: exercise.name, scheme: `${exercise.sets}×${exercise.reps}`, highlight };
    }

    const unitSuffix = prescription.loadUnit === 'per_dumbbell' ? ' кг/г' : ' кг';
    const groups: { count: number; reps: string; load?: number }[] = [];
    for (const set of prescription.sets) {
      const reps = set.athleteReps?.[athleteId] ?? set.reps;
      const load = set.athleteLoads?.[athleteId] ?? set.sharedLoadKg;
      const last = groups[groups.length - 1];
      if (last && last.reps === reps && last.load === load) {
        last.count += 1;
      } else {
        groups.push({ count: 1, reps, load });
      }
    }

    const scheme = groups
      .map(({ count, reps, load }) =>
        load !== undefined ? `${count}×${reps} • ${load}${unitSuffix}` : `${count}×${reps}`,
      )
      .join(' + ');

    return { name: exercise.name, scheme, highlight };
  });
}
</script>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue';
import { ArrowUp, Flag, MapPin, CheckCircle2 } from 'lucide-vue-next';

const props = defineProps<{
  athleteLabel: string;
  macrocycle: number;
  currentSequenceNumber: number;
  totalSessions: number;
  goalSummaryText: string;
  days: ScheduleDayItem[];
  showAthleteSwitch?: boolean;
  selectedAthleteId?: AthleteId;
}>();

const emit = defineEmits<{
  (event: 'back'): void;
  (event: 'select-athlete', athleteId: AthleteId): void;
}>();

const daysRemaining = computed(() =>
  Math.max(0, props.totalSessions - props.currentSequenceNumber),
);

const progressPercent = computed(() => {
  if (props.totalSessions <= 1) return 100;
  return Math.min(100, Math.round(((props.currentSequenceNumber - 1) / (props.totalSessions - 1)) * 100));
});

const showScrollTop = ref(false);

function handleScroll() {
  showScrollTop.value = window.scrollY > 280;
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function scrollToCurrent() {
  const el = document.getElementById(`schedule-day-${props.currentSequenceNumber}`);
  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

onMounted(async () => {
  window.addEventListener('scroll', handleScroll, { passive: true });
  handleScroll();
  await nextTick();
  scrollToCurrent();
});

onUnmounted(() => {
  window.removeEventListener('scroll', handleScroll);
});
</script>

<template>
  <main class="schedule-page">
    <header class="schedule-header">
      <button type="button" class="back-btn" @click="emit('back')">← До тренування</button>
      <div class="header-title-wrap">
        <h1>План днів • Цикл {{ macrocycle }}</h1>
        <span class="athlete-sub">{{ athleteLabel }}</span>
      </div>
      <button type="button" class="jump-btn" @click="scrollToCurrent">
        <MapPin :size="14" /> Зараз
      </button>
    </header>

    <section class="schedule-summary" aria-label="Стан до дня цілі">
      <div v-if="showAthleteSwitch" class="athlete-switch" aria-label="Перемикач спортсмена">
        <button
          type="button"
          :class="{ active: selectedAthleteId === 'athlete_1' }"
          @click="emit('select-athlete', 'athlete_1')"
        >
          Василь
        </button>
        <button
          type="button"
          :class="{ active: selectedAthleteId === 'athlete_2' }"
          @click="emit('select-athlete', 'athlete_2')"
        >
          Роман
        </button>
      </div>

      <div class="summary-row">
        <div>
          <span class="summary-label">ПОТОЧНИЙ ДЕНЬ</span>
          <strong>Тренування {{ String(currentSequenceNumber).padStart(2, '0') }} із {{ totalSessions }}</strong>
        </div>
        <div class="summary-right">
          <span class="summary-label">ДО ДНЯ ЦІЛІ</span>
          <strong class="remaining-val">
            {{ daysRemaining === 0 ? 'Сьогодні проходка!' : `Ще ${daysRemaining} тр.` }}
          </strong>
        </div>
      </div>

      <progress
        class="cycle-progress"
        :value="progressPercent"
        max="100"
        :aria-label="`Прогрес циклу ${progressPercent}%`"
      />

      <p class="goal-line">
        <Flag :size="14" class="goal-flag" />
        <span>{{ goalSummaryText }}</span>
      </p>
    </section>

    <section class="days-list" aria-label="Список тренувальних днів циклу">
      <article
        v-for="day in days"
        :id="`schedule-day-${day.sequenceNumber}`"
        :key="day.sequenceNumber"
        class="day-row"
        :class="{
          'is-completed': day.sequenceNumber < currentSequenceNumber,
          'is-current': day.sequenceNumber === currentSequenceNumber,
          'is-goal': day.isGoalDay,
        }"
      >
        <div class="day-top">
          <div class="day-num-col">
            <span class="day-num">{{ String(day.sequenceNumber).padStart(2, '0') }}</span>
            <span class="day-week">Т{{ day.weekNumber }}</span>
          </div>

          <div class="day-main">
            <strong class="day-title">{{ day.title }}</strong>
            <span class="day-emphasis">{{ day.emphasis }}</span>
          </div>

          <div class="day-badges">
            <span v-if="day.sequenceNumber === currentSequenceNumber" class="badge badge-current">
              <MapPin :size="12" /> ВИ ЗАРАЗ ТУТ
            </span>
            <span v-else-if="day.sequenceNumber < currentSequenceNumber" class="badge badge-done">
              <CheckCircle2 :size="12" /> Пройдено
            </span>
            <span v-if="day.isGoalDay" class="badge badge-goal">
              <Flag :size="12" /> ДЕНЬ ЦІЛІ
            </span>
            <span v-else-if="day.isDeloadControl" class="badge badge-control">
              Контроль
            </span>
            <span v-else-if="day.isPeak" class="badge badge-peak">
              Пік
            </span>
          </div>
        </div>

        <ul v-if="day.exercises.length > 0" class="day-exercises">
          <li
            v-for="(ex, idx) in day.exercises"
            :key="idx"
            :class="{
              'ex-bench': ex.highlight === 'bench',
              'ex-curl': ex.highlight === 'curl',
            }"
          >
            <span class="ex-name">{{ ex.name }}</span>
            <strong class="ex-scheme">{{ ex.scheme }}</strong>
          </li>
        </ul>
      </article>
    </section>

    <transition name="fade">
      <button
        v-if="showScrollTop"
        type="button"
        class="scroll-top-fab"
        aria-label="Повернутися на початок списку"
        @click="scrollToTop"
      >
        <ArrowUp :size="16" />
        <span>На початок</span>
      </button>
    </transition>
  </main>
</template>

<style scoped>
.schedule-page {
  min-height: 100vh;
  padding: 16px 16px 40px;
  background: var(--stage-surface);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.schedule-header {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px;
  background: var(--app-surface);
  border: 1px solid var(--border-accent);
  border-radius: 16px;
  box-shadow: var(--shadow-sm);
}

.header-title-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.schedule-header h1 {
  margin: 0;
  font-size: 1rem;
  font-weight: 800;
  color: var(--text-strong);
}

.athlete-sub {
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--accent-text);
}

.back-btn,
.jump-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 7px 11px;
  border: 1px solid var(--border-accent);
  border-radius: 999px;
  background: var(--accent-surface);
  color: var(--accent-text);
  font-size: 0.78rem;
  font-weight: 800;
  cursor: pointer;
}

.schedule-summary {
  padding: 14px;
  background: var(--card-bg);
  border: 1px solid var(--border-accent);
  border-radius: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-shadow: var(--shadow-sm);
}

.athlete-switch {
  display: flex;
  gap: 6px;
}

.athlete-switch button {
  flex: 1;
  padding: 7px 12px;
  border: 1px solid var(--border-accent);
  border-radius: 999px;
  background: var(--accent-surface);
  color: var(--accent-text);
  font-size: 0.8rem;
  font-weight: 800;
  cursor: pointer;
}

.athlete-switch button.active {
  background: var(--button-active-surface);
  color: var(--button-active-text);
  border-color: var(--button-active-border);
}

.summary-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 12px;
}

.summary-right {
  text-align: right;
}

.summary-label {
  display: block;
  font-size: 0.65rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: var(--text-muted);
}

.summary-row strong {
  font-size: 0.92rem;
  color: var(--text-strong);
}

.remaining-val {
  color: var(--accent);
}

.cycle-progress {
  width: 100%;
  height: 8px;
  accent-color: var(--accent);
}

.goal-line {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.78rem;
  font-weight: 700;
  color: var(--text-secondary);
}

.goal-flag {
  color: #d97706;
  flex-shrink: 0;
}

.days-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.day-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  background: var(--card-bg);
  border: 1px solid var(--border-subtle);
  border-radius: 14px;
  transition: border-color 0.18s ease, background 0.18s ease;
}

.day-top {
  display: flex;
  align-items: center;
  gap: 10px;
}

.day-row.is-completed {
  opacity: 0.78;
  background: var(--day-done-bg);
  border-color: var(--day-done-border);
}

.day-row.is-current {
  opacity: 1;
  background: var(--day-current-bg);
  border: 2px solid var(--day-current-border);
  box-shadow: 0 6px 20px rgba(2, 132, 199, 0.2);
}

.day-row.is-goal {
  opacity: 1;
  background: var(--day-goal-bg);
  border: 2px solid var(--day-goal-border);
  box-shadow: 0 6px 20px rgba(245, 158, 11, 0.2);
}

.day-num-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 40px;
  padding: 5px 6px;
  border-radius: 10px;
  background: var(--accent-surface);
  border: 1px solid var(--border-accent);
  flex-shrink: 0;
}

.day-row.is-current .day-num-col {
  background: #0284c7;
  border-color: #0284c7;
  color: #ffffff;
}

.day-row.is-goal .day-num-col {
  background: #d97706;
  border-color: #d97706;
  color: #ffffff;
}

.day-num {
  font-size: 0.88rem;
  font-weight: 900;
  line-height: 1.1;
}

.day-week {
  font-size: 0.64rem;
  font-weight: 700;
  opacity: 0.85;
}

.day-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.day-title {
  font-size: 0.86rem;
  font-weight: 700;
  color: var(--text-strong);
  line-height: 1.25;
}

.day-emphasis {
  font-size: 0.72rem;
  color: var(--text-muted);
  line-height: 1.3;
}

.day-badges {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
  flex-shrink: 0;
}

.badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 999px;
  font-size: 0.66rem;
  font-weight: 800;
  white-space: nowrap;
}

.badge-current {
  background: #0284c7;
  color: #ffffff;
}

.badge-done {
  background: var(--day-done-badge-bg);
  color: var(--day-done-badge-text);
}

.badge-goal {
  background: #d97706;
  color: #ffffff;
}

.badge-control {
  background: var(--accent-surface);
  color: var(--accent-text);
  border: 1px solid var(--border-accent);
}

.badge-peak {
  background: rgba(239, 68, 68, 0.16);
  color: #f87171;
}

.day-exercises {
  list-style: none;
  margin: 0;
  padding: 8px 0 0;
  border-top: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.day-exercises li {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 2px 4px;
  font-size: 0.74rem;
  color: var(--text-secondary);
  line-height: 1.3;
  border-radius: 8px;
}

.day-exercises li.ex-bench {
  padding: 7px 10px;
  background: var(--hl-bench-bg);
  border: 1px solid var(--hl-bench-ring);
  border-left: 4px solid var(--hl-bench-border);
  color: var(--hl-bench-text);
  font-weight: 700;
}

.day-exercises li.ex-bench .ex-scheme {
  color: var(--hl-bench-scheme);
  font-size: 0.8rem;
}

.day-exercises li.ex-curl {
  padding: 7px 10px;
  background: var(--hl-curl-bg);
  border: 1px solid var(--hl-curl-ring);
  border-left: 4px solid var(--hl-curl-border);
  color: var(--hl-curl-text);
  font-weight: 700;
}

.day-exercises li.ex-curl .ex-scheme {
  color: var(--hl-curl-scheme);
  font-size: 0.8rem;
}

.ex-name {
  min-width: 0;
}

.ex-scheme {
  flex-shrink: 0;
  font-size: 0.73rem;
  font-weight: 800;
  color: var(--accent-text);
  text-align: right;
}

.scroll-top-fab {
  position: fixed;
  right: max(16px, calc((100vw - 580px) / 2 + 16px));
  bottom: calc(20px + env(safe-area-inset-bottom, 0px));
  z-index: 40;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 10px 14px;
  border-radius: 999px;
  border: 1px solid var(--button-active-border);
  background: var(--button-active-surface);
  color: var(--button-active-text);
  font-size: 0.8rem;
  font-weight: 800;
  cursor: pointer;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
  transition: transform 0.16s ease, opacity 0.2s ease;
}

.scroll-top-fab:hover {
  transform: translateY(-2px);
}

.scroll-top-fab:active {
  transform: translateY(0);
}
</style>
