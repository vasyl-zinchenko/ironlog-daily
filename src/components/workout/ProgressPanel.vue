<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  Chart,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
} from 'chart.js';
import type { AthleteId, ExerciseAdaptiveLog } from '../../types/workout';
import {
  getBestSingle,
  getSessionAnalytics,
  getSessionVolumeAnalytics,
} from '../../composables/progressAnalytics';

Chart.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend);

const props = defineProps<{
  athleteId: AthleteId;
  logs: ExerciseAdaptiveLog[];
}>();

const benchE1rmCanvas = ref<HTMLCanvasElement | null>(null);
const curlE1rmCanvas = ref<HTMLCanvasElement | null>(null);
const benchVolumeCanvas = ref<HTMLCanvasElement | null>(null);
const curlVolumeCanvas = ref<HTMLCanvasElement | null>(null);
const baselineStorageKey = 'ironlog_progress_baselines_v1';
const baselines = ref<Partial<Record<'bench_press_paused' | 'strict_barbell_curl', number>>>({});
let charts: Chart[] = [];

const benchPoints = computed(() =>
  getSessionAnalytics(props.logs, 'bench_press_paused'),
);
const curlPoints = computed(() =>
  getSessionAnalytics(props.logs, 'strict_barbell_curl'),
);
const benchVolumePoints = computed(() =>
  getSessionVolumeAnalytics(props.logs, 'bench_press_paused'),
);
const curlVolumePoints = computed(() =>
  getSessionVolumeAnalytics(props.logs, 'strict_barbell_curl'),
);
function calculateIndex(points: ReturnType<typeof getSessionAnalytics>, exerciseId: 'bench_press_paused' | 'strict_barbell_curl') {
  const baseline = baselines.value[exerciseId];
  const current = points.at(-1)?.e1rm;
  return baseline && current ? (current / baseline) * 100 : null;
}

const benchIndex = computed(() => calculateIndex(benchPoints.value, 'bench_press_paused'));
const curlIndex = computed(() => calculateIndex(curlPoints.value, 'strict_barbell_curl'));
const benchTarget = computed(() => props.athleteId === 'athlete_1' ? 152.5 : 140);
const benchFederation = computed(() => props.athleteId === 'athlete_1' ? 'ФПУ/IPF' : 'AWPC Ukraine');
const curlTarget = computed(() => 57.5);
const benchSingle = computed(() => getBestSingle(props.logs, 'bench_press_paused'));
const curlSingle = computed(() => getBestSingle(props.logs, 'strict_barbell_curl'));
const athleteName = computed(() => props.athleteId === 'athlete_1' ? 'Василь' : 'Роман');
const lastTrainingDate = computed(() => props.logs
  .filter((log) => log.actualSets.length > 0)
  .map((log) => log.createdAt.slice(0, 10))
  .sort()
  .at(-1) ?? null);

