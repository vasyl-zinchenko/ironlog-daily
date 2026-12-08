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
  getProgressIndex,
  getSessionAnalytics,
} from '../../composables/progressAnalytics';

Chart.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend);

const props = defineProps<{
  athleteId: AthleteId;
  logs: ExerciseAdaptiveLog[];
}>();

const e1rmCanvas = ref<HTMLCanvasElement | null>(null);
const volumeCanvas = ref<HTMLCanvasElement | null>(null);
let e1rmChart: Chart | null = null;
let volumeChart: Chart | null = null;

const benchPoints = computed(() =>
  getSessionAnalytics(props.logs, 'bench_press_paused'),
);
const curlPoints = computed(() =>
  getSessionAnalytics(props.logs, 'strict_barbell_curl'),
);
const benchIndex = computed(() => getProgressIndex(benchPoints.value));
const curlIndex = computed(() => getProgressIndex(curlPoints.value));
const benchTarget = computed(() => props.athleteId === 'athlete_1' ? 152.5 : null);
const curlTarget = computed(() => 57.5);
const benchSingle = computed(() => getBestSingle(benchPoints.value));
const curlSingle = computed(() => getBestSingle(curlPoints.value));
const athleteName = computed(() => props.athleteId === 'athlete_1' ? 'Василь' : 'Роман');

function renderCharts() {
  if (e1rmChart) e1rmChart.destroy();
  if (volumeChart) volumeChart.destroy();
  if (e1rmCanvas.value) {
    const bench = benchPoints.value.map((point) => ({ ...point }));
    const curl = curlPoints.value.map((point) => ({ ...point }));
    e1rmChart = new Chart(e1rmCanvas.value, {
      type: 'line',
      data: {
        labels: [...new Set([...bench.map((p) => p.date), ...curl.map((p) => p.date)])].sort(),
        datasets: [
          { label: 'Жим', data: bench.map((p) => p.e1rm), borderColor: '#0284c7', tension: 0.25 },
          { label: 'Суворий біцепс', data: curl.map((p) => p.e1rm), borderColor: '#f59e0b', tension: 0.25 },
        ],
      },
      options: { responsive: true, maintainAspectRatio: false },
    });
  }
  if (volumeCanvas.value) {
    const bench = benchPoints.value;
    const curl = curlPoints.value;
    volumeChart = new Chart(volumeCanvas.value, {
      type: 'line',
      data: {
        labels: [...new Set([...bench.map((p) => p.date), ...curl.map((p) => p.date)])].sort(),
        datasets: [
          { label: 'Жим', data: bench.map((p) => p.volume), borderColor: '#0284c7', tension: 0.25 },
          { label: 'Суворий біцепс', data: curl.map((p) => p.volume), borderColor: '#f59e0b', tension: 0.25 },
        ],
      },
      options: { responsive: true, maintainAspectRatio: false },
    });
  }
}

watch(() => props.logs, renderCharts, { deep: true });
onMounted(renderCharts);
onUnmounted(() => {
  e1rmChart?.destroy();
  volumeChart?.destroy();
});
</script>

<template>
  <section class="progress-panel" aria-label="Аналітика прогресу">
    <h3>Прогрес: {{ athleteName }}</h3>
    <p class="disclaimer">Розрахунковий максимум і цільові показники — індикатор тренду, не фактичний 1ПМ або зарахування КМС.</p>
    <div class="summary-grid">
      <article><strong>PR жиму</strong><span>{{ benchSingle ? `${benchSingle.weightKg} кг × 1` : 'Немає одиночного підходу' }}</span></article>
      <article><strong>PR біцепса</strong><span>{{ curlSingle ? `${curlSingle.weightKg} кг × 1` : 'Немає одиночного підходу' }}</span></article>
      <article><strong>e1RM жиму</strong><span>{{ benchPoints.at(-1)?.e1rm.toFixed(1) ?? '—' }} кг</span></article>
      <article><strong>e1RM біцепса</strong><span>{{ curlPoints.at(-1)?.e1rm.toFixed(1) ?? '—' }} кг</span></article>
      <article><strong>Індекс жиму</strong><span>{{ benchIndex === null ? 'Недостатньо даних' : benchIndex.toFixed(0) }}</span></article>
      <article><strong>Індекс біцепса</strong><span>{{ curlIndex === null ? 'Недостатньо даних' : curlIndex.toFixed(0) }}</span></article>
      <article v-if="benchTarget">
        <strong>До цілі жиму ФПУ/IPF</strong>
        <span>{{ benchPoints.at(-1) ? `${(benchTarget - benchPoints.at(-1)!.e1rm).toFixed(1)} кг до ${benchTarget} кг` : 'Немає актуального e1RM' }}</span>
      </article>
      <article>
        <strong>До цілі біцепса УФНП</strong>
        <span>{{ curlPoints.at(-1) ? `${(curlTarget - curlPoints.at(-1)!.e1rm).toFixed(1)} кг до ${curlTarget} кг` : 'Немає актуального e1RM' }}</span>
      </article>
    </div>
    <div class="chart-grid">
      <article><h4>Розрахунковий максимум (e1RM)</h4><div class="chart-box"><canvas ref="e1rmCanvas"></canvas></div></article>
      <article><h4>Тренувальний обсяг (тоннаж)</h4><div class="chart-box"><canvas ref="volumeCanvas"></canvas></div></article>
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
.chart-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-top: 12px; }
.chart-grid article { min-width: 0; }
.chart-grid h4 { margin: 0 0 6px; font-size: 0.76rem; }
.chart-box { height: 220px; }
@media (max-width: 700px) { .summary-grid, .chart-grid { grid-template-columns: 1fr; } }
</style>
