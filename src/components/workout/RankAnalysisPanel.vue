<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { Check, Pencil } from 'lucide-vue-next';
import {
  estimateRepsForBarWeight,
  evaluateMultiRepBench,
  evaluateRankByTable,
  getAwpcTablesByGender,
  RANK_STEPS,
  resolveAwpcWeightClass,
} from '../../data/awpcNormatives';
import type { Gender, MultiRepBarWeight } from '../../data/awpcNormatives';
import { triggerActiveAccountPush } from '../../services/cloudSync';

const props = defineProps<{
  athleteStorageKey: string;
  defaultBodyweightKg: number;
  benchOneRmKg: number;
  benchSourceLabel: string;
  curlOneRmKg: number;
  curlSourceLabel: string;
  gender?: Gender;
  bodyweightOverride?: number;
}>();

const emit = defineEmits<{
  (event: 'update-bodyweight', valueKg: number): void;
}>();

const BODYWEIGHT_STORAGE_KEY = 'ironlog_athlete_bodyweights_v1';
const MULTIREP_REPS_STORAGE_KEY = 'ironlog_multirep_reps_v1';

const effectiveGender = computed<Gender>(() => props.gender ?? 'male');
const barWeights = computed<readonly MultiRepBarWeight[]>(() =>
  effectiveGender.value === 'female' ? ([25, 35, 45] as const) : ([55, 75, 100] as const),
);
const awpcTables = computed(() => getAwpcTablesByGender(effectiveGender.value));

const bodyweightKg = ref<number>(props.bodyweightOverride ?? props.defaultBodyweightKg);
const customMultiRepReps = ref<Partial<Record<MultiRepBarWeight, number>>>({});
const editingBarKg = ref<MultiRepBarWeight | null>(null);
const editingRepsDraft = ref<string>('');
const showFullTables = ref(false);

function loadBodyweight() {
  if (typeof props.bodyweightOverride === 'number' && Number.isFinite(props.bodyweightOverride)) {
    bodyweightKg.value = props.bodyweightOverride;
    return;
  }
  try {
    const raw = JSON.parse(localStorage.getItem(BODYWEIGHT_STORAGE_KEY) ?? '{}');
    const saved = raw?.[props.athleteStorageKey];
    if (typeof saved === 'number' && Number.isFinite(saved) && saved >= 35 && saved <= 200) {
      bodyweightKg.value = saved;
      return;
    }
  } catch {
    // ignore
  }
  bodyweightKg.value = props.defaultBodyweightKg;
}

function saveMultiRepReps(repsMap: Partial<Record<MultiRepBarWeight, number>>) {
  try {
    const raw = JSON.parse(localStorage.getItem(MULTIREP_REPS_STORAGE_KEY) ?? '{}');
    const next = typeof raw === 'object' && raw !== null ? raw : {};
    next[props.athleteStorageKey] = repsMap;
    localStorage.setItem(MULTIREP_REPS_STORAGE_KEY, JSON.stringify(next));
    triggerActiveAccountPush();
  } catch {
    // ignore
  }
}

function ratchetCustomRepsUp() {
  let changed = false;
  const updated: Partial<Record<MultiRepBarWeight, number>> = { ...customMultiRepReps.value };
  for (const barKg of barWeights.value) {
    const saved = updated[barKg];
    if (typeof saved === 'number' && Number.isFinite(saved)) {
      const predicted = estimateRepsForBarWeight(props.benchOneRmKg, barKg);
      if (predicted > saved) {
        updated[barKg] = predicted;
        changed = true;
      }
    }
  }
  if (changed) {
    customMultiRepReps.value = updated;
    saveMultiRepReps(updated);
  }
}

