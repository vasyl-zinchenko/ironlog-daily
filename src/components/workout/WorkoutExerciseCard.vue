<script setup lang="ts">
import { computed, ref } from 'vue';
import { ChevronDown, ChevronUp, Dumbbell, Image as ImageIcon } from 'lucide-vue-next';
import type { Exercise } from '../../types/exercise';
import ExercisePhotos from './ExercisePhotos.vue';
import MuscleMap from './MuscleMap.vue';
import ExerciseDetails from './ExerciseDetails.vue';
import AlternativeExercises from './AlternativeExercises.vue';
import type { ActualSetInput, AthleteId, ExercisePrescription } from '../../types/workout';

const props = defineProps<{
  exercise: Exercise;
  orderIndex: number;
  prescription?: ExercisePrescription;
  selectedAthleteId: AthleteId;
  actualSets?: ActualSetInput[];
  isCompleted?: boolean;
  athleteNameOverride?: string;
  hideAthleteName?: boolean;
  allowedInputExerciseIds?: string[];
}>();

const emit = defineEmits<{
  (event: 'update-set', setIndex: number, set: ActualSetInput): void;
  (event: 'toggle-completed'): void;
}>();

const isExpanded = ref(false);
const isGuideExpanded = ref(false);
const athleteIds = computed<AthleteId[]>(() => [props.selectedAthleteId]);
const athleteNames = computed<Record<AthleteId, string>>(() => ({
  athlete_1: props.athleteNameOverride ?? 'Василь',
  athlete_2: 'Роман',
}));
const showActualInputs = computed(() =>
  (props.allowedInputExerciseIds ?? ['bench_press_paused', 'strict_barbell_curl']).includes(props.exercise.id),
);

function plannedReps(index: number, athleteId: AthleteId) {
  const set = props.prescription?.sets[index];
  return set?.athleteReps?.[athleteId] ?? set?.reps ?? '';
}

const exerciseRepsSummary = computed(() => {
  const sets = props.prescription?.sets;
  if (!sets?.some((set) => set.athleteReps)) {
    return props.exercise.reps;
  }
  const groups: { reps: string; count: number }[] = [];
  for (const set of sets) {
    const reps = set.athleteReps?.[props.selectedAthleteId] ?? set.reps;
    const lastGroup = groups[groups.length - 1];
    if (lastGroup?.reps === reps) {
      lastGroup.count += 1;
    } else {
      groups.push({ reps, count: 1 });
    }
  }
  return groups.map(({ count, reps }) => `${count}×${reps}`).join(' + ');
});

const prescriptionNote = computed(() => [
  props.prescription?.note,
  props.prescription?.athleteNotes?.[props.selectedAthleteId],
].filter(Boolean).join(' '));

function plannedSetDescription(index: number, athleteId: AthleteId) {
  const set = props.prescription?.sets[index];
  if (!set) {
    return '';
  }

  const athleteLoadNote = set.athleteLoadNotes?.[athleteId];
  const load = set.athleteLoads?.[athleteId];
  const loadSuffix = props.prescription?.loadUnit === 'per_dumbbell'
    ? ' кожна гантель'
    : props.prescription?.barbellTotalWeight || props.prescription?.loadUnit === 'barbell_total'
      ? ' загалом'
      : '';
  const weightText = load !== undefined
    ? `${load} кг${loadSuffix}`
    : set.sharedLoadKg !== undefined
      ? `${set.sharedLoadKg} кг${loadSuffix}`
      : athleteLoadNote ?? 'вага індивідуально';

  return `План: ${weightText} × ${plannedReps(index, athleteId)}${set.isOptional ? ' • підхід можна пропустити' : ''}`;
}

function toggleExpand() {
  isExpanded.value = !isExpanded.value;
}

function getPlannedSetDefaults(setIndex: number): ActualSetInput {
  const set = props.prescription?.sets[setIndex];
  const weightKg = set?.athleteLoads?.[props.selectedAthleteId] ?? set?.sharedLoadKg ?? 0;
  const repsText = set?.athleteReps?.[props.selectedAthleteId] ?? set?.reps ?? '';
  const reps = Number(String(repsText).match(/\d+/)?.[0] ?? 0);
  return {
    weightKg: Number.isFinite(weightKg) ? weightKg : 0,
    reps: Number.isFinite(reps) ? reps : 0,
  };
}

