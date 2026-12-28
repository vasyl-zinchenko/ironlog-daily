<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  Chart,
  LineController,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
} from 'chart.js';
import type { AthleteId, ExerciseAdaptiveLog } from '../../types/workout';
import type { AthleteTargetCategories } from '../../composables/usePreparationProgram';
import type { AthleteTrainingMaximums } from '../../data/preparationProgram';
import {
  getBestSingle,
  getSessionAnalytics,
  getSessionVolumeAnalytics,
} from '../../composables/progressAnalytics';
import RankAnalysisPanel from './RankAnalysisPanel.vue';
import type { Gender } from '../../data/awpcNormatives';

Chart.register(LineController, CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend);

const props = defineProps<{
  athleteId: AthleteId;
  logs: ExerciseAdaptiveLog[];
  trainingMaximums?: AthleteTrainingMaximums;
  targetCategories?: AthleteTargetCategories;
  athleteNameOverride?: string;
  benchGoalOverride?: number | null;
  curlGoalOverride?: number | null;
  benchFederationOverride?: string;
  baselineStorageKeyOverride?: string;
  hideCategoryControls?: boolean;
  defaultBodyweightKg?: number;
  bodyweightStorageKeyOverride?: string;
  gender?: Gender;
  bodyweightOverride?: number;
}>();

const emit = defineEmits<{
  (event: 'update-category', field: 'benchCategory' | 'curlCategory', category: string | null): void;
  (event: 'update-tm', field: 'benchPressKg' | 'strictCurlKg', valueKg: number): void;
  (event: 'update-bodyweight', valueKg: number): void;
}>();

const showGlossary = ref(false);
const benchE1rmCanvas = ref<HTMLCanvasElement | null>(null);
const curlE1rmCanvas = ref<HTMLCanvasElement | null>(null);
const benchVolumeCanvas = ref<HTMLCanvasElement | null>(null);
const curlVolumeCanvas = ref<HTMLCanvasElement | null>(null);
const baselineStorageKey = computed(() => props.baselineStorageKeyOverride ?? 'ironlog_progress_baselines_v1');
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

const benchCategoryOptions = computed(() => props.athleteId === 'athlete_1'
  ? [
      { value: '83', label: 'ФПУ/IPF до 83 кг (152,5 кг)', norm: 152.5 },
      { value: '93', label: 'ФПУ/IPF до 93 кг (162,5 кг)', norm: 162.5 },
    ]
  : [
      { value: '82.5', label: 'AWPC Ukraine (132,5 кг)', norm: 132.5 },
      { value: '90', label: 'AWPC Ukraine до 90 кг (140 кг)', norm: 140 },
    ]);

const curlCategoryOptions = [
  { value: '82.5', label: 'УФНП до 82,5 кг (58 кг)', norm: 58 },
  { value: '90', label: 'УФНП до 90 кг (57,5 кг)', norm: 57.5 },
];

const selectedBenchCategory = computed(() => props.targetCategories?.benchCategory ?? null);
const selectedCurlCategory = computed(() => props.targetCategories?.curlCategory ?? null);

const benchTarget = computed<number | null>(() => {
  if (props.benchGoalOverride !== undefined) return props.benchGoalOverride;
  const match = benchCategoryOptions.value.find((opt) => opt.value === selectedBenchCategory.value);
  return match ? match.norm : null;
});
const benchFederation = computed(() =>
  props.benchFederationOverride ?? (props.athleteId === 'athlete_1' ? 'ФПУ/IPF' : 'AWPC Ukraine'),
);
const curlTarget = computed<number | null>(() => {
  if (props.curlGoalOverride !== undefined) return props.curlGoalOverride;
  const match = curlCategoryOptions.find((opt) => opt.value === selectedCurlCategory.value);
  return match ? match.norm : null;
});

function formatIndexValue(indexValue: number | null): string {
  if (indexValue === null) return 'Недостатньо даних для базового індексу';
  const rounded = Math.round(indexValue);
  const delta = rounded - 100;
  if (delta === 0) return '100 (базова точка)';
  return `${rounded} (${delta > 0 ? '+' : '−'}${Math.abs(delta)}% від бази)`;
}

function handleCategoryChange(field: 'benchCategory' | 'curlCategory', event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  emit('update-category', field, value === '' ? null : value);
}