function loadMultiRepReps() {
  try {
    const raw = JSON.parse(localStorage.getItem(MULTIREP_REPS_STORAGE_KEY) ?? '{}');
    const saved = raw?.[props.athleteStorageKey];
    if (typeof saved === 'object' && saved !== null) {
      const cleaned: Partial<Record<MultiRepBarWeight, number>> = {};
      for (const barKg of barWeights.value) {
        const val = saved[barKg];
        if (typeof val === 'number' && Number.isFinite(val) && val >= 0 && val <= 300) {
          cleaned[barKg] = Math.trunc(val);
        }
      }
      customMultiRepReps.value = cleaned;
      ratchetCustomRepsUp();
      return;
    }
  } catch {
    // ignore
  }
  customMultiRepReps.value = {};
}

function startEditReps(barKg: MultiRepBarWeight, currentReps: number) {
  editingBarKg.value = barKg;
  editingRepsDraft.value = String(currentReps);
  nextTick(() => {
    const input = document.getElementById(`multirep-input-${barKg}`) as HTMLInputElement | null;
    input?.focus();
    input?.select();
  });
}

function commitEditReps(barKg: MultiRepBarWeight) {
  if (editingBarKg.value !== barKg) return;
  const rawVal = editingRepsDraft.value.trim();
  const updated: Partial<Record<MultiRepBarWeight, number>> = { ...customMultiRepReps.value };
  if (rawVal === '') {
    delete updated[barKg];
  } else {
    const val = Number(rawVal);
    if (Number.isFinite(val) && val >= 0 && val <= 300) {
      updated[barKg] = Math.trunc(val);
    }
  }
  customMultiRepReps.value = updated;
  saveMultiRepReps(updated);
  editingBarKg.value = null;
}

function cancelEditReps() {
  editingBarKg.value = null;
}

function saveBodyweight(val: number) {
  try {
    const raw = JSON.parse(localStorage.getItem(BODYWEIGHT_STORAGE_KEY) ?? '{}');
    const next = typeof raw === 'object' && raw !== null ? raw : {};
    next[props.athleteStorageKey] = val;
    localStorage.setItem(BODYWEIGHT_STORAGE_KEY, JSON.stringify(next));
    triggerActiveAccountPush();
  } catch {
    // ignore
  }
}

function handleBodyweightInput(event: Event) {
  const val = Number((event.target as HTMLInputElement).value);
  if (Number.isFinite(val) && val >= 35 && val <= 200) {
    const rounded = Math.round(val * 10) / 10;
    bodyweightKg.value = rounded;
    saveBodyweight(rounded);
    emit('update-bodyweight', rounded);
  }
}

watch(() => props.bodyweightOverride, (val) => {
  if (typeof val === 'number' && Number.isFinite(val) && val >= 35 && val <= 200) {
    bodyweightKg.value = val;
  }
});

watch(() => props.athleteStorageKey, () => {
  loadBodyweight();
  loadMultiRepReps();
});

// Якщо прогнозована кількість повторень перевищить введену вручну — збільшуємо автоматично
watch(() => props.benchOneRmKg, ratchetCustomRepsUp);

onMounted(() => {
  loadBodyweight();
  loadMultiRepReps();
});

const benchWeightClass = computed(() =>
  resolveAwpcWeightClass(bodyweightKg.value, awpcTables.value.benchTable),
);
const curlWeightClass = computed(() =>
  resolveAwpcWeightClass(bodyweightKg.value, awpcTables.value.curlTable),
);

const benchRank = computed(() =>
  evaluateRankByTable(props.benchOneRmKg, benchWeightClass.value.norms),
);
const curlRank = computed(() =>
  evaluateRankByTable(props.curlOneRmKg, curlWeightClass.value.norms),
);

const multiRepItems = computed(() =>
  evaluateMultiRepBench(props.benchOneRmKg, bodyweightKg.value, customMultiRepReps.value, effectiveGender.value),
);

function formatKg(val: number): string {
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}
</script>