function getActualSet(setIndex: number): ActualSetInput {
  const existing = props.actualSets?.[setIndex];
  if (existing) {
    return existing;
  }
  return getPlannedSetDefaults(setIndex);
}

function updateActualSet(setIndex: number, patch: Partial<ActualSetInput>) {
  emit('update-set', setIndex, { ...getActualSet(setIndex), ...patch });
}

function updateNumberSet(setIndex: number, field: 'weightKg' | 'reps', event: Event) {
  const raw = (event.target as HTMLInputElement).value.trim();
  if (raw === '') {
    updateActualSet(setIndex, { [field]: 0 });
    return;
  }
  const value = Number(raw);
  updateActualSet(setIndex, { [field]: Number.isFinite(value) && value >= 0 ? value : 0 });
}

</script>

<template>
  <article class="exercise-card" :class="{ 'card-open': isExpanded, 'card-completed': isCompleted }">
    <header class="card-header-bar">
      <label class="exercise-check-label" :title="isCompleted ? 'Позначено як виконану' : 'Відмітити вправу виконаною'" @click.stop>
        <input
          type="checkbox"
          class="exercise-checkbox"
          :checked="Boolean(isCompleted)"
          :aria-label="`Відмітити вправу ${exercise.name} як виконану`"
          @change="emit('toggle-completed')"
        />
      </label>
      <button
        type="button"
        class="exercise-summary-button"
        :aria-expanded="isExpanded"
        :aria-controls="`exercise-details-${exercise.id}`"
        @click="toggleExpand"
      >
        <div class="header-left">
          <span class="order-num">{{ String(orderIndex).padStart(2, '0') }}</span>
          <div class="title-meta-wrap">
            <span class="exercise-name">{{ exercise.name }}</span>
            <span class="muscles-snippet">{{ exercise.targetMusclesText }}</span>
          </div>
        </div>

        <span class="header-right">
          <span class="sets-reps-pill">
            <template v-if="prescription">
              <span class="reps-range">{{ exerciseRepsSummary }}</span>
            </template>
            <template v-else>
              <span class="sets-count">{{ exercise.sets }}</span>
              <span class="times-symb">×</span>
              <span class="reps-range">{{ exercise.reps }}</span>
            </template>
          </span>
          <component :is="isExpanded ? ChevronUp : ChevronDown" :size="18" class="toggle-icon" />
        </span>
      </button>
    </header>

    <div
      v-if="isExpanded"
      :id="`exercise-details-${exercise.id}`"
      class="card-accordion-body"
    >
      <section v-if="prescription" class="set-log-section" :aria-label="`План підходів: ${exercise.name}`">
        <p v-if="prescription.isOptional" class="optional-exercise-label">Додаткова вправа — за наявності часу</p>
        <p v-if="prescriptionNote" class="prescription-note">{{ prescriptionNote }}</p>

        <div
          v-for="(_, setIndex) in prescription.sets"
          :key="`${exercise.id}-set-${setIndex}`"
          class="set-log-row"
        >
          <div class="set-plan">
            <strong>Підхід {{ setIndex + 1 }}</strong>
          </div>
          <div class="athlete-set-columns">
            <section
              v-for="athleteId in athleteIds"
              :key="athleteId"
              class="athlete-set-panel"
              :aria-label="`${athleteNames[athleteId]}, підхід ${setIndex + 1}`"
            >
              <div class="athlete-set-heading">
                <strong v-if="!hideAthleteName">{{ athleteNames[athleteId] }}</strong>
                <span>{{ plannedSetDescription(setIndex, athleteId) }}</span>
              </div>
              <div v-if="showActualInputs" class="set-fact-grid">
                <label>Вага, кг
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    :value="getActualSet(setIndex).weightKg || ''"
                    @input="updateNumberSet(setIndex, 'weightKg', $event)"
                  />
                </label>
                <label>Повторення
                  <input
                    type="number"
                    min="0"
                    step="1"
                    :value="getActualSet(setIndex).reps || ''"
                    @input="updateNumberSet(setIndex, 'reps', $event)"
                  />
                </label>
              </div>
            </section>
          </div>
        </div>
      </section>

      <!-- Collapsible How-To Guide (Photos, Muscles, Technique, Alternatives) -->
      <div class="guide-accordion">
        <button
          type="button"
          class="guide-toggle-btn"
          :class="{ open: isGuideExpanded }"
          :aria-expanded="isGuideExpanded"
          :aria-controls="`exercise-guide-${exercise.id}`"
          @click="isGuideExpanded = !isGuideExpanded"
        >
          <span class="guide-toggle-left">
            <ImageIcon :size="16" class="guide-icon" />
            <span>Як виконувати (фото, техніка, м’язи)</span>
          </span>
          <component :is="isGuideExpanded ? ChevronUp : ChevronDown" :size="16" class="guide-chevron" />
        </button>

        <div
          v-if="isGuideExpanded"
          :id="`exercise-guide-${exercise.id}`"
          class="guide-accordion-body"
        >
          <!-- Equipment Bar -->
          <div class="equipment-meta-strip">
            <Dumbbell :size="14" class="strip-icon" />
            <span>Необхідний інвентар: <strong>{{ exercise.equipment }}</strong></span>
          </div>

          <ExercisePhotos
            :illustration-id="exercise.illustrationId"
            :name="exercise.name"
          />

          <!-- 2. Dual Anatomical Human Body Map -->
          <MuscleMap
            :primary-muscle="exercise.primaryMuscle"
            :secondary-muscles="exercise.secondaryMuscles"
          />

          <!-- 3. Key Technique, Cues & Mistakes -->
          <ExerciseDetails :technique="exercise.technique" />

          <!-- 4. Practical Alternatives -->
          <AlternativeExercises :alternatives="exercise.alternatives" />
        </div>
      </div>
    </div>
  </article>