function handleTmChange(field: 'benchPressKg' | 'strictCurlKg', event: Event) {
  const value = Number((event.target as HTMLInputElement).value);
  if (Number.isFinite(value) && value > 0) {
    emit('update-tm', field, value);
  }
}
const benchSingle = computed(() => getBestSingle(props.logs, 'bench_press_paused'));
const curlSingle = computed(() => getBestSingle(props.logs, 'strict_barbell_curl'));
const effectiveBenchMetric = computed(() => {
  const bestLogged = Math.max(benchSingle.value?.weightKg ?? 0, benchPoints.value.at(-1)?.e1rm ?? 0);
  if (bestLogged > 0) {
    return { valueKg: Math.round(bestLogged * 10) / 10, label: 'e1RM / факт' };
  }
  return { valueKg: props.trainingMaximums?.benchPressKg ?? 0, label: 'від TM' };
});
const effectiveCurlMetric = computed(() => {
  const bestLogged = Math.max(curlSingle.value?.weightKg ?? 0, curlPoints.value.at(-1)?.e1rm ?? 0);
  if (bestLogged > 0) {
    return { valueKg: Math.round(bestLogged * 10) / 10, label: 'e1RM / факт' };
  }
  return { valueKg: props.trainingMaximums?.strictCurlKg ?? 0, label: 'від TM' };
});
const rankStorageKey = computed(() => props.bodyweightStorageKeyOverride ?? `admin_${props.athleteId}`);
const rankDefaultBodyweight = computed(() => props.defaultBodyweightKg ?? 82);
const athleteName = computed(() =>
  props.athleteNameOverride ?? (props.athleteId === 'athlete_1' ? 'Василь' : 'Роман'),
);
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
            borderWidth: 2.5,
            pointRadius: 5,
            pointHoverRadius: 7,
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
                    ? `${title}: ${point.weightKg} кг × ${point.reps} • e1RM ${point.e1rm?.toFixed(1) ?? '—'} кг`
                    : `${title}: ${point.weightKg} кг × ${point.reps} • тоннаж ${point.volume} кг`;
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
    const stored = JSON.parse(localStorage.getItem(baselineStorageKey.value) ?? '{}');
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
    const stored = JSON.parse(localStorage.getItem(baselineStorageKey.value) ?? '{}');
    localStorage.setItem(baselineStorageKey.value, JSON.stringify({
      ...(typeof stored === 'object' && stored !== null ? stored : {}),
      [props.athleteId]: baselines.value,
    }));
  } catch (error) {
    console.warn('Не вдалося зберегти базові показники прогресу.', error);
  }
}

watch(() => [props.logs, props.athleteId], async () => {
  loadBaselines();
  initializeBaseline(benchPoints.value, 'bench_press_paused');
  initializeBaseline(curlPoints.value, 'strict_barbell_curl');
  await nextTick();
  renderCharts();
}, { deep: true });
onMounted(async () => {
  loadBaselines();
  initializeBaseline(benchPoints.value, 'bench_press_paused');
  initializeBaseline(curlPoints.value, 'strict_barbell_curl');
  await nextTick();
  renderCharts();
});
onUnmounted(() => {
  charts.forEach((chart) => chart.destroy());
});
</script>