<template>
  <section class="rank-panel" aria-label="Розряди AWPC та багатоповторний жим">
    <div class="rank-panel-top">
      <div>
        <h4>Розряди AWPC (RAW, допінг-контроль)</h4>
        <p class="rank-sub">
          Орієнтир від 3 розряду до МС за вашою власною вагою та поточними силовими показниками.
        </p>
      </div>
      <div class="bw-control">
        <label class="bw-label">
          <span>Ваша вага, кг</span>
          <input
            type="number"
            min="35"
            max="200"
            step="0.5"
            :value="bodyweightKg"
            @change="handleBodyweightInput"
          />
        </label>
        <span class="cat-pill">Категорія: {{ benchWeightClass.label }}</span>
      </div>
    </div>

    <!-- Bench & Curl AWPC Rank Cards -->
    <div class="rank-cards-grid">
      <!-- Жим лежачи AWPC -->
      <article class="rank-card rank-card-bench">
        <div class="rank-card-head">
          <div>
            <span class="lift-tag">Жим лежачи (AWPC RAW д/к)</span>
            <p class="lift-current">
              <strong>{{ formatKg(benchOneRmKg) }} кг</strong>
              <small>({{ benchSourceLabel }})</small>
            </p>
          </div>
          <span class="rank-badge" :class="{ 'has-rank': benchRank.achievedRank !== null }">
            {{ benchRank.achievedRank ? benchRank.achievedRank.label : 'Поки без розряду' }}
          </span>
        </div>

        <p class="rank-next-line">
          <template v-if="benchRank.nextRank && benchRank.remainingToNext !== null">
            До <strong>{{ benchRank.nextRank.label }}</strong> ({{ formatKg(benchRank.nextTargetValue!) }} кг):
            <strong class="delta-val">+{{ formatKg(benchRank.remainingToNext) }} кг</strong>
          </template>
          <template v-else>
            Норматив <strong>МС ({{ formatKg(benchRank.norms.ms) }} кг)</strong> вже досягнуто!
          </template>
        </p>

        <div class="rank-ladder" aria-label="Шкала розрядів жиму">
          <div
            v-for="step in RANK_STEPS"
            :key="`bench-${step.code}`"
            class="ladder-step"
            :class="{
              done: benchOneRmKg >= benchRank.norms[step.code],
              next: benchRank.nextRank?.code === step.code,
            }"
          >
            <span class="step-name">{{ step.shortLabel }}</span>
            <span class="step-val">{{ formatKg(benchRank.norms[step.code]) }}</span>
          </div>
        </div>
      </article>

      <!-- Суворий біцепс AWPC -->
      <article class="rank-card rank-card-curl">
        <div class="rank-card-head">
          <div>
            <span class="lift-tag">Суворий біцепс (AWPC д/к)</span>
            <p class="lift-current">
              <strong>{{ formatKg(curlOneRmKg) }} кг</strong>
              <small>({{ curlSourceLabel }})</small>
            </p>
          </div>
          <span class="rank-badge" :class="{ 'has-rank': curlRank.achievedRank !== null }">
            {{ curlRank.achievedRank ? curlRank.achievedRank.label : 'Поки без розряду' }}
          </span>
        </div>

        <p class="rank-next-line">
          <template v-if="curlRank.nextRank && curlRank.remainingToNext !== null">
            До <strong>{{ curlRank.nextRank.label }}</strong> ({{ formatKg(curlRank.nextTargetValue!) }} кг):
            <strong class="delta-val">+{{ formatKg(curlRank.remainingToNext) }} кг</strong>
          </template>
          <template v-else>
            Норматив <strong>МС ({{ formatKg(curlRank.norms.ms) }} кг)</strong> вже досягнуто!
          </template>
        </p>

        <div class="rank-ladder" aria-label="Шкала розрядів біцепса">
          <div
            v-for="step in RANK_STEPS"
            :key="`curl-${step.code}`"
            class="ladder-step"
            :class="{
              done: curlOneRmKg >= curlRank.norms[step.code],
              next: curlRank.nextRank?.code === step.code,
            }"
          >
            <span class="step-name">{{ step.shortLabel }}</span>
            <span class="step-val">{{ formatKg(curlRank.norms[step.code]) }}</span>
          </div>
        </div>
      </article>
    </div>

    <!-- Багатоповторний жим -->
    <div class="multirep-block">
      <div class="multirep-head">
        <h5>Аналіз багатоповторного жиму (ФБЖУ · {{ barWeights.join(' / ') }} кг)</h5>
        <p class="rank-sub">
          Орієнтовний прогноз повторень від вашого жиму {{ formatKg(benchOneRmKg) }} кг (вага {{ formatKg(bodyweightKg) }} кг).
          Можете вписати свої фактичні повторення — якщо прогноз перевищить їх, цифра зросте автоматично.
        </p>
      </div>

      <div class="multirep-grid">
        <article
          v-for="item in multiRepItems"
          :key="item.barWeightKg"
          class="multirep-card"
        >
          <div class="multirep-card-top">
            <span class="bar-weight-pill">Штанга {{ item.barWeightKg }} кг</span>
            <span class="rank-badge small" :class="{ 'has-rank': item.achievedRank !== null }">
              {{ item.achievedRank ? item.achievedRank.label : 'Без розряду' }}
            </span>
          </div>

          <div class="multirep-estimate">
            <div v-if="editingBarKg === item.barWeightKg" class="reps-edit-wrap">
              <input
                :id="`multirep-input-${item.barWeightKg}`"
                v-model="editingRepsDraft"
                type="number"
                min="0"
                max="300"
                step="1"
                class="reps-input"
                :aria-label="`Кількість повторень на штанзі ${item.barWeightKg} кг`"
                @keydown.enter="commitEditReps(item.barWeightKg)"
                @keydown.esc="cancelEditReps"
                @blur="commitEditReps(item.barWeightKg)"
              />
              <button
                type="button"
                class="reps-icon-btn reps-confirm-btn"
                title="Зберегти"
                @mousedown.prevent
                @click="commitEditReps(item.barWeightKg)"
              >
                <Check :size="14" />
              </button>
            </div>
            <div v-else class="reps-display-wrap">
              <strong class="reps-big">
                {{ customMultiRepReps[item.barWeightKg] !== undefined
                  ? `${item.effectiveReps} повт.`
                  : (item.effectiveReps > 0 ? `~${item.effectiveReps} повт.` : '0 повт.') }}
              </strong>
              <button
                type="button"
                class="reps-icon-btn"
                :title="`Змінити повторення на ${item.barWeightKg} кг`"
                @click="startEditReps(item.barWeightKg, item.effectiveReps)"
              >
                <Pencil :size="13" />
              </button>
            </div>
            <span class="ia-tag">ІА: {{ item.athleticismIndex }}</span>
          </div>

          <p class="multirep-gap">
            <template v-if="item.effectiveReps === 0 && item.nextRank">
              Вага штанги вища за поточний 1ПМ ({{ formatKg(benchOneRmKg) }} кг).
              До <strong>{{ item.nextRank.label }}</strong> потрібно <strong>{{ item.nextTargetReps }} повт.</strong>
            </template>
            <template v-else-if="item.nextRank && item.remainingReps !== null">
              До <strong>{{ item.nextRank.label }}</strong> ({{ item.nextTargetReps }} повт.):
              <strong class="delta-val">+{{ item.remainingReps }} повт.</strong>
            </template>
            <template v-else>
              Норматив <strong>МС ({{ item.requiredRepsByRank.ms }} повт.)</strong> виконано!
            </template>
          </p>

          <div class="multirep-scale">
            <span
              v-for="step in RANK_STEPS"
              :key="`mr-${item.barWeightKg}-${step.code}`"
              class="mr-chip"
              :class="{ done: item.effectiveReps >= item.requiredRepsByRank[step.code] }"
            >
              {{ step.shortLabel }}: {{ item.requiredRepsByRank[step.code] }}
            </span>
          </div>
        </article>
      </div>
    </div>

    <!-- Collapsible Full AWPC Normative Tables -->
    <div class="tables-toggle-wrap">
      <button
        type="button"
        class="tables-toggle-btn"
        @click="showFullTables = !showFullTables"
      >
        {{ showFullTables ? 'Сховати таблиці нормативів AWPC (д/к)' : 'Показати повну таблицю нормативів AWPC (3 р. — МС)' }}
      </button>

      <div v-if="showFullTables" class="tables-container">
        <div class="table-wrap">
          <h6>Жим лежачи (AWPC RAW, д/к, {{ effectiveGender === 'female' ? 'жінки' : 'чоловіки' }}, кг)</h6>
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Категорія</th>
                  <th v-for="step in RANK_STEPS" :key="`bh-${step.code}`">{{ step.shortLabel }}</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="row in awpcTables.benchTable"
                  :key="`br-${row.id}`"
                  :class="{ 'active-row': row.id === benchWeightClass.id }"
                >
                  <td>{{ row.label }}</td>
                  <td v-for="step in RANK_STEPS" :key="`bc-${row.id}-${step.code}`">
                    {{ formatKg(row.norms[step.code]) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="table-wrap">
          <h6>Суворий підйом на біцепс (AWPC, д/к, {{ effectiveGender === 'female' ? 'жінки' : 'чоловіки' }}, кг)</h6>
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Категорія</th>
                  <th v-for="step in RANK_STEPS" :key="`ch-${step.code}`">{{ step.shortLabel }}</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="row in awpcTables.curlTable"
                  :key="`cr-${row.id}`"
                  :class="{ 'active-row': row.id === curlWeightClass.id }"
                >
                  <td>{{ row.label }}</td>
                  <td v-for="step in RANK_STEPS" :key="`cc-${row.id}-${step.code}`">
                    {{ formatKg(row.norms[step.code]) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.rank-panel {
  margin-top: 14px;
  padding: 12px;
  background: var(--card-bg);
  border: 1px solid var(--border-accent);
  border-radius: 14px;
}

.rank-panel-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 12px;
}

.rank-panel h4 {
  margin: 0;
  font-size: 0.92rem;
  color: var(--text-strong);
}

.rank-sub {
  margin: 3px 0 0;
  font-size: 0.72rem;
  color: var(--text-muted);
  line-height: 1.35;
}

.bw-control {
  display: flex;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 8px;
}

.bw-label {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 0.7rem;
  font-weight: 700;
  color: var(--text-secondary);
}

.bw-label input {
  width: 92px;
  padding: 6px 8px;
  border: 1px solid var(--input-border);
  border-radius: 9px;
  background: var(--input-surface);
  color: var(--input-text);
  font: inherit;
  font-size: 0.82rem;
  font-weight: 700;
}

.cat-pill {
  padding: 6px 10px;
  border-radius: 999px;
  background: var(--accent-surface);
  border: 1px solid var(--border-accent);
  color: var(--accent-text);
  font-size: 0.72rem;
  font-weight: 800;
}

.rank-cards-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.rank-card {
  padding: 10px;
  border-radius: 12px;
  background: var(--app-surface);
  border: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.rank-card-bench {
  border-left: 3px solid var(--hl-bench-border);
}

.rank-card-curl {
  border-left: 3px solid var(--hl-curl-border);
}

.rank-card-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
}

.lift-tag {
  font-size: 0.7rem;
  font-weight: 800;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

.lift-current {
  margin: 2px 0 0;
  font-size: 0.96rem;
  color: var(--text-strong);
}

.lift-current small {
  margin-left: 4px;
  font-size: 0.68rem;
  color: var(--text-muted);
  font-weight: 600;
}

.rank-badge {
  padding: 4px 9px;
  border-radius: 999px;
  font-size: 0.7rem;
  font-weight: 800;
  white-space: nowrap;
  background: var(--accent-surface);
  border: 1px solid var(--border-subtle);
  color: var(--text-muted);
}

.rank-badge.small {
  padding: 3px 8px;
  font-size: 0.66rem;
}

.rank-badge.has-rank {
  background: var(--day-done-badge-bg);
  border-color: var(--day-done-border);
  color: var(--day-done-badge-text);
}

.rank-next-line {
  margin: 0;
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.delta-val {
  color: var(--accent-text);
}

.rank-ladder {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 4px;
}

.ladder-step {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 5px 3px;
  border-radius: 8px;
  background: var(--card-bg);
  border: 1px solid var(--border-subtle);
  font-size: 0.66rem;
}

.ladder-step.done {
  background: var(--day-done-bg);
  border-color: var(--day-done-border);
  color: var(--day-done-badge-text);
}

.ladder-step.next {
  border-color: var(--accent);
  box-shadow: inset 0 0 0 1px var(--accent);
}

.step-name {
  font-weight: 800;
  opacity: 0.9;
}

.step-val {
  font-weight: 700;
  margin-top: 1px;
}

.multirep-block {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--border-subtle);
}

.multirep-head h5 {
  margin: 0;
  font-size: 0.84rem;
  color: var(--text-strong);
}

.reps-display-wrap,
.reps-edit-wrap {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.reps-input {
  width: 62px;
  padding: 3px 6px;
  border: 1px solid var(--border-focus);
  border-radius: 8px;
  background: var(--input-surface);
  color: var(--accent-text);
  font: inherit;
  font-size: 0.96rem;
  font-weight: 900;
}

.reps-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border-radius: 7px;
  border: 1px solid var(--border-subtle);
  background: var(--card-bg);
  color: var(--text-muted);
  cursor: pointer;
  transition: color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
}

.reps-icon-btn:hover {
  color: var(--accent-text);
  border-color: var(--border-accent);
  background: var(--accent-surface);
}

.reps-confirm-btn {
  color: var(--day-done-badge-text);
  border-color: var(--day-done-border);
  background: var(--day-done-badge-bg);
}

.multirep-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-top: 10px;
}

.multirep-card {
  padding: 10px;
  border-radius: 12px;
  background: var(--app-surface);
  border: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.multirep-card-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.bar-weight-pill {
  font-size: 0.74rem;
  font-weight: 800;
  color: var(--text-strong);
}

.multirep-estimate {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
}

.reps-big {
  font-size: 1.05rem;
  font-weight: 900;
  color: var(--accent-text);
}

.ia-tag {
  font-size: 0.68rem;
  font-weight: 700;
  color: var(--text-muted);
}

.multirep-gap {
  margin: 0;
  font-size: 0.72rem;
  line-height: 1.35;
  color: var(--text-secondary);
}

.multirep-scale {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: auto;
}

.mr-chip {
  padding: 2px 6px;
  border-radius: 6px;
  font-size: 0.63rem;
  font-weight: 700;
  background: var(--card-bg);
  border: 1px solid var(--border-subtle);
  color: var(--text-muted);
}

.mr-chip.done {
  background: var(--day-done-bg);
  border-color: var(--day-done-border);
  color: var(--day-done-badge-text);
}

.tables-toggle-wrap {
  margin-top: 12px;
}

.tables-toggle-btn {
  width: 100%;
  padding: 8px 12px;
  border-radius: 10px;
  border: 1px solid var(--border-accent);
  background: var(--app-surface);
  color: var(--accent-text);
  font-size: 0.76rem;
  font-weight: 800;
  cursor: pointer;
}

.tables-toggle-btn:hover {
  background: var(--accent-surface);
}

.tables-container {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 10px;
}

.table-wrap h6 {
  margin: 0 0 6px;
  font-size: 0.76rem;
  color: var(--text-strong);
}

.table-scroll {
  overflow-x: auto;
  border: 1px solid var(--border-subtle);
  border-radius: 10px;
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.7rem;
  text-align: center;
}

th, td {
  padding: 5px 6px;
  border-bottom: 1px solid var(--border-subtle);
}

th {
  background: var(--accent-surface);
  color: var(--accent-text);
  font-weight: 800;
}

td:first-child, th:first-child {
  text-align: left;
  font-weight: 700;
  white-space: nowrap;
}

tr.active-row {
  background: var(--day-current-bg);
  color: var(--text-strong);
  font-weight: 800;
}

@media (max-width: 700px) {
  .rank-cards-grid,
  .multirep-grid {
    grid-template-columns: 1fr;
  }
}
</style>