</template>

<style scoped>
.exercise-card {
  background: #FFFFFF;
  border: 1px solid #E2E8F0;
  border-radius: 18px;
  overflow: hidden;
  transition: all 0.22s cubic-bezier(0.16, 1, 0.3, 1);
  box-shadow: 0 4px 14px rgba(2, 132, 199, 0.05);
}

.exercise-card:hover {
  border-color: #BAE6FD;
  transform: translateY(-1px);
  box-shadow: 0 6px 18px rgba(2, 132, 199, 0.08);
}

.exercise-card.card-open {
  border-color: #0284C7;
  background: #FFFFFF;
  box-shadow: 0 8px 24px rgba(2, 132, 199, 0.12);
}

.exercise-card.card-completed,
.exercise-card.card-completed.card-open {
  background: #DCFCE7;
  border-color: #4ADE80;
  box-shadow: 0 6px 18px rgba(22, 163, 74, 0.14);
}

.exercise-card.card-completed .card-header-bar {
  background: #DCFCE7;
}

.exercise-card.card-completed .card-accordion-body {
  background: #ECFDF5;
  border-top-color: #86EFAC;
}

.exercise-card.card-completed .exercise-summary-button:hover {
  background: #BBF7D0;
}

.exercise-card.card-completed .order-num {
  background: #BBF7D0;
  border-color: #4ADE80;
  color: #166534;
}

.exercise-card.card-completed .sets-reps-pill {
  background: #BBF7D0;
  border-color: #4ADE80;
  color: #166534;
}

.exercise-card.card-completed .set-log-row {
  background: #F0FDF4;
  border-color: #86EFAC;
}

.exercise-check-label {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 4px;
  cursor: pointer;
  flex-shrink: 0;
}

.exercise-checkbox {
  width: 20px;
  height: 20px;
  margin: 0;
  accent-color: #16A34A;
  cursor: pointer;
}

.card-header-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px 12px 18px;
  background: #FFFFFF;
}

.set-log-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.prescription-note,
.optional-exercise-label {
  margin: 0;
  color: var(--text-secondary);
  font-size: 0.75rem;
  line-height: 1.4;
}

.optional-exercise-label {
  color: var(--accent-text);
  font-weight: 700;
}

.set-log-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 9px;
  background: var(--app-surface);
  border: 1px solid var(--border-accent);
  border-radius: 12px;
}

.set-plan {
  display: flex;
  color: var(--text-strong);
  font-size: 0.76rem;
}

.athlete-set-columns {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
}

.athlete-set-panel {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  width: 100%;
  gap: 4px;
  min-width: 0;
  padding: 9px;
  background: var(--app-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 10px;
}

.set-fact-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  width: 100%;
  gap: 6px;
  margin-top: 4px;
}

.set-fact-grid label,
.fact-check {
  color: var(--text-muted);
  font-size: 0.68rem;
  font-weight: 700;
}