function renderCharts() {
  charts.forEach((chart) => chart.destroy());
  charts = [];
  try {
    const renderExerciseChart = (
      canvas: HTMLCanvasElement | null,
      points: {
        date: string;
        weightKg: number;
        reps: number;
        e1rm?: number;
        volume: number;
      }[],
      metric: 'e1rm' | 'volume',
      title: string,
      color: string,
    ) => {
      if (!canvas || points.length === 0) return;
      const rootStyles = getComputedStyle(document.documentElement);
      const textColor = rootStyles.getPropertyValue('--text-muted').trim();
      const gridColor = rootStyles.getPropertyValue('--border-subtle').trim();
      charts.push(new Chart(canvas, {
        type: 'line',
        data: {
          labels: points.map((point) => point.date),
          datasets: [{
            label: title,
            data: points.map((point) => metric === 'e1rm' ? point.e1rm ?? null : point.volume),
            borderColor: color,
            backgroundColor: color,
            tension: 0.25,
            spanGaps: false,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            x: {
              ticks: { color: textColor },
              grid: { color: gridColor },
            },
            y: {
              ticks: { color: textColor },
              grid: { color: gridColor },
            },
          },
          plugins: {
            tooltip: {
              backgroundColor: rootStyles.getPropertyValue('--card-bg').trim(),
              titleColor: rootStyles.getPropertyValue('--text-primary').trim(),
              bodyColor: rootStyles.getPropertyValue('--text-secondary').trim(),
              borderColor: rootStyles.getPropertyValue('--border-accent').trim(),
              borderWidth: 1,
              callbacks: {
                label: (context) => {
                  const point = points[context.dataIndex];
                  if (!point) return '';
                  return metric === 'e1rm'
                    ? `${point.weightKg} кг × ${point.reps} • e1RM ${point.e1rm?.toFixed(1) ?? '—'} кг`
                    : `${point.weightKg} кг × ${point.reps} • тоннаж ${point.volume} кг`;
                },
              },
            },
          },
        },
      }));
    };

    const isDark = document.documentElement.dataset.theme === 'dark';
    const benchColor = isDark ? '#85B9D2' : '#0284c7';
    const curlColor = isDark ? '#FBBF24' : '#f59e0b';
    renderExerciseChart(benchE1rmCanvas.value, benchPoints.value, 'e1rm', 'Жим із паузою — e1RM', benchColor);
    renderExerciseChart(curlE1rmCanvas.value, curlPoints.value, 'e1rm', 'Суворий біцепс — e1RM', curlColor);
    renderExerciseChart(benchVolumeCanvas.value, benchVolumePoints.value, 'volume', 'Жим із паузою — тоннаж', benchColor);
    renderExerciseChart(curlVolumeCanvas.value, curlVolumePoints.value, 'volume', 'Суворий біцепс — тоннаж', curlColor);
  } catch (error) {
    console.error('Не вдалося оновити графіки прогресу.', error);
  }
}

function loadBaselines() {
  try {
    const stored = JSON.parse(localStorage.getItem(baselineStorageKey) ?? '{}');
    const athleteBaseline = stored?.[props.athleteId];
    if (typeof athleteBaseline === 'object' && athleteBaseline !== null) {
      baselines.value = {
        bench_press_paused: Number.isFinite(athleteBaseline.bench_press_paused)
          ? athleteBaseline.bench_press_paused
          : undefined,
        strict_barbell_curl: Number.isFinite(athleteBaseline.strict_barbell_curl)
          ? athleteBaseline.strict_barbell_curl
          : undefined,
      };
    } else {
      baselines.value = {};
    }
  } catch (error) {
    console.warn('Не вдалося завантажити базові показники прогресу.', error);
    baselines.value = {};
  }
}

function initializeBaseline(
  points: ReturnType<typeof getSessionAnalytics>,
  exerciseId: 'bench_press_paused' | 'strict_barbell_curl',
) {
  if (baselines.value[exerciseId] !== undefined || points.length < 2) return;
  const baseline = (points[0].e1rm + points[1].e1rm) / 2;
  baselines.value = { ...baselines.value, [exerciseId]: baseline };
  try {
    const stored = JSON.parse(localStorage.getItem(baselineStorageKey) ?? '{}');
    localStorage.setItem(baselineStorageKey, JSON.stringify({
      ...(typeof stored === 'object' && stored !== null ? stored : {}),
      [props.athleteId]: baselines.value,
    }));
  } catch (error) {
    console.warn('Не вдалося зберегти базові показники прогресу.', error);
  }
}

watch(() => [props.logs, props.athleteId], () => {
  loadBaselines();
  initializeBaseline(benchPoints.value, 'bench_press_paused');
  initializeBaseline(curlPoints.value, 'strict_barbell_curl');
  renderCharts();
}, { deep: true });
onMounted(() => {
  loadBaselines();
  initializeBaseline(benchPoints.value, 'bench_press_paused');
  initializeBaseline(curlPoints.value, 'strict_barbell_curl');
  renderCharts();
});
onUnmounted(() => {
  charts.forEach((chart) => chart.destroy());
});
</script>

<template>
  <section class="progress-panel" aria-label="Аналітика прогресу">
    <h3>Прогрес: {{ athleteName }}</h3>
    <p class="disclaimer">Розрахунковий максимум і цільові показники — індикатор тренду, не фактичний 1ПМ або зарахування КМС.</p>
    <div class="summary-grid">
      <article><strong>Найкращий одиночний жим</strong><span>{{ benchSingle ? `${benchSingle.weightKg} кг × 1` : 'Немає одиночного підходу' }}</span></article>
      <article><strong>Найкращий одиночний біцепс</strong><span>{{ curlSingle ? `${curlSingle.weightKg} кг × 1` : 'Немає одиночного підходу' }}</span></article>
      <article><strong>e1RM жиму</strong><span>{{ benchPoints.at(-1)?.e1rm.toFixed(1) ?? '—' }} кг</span></article>
      <article><strong>e1RM біцепса</strong><span>{{ curlPoints.at(-1)?.e1rm.toFixed(1) ?? '—' }} кг</span></article>
      <article><strong>Індекс жиму</strong><span>{{ benchIndex === null ? 'Недостатньо даних' : benchIndex.toFixed(0) }}</span></article>
      <article><strong>Індекс біцепса</strong><span>{{ curlIndex === null ? 'Недостатньо даних' : curlIndex.toFixed(0) }}</span></article>
      <article>
        <strong>До цілі жиму {{ benchFederation }}</strong>
        <span v-if="benchPoints.at(-1)">
          {{ (benchTarget - benchPoints.at(-1)!.e1rm).toFixed(1) }} кг до {{ benchTarget }} кг
          ({{ ((benchPoints.at(-1)!.e1rm / benchTarget) * 100).toFixed(1) }}%)
          <progress :value="Math.min(100, (benchPoints.at(-1)!.e1rm / benchTarget) * 100)" max="100" :aria-label="`Прогрес до нормативу ${benchTarget} кг`" />
        </span>
        <span v-else>Немає актуального e1RM</span>
      </article>
      <article>
        <strong>До цілі біцепса УФНП</strong>
        <span v-if="curlPoints.at(-1)">
          {{ (curlTarget - curlPoints.at(-1)!.e1rm).toFixed(1) }} кг до {{ curlTarget }} кг
          ({{ ((curlPoints.at(-1)!.e1rm / curlTarget) * 100).toFixed(1) }}%)
          <progress :value="Math.min(100, (curlPoints.at(-1)!.e1rm / curlTarget) * 100)" max="100" :aria-label="`Прогрес до нормативу ${curlTarget} кг`" />
        </span>
        <span v-else>Немає актуального e1RM</span>
      </article>
      <article><strong>Останнє тренування з даними</strong><span>{{ lastTrainingDate ?? 'Немає даних' }}</span></article>
    </div>
    <div class="chart-grid">
      <article><h4>Жим із паузою — розрахунковий максимум (e1RM)</h4><div class="chart-box"><canvas ref="benchE1rmCanvas"></canvas></div></article>
      <article><h4>Суворий біцепс — розрахунковий максимум (e1RM)</h4><div class="chart-box"><canvas ref="curlE1rmCanvas"></canvas></div></article>
      <article><h4>Жим із паузою — тоннаж</h4><div class="chart-box"><canvas ref="benchVolumeCanvas"></canvas></div></article>
      <article><h4>Суворий біцепс — тоннаж</h4><div class="chart-box"><canvas ref="curlVolumeCanvas"></canvas></div></article>
    </div>
  </section>
</template>

<style scoped>
.progress-panel { margin-top: 24px; padding: 14px; background: var(--app-surface); border: 1px solid var(--border-accent); border-radius: 16px; }
.progress-panel h3 { margin: 0 0 4px; }
.disclaimer { margin: 0 0 12px; color: var(--text-muted); font-size: 0.72rem; }
.summary-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.summary-grid article { display: flex; flex-direction: column; padding: 9px; border: 1px solid var(--border-subtle); border-radius: 10px; }
.summary-grid strong { font-size: 0.68rem; }
.summary-grid span { margin-top: 3px; font-size: 0.78rem; }
.summary-grid progress { display: block; width: 100%; height: 8px; margin-top: 6px; accent-color: var(--accent); }
.chart-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-top: 12px; }
.chart-grid article { min-width: 0; }
.chart-grid h4 { margin: 0 0 6px; font-size: 0.76rem; }
.chart-box { height: 220px; }
@media (max-width: 700px) { .summary-grid, .chart-grid { grid-template-columns: 1fr; } }
</style>