<template>
  <section class="progress-panel" aria-label="Аналітика прогресу">
    <h3>Прогрес: {{ athleteName }}</h3>
    <p class="disclaimer">
      Розрахунковий максимум (e1RM) — лише індикатор тренду, не фактичний протестований 1ПМ і не зарахування нормативу КМС.
      Норматив УФНП не є державним спортивним розрядом КМС України.
    </p>

    <div class="glossary-box">
      <button
        type="button"
        class="glossary-toggle"
        :aria-expanded="showGlossary"
        @click="showGlossary = !showGlossary"
      >
        <span>Що означають TM, e1RM, ІА та тоннаж?</span>
        <span class="glossary-arrow">{{ showGlossary ? '▲' : '▼' }}</span>
      </button>
      <dl v-if="showGlossary" class="glossary-list">
        <div>
          <dt>TM (Тренувальний максимум)</dt>
          <dd>Базова вага, від якої програма рахує всі робочі підходи. Автоматично зростає після 2 успішних сесій поспіль і підлаштовується, якщо план не виконано.</dd>
        </div>
        <div>
          <dt>e1RM (Розрахунковий 1ПМ)</dt>
          <dd>Прогноз твого максимуму на 1 повторення, розрахований за фактичними робочими підходами (наприклад, 100 кг × 6 ≈ 120 кг e1RM).</dd>
        </div>
        <div>
          <dt>Індекс прогресу</dt>
          <dd>Порівняння поточного e1RM зі стартовим рівнем: 100 — стартова база, 108 — приріст сили на +8%.</dd>
        </div>
        <div>
          <dt>Тоннаж</dt>
          <dd>Сумарно піднята вага за тренування у вправі (сума «вага × повторення» за всі робочі підходи).</dd>
        </div>
        <div>
          <dt>ІА (Індекс Атлетизму)</dt>
          <dd>Офіційний показник у багатоповторному жимі ФБЖУ: (вага штанги × повторення) / власна вага. Показує, у скільки разів більше за свою вагу ти витиснув за підхід.</dd>
        </div>
        <div>
          <dt>AWPC RAW (д/к)</dt>
          <dd>Розрядна сітка безекіпірувального жиму та суворого підйому на біцепс у дивізіоні з допінг-контролем (від 3 розряду до МС).</dd>
        </div>
      </dl>
    </div>
    <div v-if="trainingMaximums" class="tm-controls" aria-label="Тренувальний максимум (TM)">
      <label>
        <span>TM жиму з паузою, кг</span>
        <input
          type="number"
          min="20"
          max="250"
          step="2.5"
          :value="trainingMaximums.benchPressKg"
          @change="handleTmChange('benchPressKg', $event)"
        />
      </label>
      <label>
        <span>TM суворого біцепса, кг</span>
        <input
          type="number"
          min="10"
          max="120"
          step="0.5"
          :value="trainingMaximums.strictCurlKg"
          @change="handleTmChange('strictCurlKg', $event)"
        />
      </label>
    </div>
    <div v-if="!hideCategoryControls" class="category-controls" aria-label="Цільові вагові категорії">
      <label>
        <span>Категорія жиму ({{ benchFederation }})</span>
        <select
          :value="selectedBenchCategory ?? ''"
          @change="handleCategoryChange('benchCategory', $event)"
        >
          <option value="">Не задано</option>
          <option v-for="opt in benchCategoryOptions" :key="opt.value" :value="opt.value">
            {{ opt.label }}
          </option>
        </select>
      </label>
      <label>
        <span>Категорія біцепса (УФНП)</span>
        <select
          :value="selectedCurlCategory ?? ''"
          @change="handleCategoryChange('curlCategory', $event)"
        >
          <option value="">Не задано</option>
          <option v-for="opt in curlCategoryOptions" :key="opt.value" :value="opt.value">
            {{ opt.label }}
          </option>
        </select>
      </label>
    </div>
    <div class="summary-grid">
      <article><strong>Найкращий одиночний жим</strong><span>{{ benchSingle ? `${benchSingle.weightKg} кг × 1` : 'Немає одиночного підходу' }}</span></article>
      <article><strong>Найкращий одиночний біцепс</strong><span>{{ curlSingle ? `${curlSingle.weightKg} кг × 1` : 'Немає одиночного підходу' }}</span></article>
      <article><strong>Розрахунковий e1RM жиму</strong><span>{{ benchPoints.at(-1)?.e1rm.toFixed(1) ?? '—' }} кг</span></article>
      <article><strong>Розрахунковий e1RM біцепса</strong><span>{{ curlPoints.at(-1)?.e1rm.toFixed(1) ?? '—' }} кг</span></article>
      <article><strong>Індекс прогресу жиму</strong><span>{{ formatIndexValue(benchIndex) }}</span></article>
      <article><strong>Індекс прогресу біцепса</strong><span>{{ formatIndexValue(curlIndex) }}</span></article>
      <article>
        <strong>До цілі жиму {{ benchFederation }}</strong>
        <span v-if="benchTarget === null">Цільову категорію не задано</span>
        <span v-else-if="benchPoints.at(-1)">
          {{ (benchTarget - benchPoints.at(-1)!.e1rm).toFixed(1) }} кг до {{ benchTarget }} кг
          ({{ ((benchPoints.at(-1)!.e1rm / benchTarget) * 100).toFixed(1) }}%)
          <small v-if="!hideCategoryControls && athleteId === 'athlete_1' && selectedBenchCategory === '83'" class="goal-note">Амбітна ціль: 155 кг</small>
          <small v-if="!hideCategoryControls && athleteId === 'athlete_2'" class="goal-note">Довгостроковий орієнтир</small>
          <progress :value="Math.min(100, (benchPoints.at(-1)!.e1rm / benchTarget) * 100)" max="100" :aria-label="`Прогрес до нормативу ${benchTarget} кг`" />
        </span>
        <span v-else>Немає актуального e1RM (ціль: {{ benchTarget }} кг)</span>
      </article>
      <article v-if="!(hideCategoryControls && curlGoalOverride === null)">
        <strong>До цілі біцепса УФНП</strong>
        <span v-if="curlTarget === null">Цільову категорію не задано</span>
        <span v-else-if="curlPoints.at(-1)">
          {{ (curlTarget - curlPoints.at(-1)!.e1rm).toFixed(1) }} кг до {{ curlTarget }} кг
          ({{ ((curlPoints.at(-1)!.e1rm / curlTarget) * 100).toFixed(1) }}%)
          <progress :value="Math.min(100, (curlPoints.at(-1)!.e1rm / curlTarget) * 100)" max="100" :aria-label="`Прогрес до нормативу ${curlTarget} кг`" />
        </span>
        <span v-else>Немає актуального e1RM (ціль: {{ curlTarget }} кг)</span>
      </article>
      <article><strong>Останнє тренування з даними</strong><span>{{ lastTrainingDate ?? 'Немає даних' }}</span></article>
    </div>

    <RankAnalysisPanel
      :athlete-storage-key="rankStorageKey"
      :default-bodyweight-kg="rankDefaultBodyweight"
      :bench-one-rm-kg="effectiveBenchMetric.valueKg"
      :bench-source-label="effectiveBenchMetric.label"
      :curl-one-rm-kg="effectiveCurlMetric.valueKg"
      :curl-source-label="effectiveCurlMetric.label"
      :gender="gender"
      :bodyweight-override="bodyweightOverride"
      @update-bodyweight="(val) => emit('update-bodyweight', val)"
    />

    <div class="chart-grid">
      <article class="chart-card">
        <h4>Жим із паузою — розрахунковий максимум (e1RM)</h4>
        <div v-if="benchPoints.length > 0" class="chart-box"><canvas ref="benchE1rmCanvas"></canvas></div>
        <p v-else class="chart-empty">Ще немає записаних даних</p>
      </article>
      <article class="chart-card">
        <h4>Суворий біцепс — розрахунковий максимум (e1RM)</h4>
        <div v-if="curlPoints.length > 0" class="chart-box"><canvas ref="curlE1rmCanvas"></canvas></div>
        <p v-else class="chart-empty">Ще немає записаних даних</p>
      </article>
      <article class="chart-card">
        <h4>Жим із паузою — тоннаж</h4>
        <div v-if="benchVolumePoints.length > 0" class="chart-box"><canvas ref="benchVolumeCanvas"></canvas></div>
        <p v-else class="chart-empty">Ще немає записаних даних</p>
      </article>
      <article class="chart-card">
        <h4>Суворий біцепс — тоннаж</h4>
        <div v-if="curlVolumePoints.length > 0" class="chart-box"><canvas ref="curlVolumeCanvas"></canvas></div>
        <p v-else class="chart-empty">Ще немає записаних даних</p>
      </article>
    </div>
  </section>