.set-fact-grid input {
  width: 100%;
  box-sizing: border-box;
  margin-top: 3px;
  padding: 6px;
  border: 1px solid var(--border-accent);
  border-radius: 8px;
  background: var(--input-surface);
  color: var(--input-text);
  border-color: var(--input-border);
}

.set-fact-grid input:focus-visible {
  outline: 2px solid var(--border-focus);
  outline-offset: 1px;
}

.fact-check {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 2px;
}

.athlete-set-heading {
  display: flex;
  flex-direction: column;
  flex-wrap: wrap;
  gap: 4px;
  color: var(--text-strong);
  font-size: 0.76rem;
}

.athlete-set-heading span {
  color: var(--text-muted);
  font-size: 0.68rem;
}

.exercise-summary-button {
  min-width: 0;
  flex: 1;
  padding: 10px 12px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
  border: 0;
  border-radius: 12px;
  background: transparent;
  cursor: pointer;
  user-select: none;
  text-align: left;
  font: inherit;
}

.exercise-summary-button:hover {
  border-radius: 12px;
  background: #F8FBFE;
}

.exercise-summary-button:hover .exercise-name {
  color: #0284C7;
}

.exercise-summary-button:focus-visible {
  outline: 2px solid #0284C7;
  outline-offset: 3px;
  border-radius: 6px;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 1;
}

.order-num {
  font-family: inherit;
  font-size: 0.85rem;
  font-weight: 800;
  color: #0284C7;
  background: #E0F2FE;
  border: 1px solid #BAE6FD;
  width: 32px;
  height: 32px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.title-meta-wrap {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.exercise-name {
  margin: 0;
  font-size: 1.04rem;
  font-weight: 800;
  color: #0369A1;
  letter-spacing: -0.01em;
  line-height: 1.3;
}

.exercise-card.card-completed .exercise-name {
  color: #14532D;
}

.muscles-snippet {
  font-size: 0.76rem;
  color: #475569;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.header-right,
.sets-reps-pill {
  display: inline-flex;
  align-items: center;
}

.sets-reps-pill {
  background: #F0F7FD;
  border: 1px solid #BAE6FD;
  border-radius: 9px;
  padding: 5px 9px;
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  font-size: 0.85rem;
  font-weight: 800;
  color: #0369A1;
}

.times-symb {
  color: #7DD3FC;
  font-size: 0.75rem;
}

.toggle-icon {
  color: #64748B;
  transition: transform 0.2s;
}

.card-open .toggle-icon {
  color: #0284C7;
}

.card-accordion-body {
  border-top: 1px solid #E0F2FE;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  background: #F8FBFE;
  animation: slideDown 0.22s ease-out;
}

@keyframes slideDown {
  from { opacity: 0; transform: translateY(-6px); }
  to { opacity: 1; transform: translateY(0); }
}

.equipment-meta-strip {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.8rem;
  color: #334155;
  background: #FFFFFF;
  padding: 9px 12px;
  border-radius: 10px;
  border: 1px solid #BAE6FD;
}

.strip-icon {
  color: #0284C7;
}

.equipment-meta-strip strong {
  color: #0F172A;
}

.guide-accordion {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.guide-toggle-btn {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 12px;
  border: 1px solid var(--border-accent);
  background: var(--app-surface);
  color: var(--accent-text);
  font-size: 0.82rem;
  font-weight: 800;
  cursor: pointer;
  transition: background-color 0.2s ease, border-color 0.2s ease;
}

.guide-toggle-btn:hover,
.guide-toggle-btn.open {
  background: var(--accent-surface);
  border-color: var(--accent);
}

.guide-toggle-left {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.guide-icon,
.guide-chevron {
  flex-shrink: 0;
}

.guide-accordion-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
  animation: slideDown 0.2s ease-out;
}

@media (prefers-reduced-motion: reduce) {
  .exercise-card {
    transition: none;
  }
}

@media (max-width: 420px) {
  .card-header-bar {
    gap: 8px;
    padding: 10px 10px 10px 14px;
  }

  .exercise-summary-button {
    padding: 8px 10px;
    gap: 10px;
  }

  .header-right {
    gap: 6px;
  }

  .sets-reps-pill {
    padding: 4px 7px;
  }

}

@media (max-width: 620px) {
  .athlete-set-columns {
    gap: 6px;
  }

  .athlete-set-panel {
    padding: 7px;
  }

  .set-confirmations {
    grid-column: 1 / -1;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
  }
}
</style>