</template>

<style scoped>
.progress-panel { margin-top: 24px; padding: 14px; background: var(--app-surface); border: 1px solid var(--border-accent); border-radius: 16px; }
.progress-panel h3 { margin: 0 0 4px; }
.disclaimer { margin: 0 0 10px; color: var(--text-muted); font-size: 0.72rem; }
.glossary-box { margin-bottom: 12px; border: 1px solid var(--border-subtle); border-radius: 12px; background: var(--card-bg); overflow: hidden; }
.glossary-toggle { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 11px; border: 0; background: transparent; color: var(--accent-text); font: inherit; font-size: 0.74rem; font-weight: 800; cursor: pointer; text-align: left; }
.glossary-toggle:hover { background: var(--accent-surface); }
.glossary-arrow { font-size: 0.65rem; opacity: 0.85; }
.glossary-list { margin: 0; padding: 8px 11px 11px; border-top: 1px solid var(--border-subtle); display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 12px; }
.glossary-list dt { font-size: 0.72rem; font-weight: 800; color: var(--text-strong); }
.glossary-list dd { margin: 2px 0 0; font-size: 0.7rem; line-height: 1.38; color: var(--text-muted); }
.tm-controls,
.category-controls { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-bottom: 10px; }
.tm-controls label,
.category-controls label { display: flex; flex-direction: column; gap: 4px; font-size: 0.72rem; font-weight: 700; color: var(--text-secondary); }
.tm-controls input,
.category-controls select { padding: 7px 10px; border: 1px solid var(--input-border); border-radius: 10px; background: var(--input-surface); color: var(--input-text); font: inherit; font-size: 0.78rem; }
.goal-note { display: block; margin-top: 2px; font-size: 0.68rem; color: var(--text-muted); }
.summary-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.summary-grid article { display: flex; flex-direction: column; padding: 9px; border: 1px solid var(--border-subtle); border-radius: 10px; }
.summary-grid strong { font-size: 0.68rem; }
.summary-grid span { margin-top: 3px; font-size: 0.78rem; }
.summary-grid progress { display: block; width: 100%; height: 8px; margin-top: 6px; accent-color: var(--accent); }
.chart-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-top: 12px; }
.chart-card { min-width: 0; padding: 10px; border: 1px solid var(--border-subtle); border-radius: 12px; background: var(--card-bg); }
.chart-grid h4 { margin: 0 0 8px; font-size: 0.76rem; }
.chart-box { position: relative; height: 220px; }
.chart-empty { margin: 0; padding: 18px 8px; text-align: center; font-size: 0.76rem; color: var(--text-muted); }
@media (max-width: 700px) { .summary-grid, .chart-grid, .category-controls, .tm-controls, .glossary-list { grid-template-columns: 1fr; } }
</style>
