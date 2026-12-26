<script setup lang="ts">
import { computed } from 'vue';
import type { MuscleId } from '../../types/exercise';
import { MUSCLE_GROUPS } from '../../data/muscleGroups';

const props = defineProps<{
  primaryMuscle: MuscleId;
  secondaryMuscles?: MuscleId[];
}>();

const MUSCLE_ROLES: Record<MuscleId, string> = {
  chest: 'Головний рушій у жимових рухах та зведенні рук',
  lats: 'Тяга вниз і до корпусу, стабілізація лопаток',
  upper_back: 'Зведення лопаток, опора плечового поясу та постава',
  shoulders: 'Стабілізація плечового суглоба та підйом рук',
  biceps: 'Згинання рук у ліктях і контроль супінації',
  triceps: 'Розгинання ліктя та потужне дотискання (локаут)',
  quads: 'Розгинання колін та силова робота ніг',
  hamstrings: 'Згинання колін і розгинання кульшового суглоба',
  glutes: 'Потужне розгинання таза та стабілізація корпусу',
  calves: 'Підошовне згинання стопи та стійкість гомілки',
  abs: 'Жорсткість корпусу, передача зусилля та захист попереку',
  mobility: 'Рухливість суглобів, еластичність зв’язок і відновлення',
};

const FRONT_MUSCLES = new Set<MuscleId>(['chest', 'shoulders', 'biceps', 'abs', 'quads', 'calves', 'mobility']);
const BACK_MUSCLES = new Set<MuscleId>(['upper_back', 'lats', 'shoulders', 'triceps', 'glutes', 'hamstrings', 'calves', 'mobility']);

const primaryInfo = computed(() => MUSCLE_GROUPS[props.primaryMuscle]);
const secondaryList = computed(() =>
  (props.secondaryMuscles ?? [])
    .filter((id) => id !== props.primaryMuscle)
    .map((m) => MUSCLE_GROUPS[m]),
);

const allActiveIds = computed<MuscleId[]>(() => [
  props.primaryMuscle,
  ...(props.secondaryMuscles ?? []),
]);

const frontHasActive = computed(() => allActiveIds.value.some((id) => FRONT_MUSCLES.has(id)));
const backHasActive = computed(() => allActiveIds.value.some((id) => BACK_MUSCLES.has(id)));

const uid = Math.random().toString(36).slice(2, 8);
const primaryFill = `url(#mPrimary-${uid})`;
const secondaryFill = `url(#mSecondary-${uid})`;
const glowFilter = `url(#mGlow-${uid})`;

function isPrimary(id: MuscleId): boolean {
  return props.primaryMuscle === id || props.primaryMuscle === 'mobility';
}

function isSecondary(id: MuscleId): boolean {
  return !isPrimary(id) && Boolean(props.secondaryMuscles?.includes(id));
}

function muscleClass(id: MuscleId): string {
  if (isPrimary(id)) return 'm-zone m-primary';
  if (isSecondary(id)) return 'm-zone m-secondary';
  return 'm-zone m-inactive';
}

function muscleStyle(id: MuscleId): Record<string, string> {
  if (isPrimary(id)) return { fill: primaryFill, filter: glowFilter };
  if (isSecondary(id)) return { fill: secondaryFill };
  return {};
}
</script>

<template>
  <section class="anatomy-widget" aria-label="Анатомія навантаження">
    <div class="anatomy-header">
      <div class="anatomy-title-wrap">
        <span class="anatomy-badge">АНАТОМІЯ НАВАНТАЖЕННЯ</span>
        <span class="anatomy-subtitle">Які м’язи працюють у цій вправі</span>
      </div>
      <div class="anatomy-legend">
        <span class="legend-pill legend-primary">
          <span class="dot"></span> Основний
        </span>
        <span v-if="secondaryList.length > 0" class="legend-pill legend-secondary">
          <span class="dot"></span> Синергісти
        </span>
      </div>
    </div>

    <!-- Dual Proportional Athletic Anatomy Diagrams -->
    <div class="figures-stage">
      <!-- FRONT VIEW -->
      <div class="figure-card" :class="{ 'figure-active': frontHasActive }">
        <span class="view-pill" :class="{ active: frontHasActive }">СПЕРЕДУ</span>
        <svg viewBox="0 0 200 370" class="anatomy-svg" aria-label="Анатомія тіла спереду">
          <defs>
            <linearGradient :id="`mPrimary-${uid}`" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#F87171" />
              <stop offset="100%" stop-color="#DC2626" />
            </linearGradient>
            <linearGradient :id="`mSecondary-${uid}`" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#FBBF24" />
              <stop offset="100%" stop-color="#D97706" />
            </linearGradient>
            <filter :id="`mGlow-${uid}`" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <!-- Unified Athletic Base Silhouette (Front) -->
          <path
            class="body-silhouette"
            d="M100,14 C111,14 118,22 118,34 C118,44 112,51 108,54 L109,64 L132,70 C144,73 151,81 154,95 L164,142 L173,182 C175,189 170,196 164,195 C159,194 157,188 155,182 L145,146 L136,110 L132,148 L128,176 C133,190 136,214 133,242 L127,276 L131,316 L128,346 C128,354 133,358 133,361 C133,364 117,364 115,358 L113,344 L109,296 L104,252 L100,206 L96,252 L91,296 L87,344 L85,358 C83,364 67,364 67,361 C67,358 72,354 72,346 L69,316 L73,276 L67,242 C64,214 67,190 72,176 L68,148 L64,110 L55,146 L45,182 C43,188 41,194 36,195 C30,196 25,189 27,182 L36,142 L46,95 C49,81 56,73 68,70 L91,64 L92,54 C88,51 82,44 82,34 C82,22 89,14 100,14 Z"
          />

          <!-- Upper Traps accent (front neck-shoulder) -->
          <path d="M90,62 L72,72 L86,74 L96,68 Z" :class="muscleClass('upper_back')" :style="muscleStyle('upper_back')" />
          <path d="M110,62 L128,72 L114,74 L104,68 Z" :class="muscleClass('upper_back')" :style="muscleStyle('upper_back')" />

          <!-- Front Deltoids (Shoulders) -->
          <path d="M68,72 C55,75 49,84 48,99 C56,102 64,97 69,88 C71,82 71,76 68,72 Z" :class="muscleClass('shoulders')" :style="muscleStyle('shoulders')" />
          <path d="M132,72 C145,75 151,84 152,99 C144,102 136,97 131,88 C129,82 129,76 132,72 Z" :class="muscleClass('shoulders')" :style="muscleStyle('shoulders')" />

          <!-- Pectorals (Chest) -->
          <path d="M98,74 C86,74 74,77 69,84 C67,95 70,108 79,112 C88,115 96,112 98,104 Z" :class="muscleClass('chest')" :style="muscleStyle('chest')" />
          <path d="M102,74 C114,74 126,77 131,84 C133,95 130,108 121,112 C112,115 104,112 102,104 Z" :class="muscleClass('chest')" :style="muscleStyle('chest')" />

          <!-- Biceps -->
          <path d="M48,102 C43,115 41,130 46,142 C53,142 59,134 62,120 C64,110 61,102 48,102 Z" :class="muscleClass('biceps')" :style="muscleStyle('biceps')" />
          <path d="M152,102 C157,115 159,130 154,142 C147,142 141,134 138,120 C136,110 139,102 152,102 Z" :class="muscleClass('biceps')" :style="muscleStyle('biceps')" />

          <!-- Abdominals (6-pack + obliques) -->
          <g :class="muscleClass('abs')" :style="muscleStyle('abs')">
            <rect x="85" y="116" width="13" height="14" rx="4" />
            <rect x="102" y="116" width="13" height="14" rx="4" />
            <rect x="86" y="133" width="12" height="14" rx="4" />
            <rect x="102" y="133" width="12" height="14" rx="4" />
            <rect x="87" y="150" width="11" height="15" rx="4" />
            <rect x="102" y="150" width="11" height="15" rx="4" />
            <path d="M74,118 C71,134 72,152 78,166 L83,164 C80,150 80,134 82,120 Z" />
            <path d="M126,118 C129,134 128,152 122,166 L117,164 C120,150 120,134 118,120 Z" />
          </g>

          <!-- Quadriceps -->
          <path d="M75,184 C84,184 95,190 96,216 C95,244 89,264 81,266 C72,262 68,236 69,208 C70,194 72,187 75,184 Z" :class="muscleClass('quads')" :style="muscleStyle('quads')" />
          <path d="M125,184 C116,184 105,190 104,216 C105,244 111,264 119,266 C128,262 132,236 131,208 C130,194 128,187 125,184 Z" :class="muscleClass('quads')" :style="muscleStyle('quads')" />

          <!-- Front Calves / Tibialis -->
          <path d="M76,286 C82,284 87,294 87,316 C86,332 82,340 77,338 C73,328 72,304 76,286 Z" :class="muscleClass('calves')" :style="muscleStyle('calves')" />
          <path d="M124,286 C118,284 113,294 113,316 C114,332 118,340 123,338 C127,328 128,304 124,286 Z" :class="muscleClass('calves')" :style="muscleStyle('calves')" />
        </svg>
      </div>

      <!-- BACK VIEW -->
      <div class="figure-card" :class="{ 'figure-active': backHasActive }">
        <span class="view-pill" :class="{ active: backHasActive }">ЗЗАДУ</span>
        <svg viewBox="0 0 200 370" class="anatomy-svg" aria-label="Анатомія тіла ззаду">
          <!-- Unified Athletic Base Silhouette (Back) -->
          <path
            class="body-silhouette"
            d="M100,14 C111,14 118,22 118,34 C118,44 112,51 108,54 L109,64 L132,70 C144,73 151,81 154,95 L164,142 L173,182 C175,189 170,196 164,195 C159,194 157,188 155,182 L145,146 L136,110 L132,148 L128,176 C133,190 136,214 133,242 L127,276 L131,316 L128,346 C128,354 133,358 133,361 C133,364 117,364 115,358 L113,344 L109,296 L104,252 L100,206 L96,252 L91,296 L87,344 L85,358 C83,364 67,364 67,361 C67,358 72,354 72,346 L69,316 L73,276 L67,242 C64,214 67,190 72,176 L68,148 L64,110 L55,146 L45,182 C43,188 41,194 36,195 C30,196 25,189 27,182 L36,142 L46,95 C49,81 56,73 68,70 L91,64 L92,54 C88,51 82,44 82,34 C82,22 89,14 100,14 Z"
          />

          <!-- Upper Back & Trapezius -->
          <path d="M91,58 L109,58 L128,74 L118,104 L100,122 L82,104 L72,74 Z" :class="muscleClass('upper_back')" :style="muscleStyle('upper_back')" />

          <!-- Rear Deltoids -->
          <path d="M68,73 C55,76 49,85 48,99 C56,102 65,97 70,88 C72,82 71,76 68,73 Z" :class="muscleClass('shoulders')" :style="muscleStyle('shoulders')" />
          <path d="M132,73 C145,76 151,85 152,99 C144,102 135,97 130,88 C128,82 129,76 132,73 Z" :class="muscleClass('shoulders')" :style="muscleStyle('shoulders')" />

          <!-- Triceps -->
          <path d="M48,102 C42,116 41,132 47,144 C54,143 60,134 62,120 C64,110 60,102 48,102 Z" :class="muscleClass('triceps')" :style="muscleStyle('triceps')" />
          <path d="M152,102 C158,116 159,132 153,144 C146,143 140,134 138,120 C136,110 140,102 152,102 Z" :class="muscleClass('triceps')" :style="muscleStyle('triceps')" />

          <!-- Latissimus Dorsi (Lats) -->
          <path d="M71,94 C78,108 88,120 97,128 L94,162 C82,158 74,144 70,124 C68,112 68,102 71,94 Z" :class="muscleClass('lats')" :style="muscleStyle('lats')" />
          <path d="M129,94 C122,108 112,120 103,128 L106,162 C118,158 126,144 130,124 C132,112 132,102 129,94 Z" :class="muscleClass('lats')" :style="muscleStyle('lats')" />

          <!-- Glutes -->
          <path d="M74,168 C84,166 96,168 98,180 C98,198 88,208 75,204 C68,196 68,178 74,168 Z" :class="muscleClass('glutes')" :style="muscleStyle('glutes')" />
          <path d="M126,168 C116,166 104,168 102,180 C102,198 112,208 125,204 C132,196 132,178 126,168 Z" :class="muscleClass('glutes')" :style="muscleStyle('glutes')" />

          <!-- Hamstrings -->
          <path d="M74,210 C84,212 94,212 95,228 C94,250 88,266 80,268 C72,262 69,240 70,220 Z" :class="muscleClass('hamstrings')" :style="muscleStyle('hamstrings')" />
          <path d="M126,210 C116,212 106,212 105,228 C106,250 112,266 120,268 C128,262 131,240 130,220 Z" :class="muscleClass('hamstrings')" :style="muscleStyle('hamstrings')" />

          <!-- Calves (Gastrocnemius) -->
          <path d="M75,282 C83,280 90,290 89,312 C88,330 82,340 77,338 C71,326 70,300 75,282 Z" :class="muscleClass('calves')" :style="muscleStyle('calves')" />
          <path d="M125,282 C117,280 110,290 111,312 C112,330 118,340 123,338 C129,326 130,300 125,282 Z" :class="muscleClass('calves')" :style="muscleStyle('calves')" />
        </svg>
      </div>
    </div>

    <!-- Clear Load Distribution Breakdown -->
    <div class="load-breakdown">
      <div class="load-row load-row-primary">
        <div class="load-row-top">
          <span class="load-name">{{ primaryInfo.name }}</span>
          <span class="load-tag tag-primary">Основний фокус</span>
        </div>
        <div class="load-bar-track">
          <div class="load-bar-fill fill-primary" style="width: 100%"></div>
        </div>
        <span class="load-role">{{ MUSCLE_ROLES[primaryInfo.id] }}</span>
      </div>

      <div
        v-for="sec in secondaryList"
        :key="sec.id"
        class="load-row load-row-secondary"
      >
        <div class="load-row-top">
          <span class="load-name">{{ sec.name }}</span>
          <span class="load-tag tag-secondary">Синергіст</span>
        </div>
        <div class="load-bar-track">
          <div class="load-bar-fill fill-secondary" style="width: 55%"></div>
        </div>
        <span class="load-role">{{ MUSCLE_ROLES[sec.id] }}</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.anatomy-widget {
  background: var(--app-surface);
  border: 1px solid var(--border-accent);
  border-radius: 16px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.anatomy-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 8px;
  border-bottom: 1px solid var(--border-subtle);
  padding-bottom: 9px;
}

.anatomy-title-wrap {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.anatomy-badge {
  font-size: 0.7rem;
  font-weight: 800;
  letter-spacing: 0.1em;
  color: var(--accent-text);
  text-transform: uppercase;
}

.anatomy-subtitle {
  font-size: 0.72rem;
  color: var(--text-muted);
}

.anatomy-legend {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.legend-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border-radius: 999px;
  font-size: 0.68rem;
  font-weight: 700;
}

.legend-primary {
  background: rgba(239, 68, 68, 0.14);
  border: 1px solid rgba(239, 68, 68, 0.45);
  color: #dc2626;
}

.legend-primary .dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #ef4444;
  box-shadow: 0 0 6px rgba(239, 68, 68, 0.7);
}

.legend-secondary {
  background: rgba(245, 158, 11, 0.14);
  border: 1px solid rgba(245, 158, 11, 0.45);
  color: #b45309;
}

.legend-secondary .dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #f59e0b;
}

:global(html[data-theme='dark']) .legend-primary {
  color: #fca5a5;
}

:global(html[data-theme='dark']) .legend-secondary {
  color: #fcd34d;
}

.figures-stage {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.figure-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 10px 6px;
  border-radius: 12px;
  background: var(--card-bg);
  border: 1px solid var(--border-subtle);
  opacity: 0.72;
  transition: opacity 0.2s ease, border-color 0.2s ease;
}

.figure-card.figure-active {
  opacity: 1;
  border-color: var(--border-accent);
}

.view-pill {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 0.64rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: var(--text-muted);
  background: var(--app-surface);
  border: 1px solid var(--border-subtle);
}

.view-pill.active {
  color: var(--accent-text);
  border-color: var(--border-accent);
  background: var(--accent-surface);
}

.anatomy-svg {
  width: 100%;
  max-width: 145px;
  height: 205px;
  overflow: visible;
}

.body-silhouette {
  fill: var(--muscle-neutral-fill);
  stroke: var(--muscle-neutral-stroke);
  stroke-width: 1.6;
  stroke-linejoin: round;
}

.m-zone {
  transition: fill 0.25s ease, opacity 0.25s ease;
}

.m-inactive {
  fill: transparent;
  stroke: var(--muscle-neutral-stroke);
  stroke-width: 0.7;
  stroke-opacity: 0.35;
}

.m-primary {
  fill: #ef4444;
  stroke: #b91c1c;
  stroke-width: 1.1;
}

.m-secondary {
  fill: #f59e0b;
  stroke: #b45309;
  stroke-width: 1;
  opacity: 0.92;
}

.load-breakdown {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.load-row {
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--card-bg);
  border: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.load-row-primary {
  border-left: 3px solid #ef4444;
}

.load-row-secondary {
  border-left: 3px solid #f59e0b;
}

.load-row-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.load-name {
  font-size: 0.8rem;
  font-weight: 800;
  color: var(--text-strong);
}

.load-tag {
  font-size: 0.65rem;
  font-weight: 800;
  padding: 2px 7px;
  border-radius: 999px;
  white-space: nowrap;
}

.tag-primary {
  background: rgba(239, 68, 68, 0.14);
  color: #dc2626;
}

.tag-secondary {
  background: rgba(245, 158, 11, 0.15);
  color: #b45309;
}

:global(html[data-theme='dark']) .tag-primary {
  color: #fca5a5;
}

:global(html[data-theme='dark']) .tag-secondary {
  color: #fcd34d;
}

.load-bar-track {
  width: 100%;
  height: 6px;
  border-radius: 999px;
  background: var(--app-surface);
  overflow: hidden;
}

.load-bar-fill {
  height: 100%;
  border-radius: 999px;
}

.fill-primary {
  background: linear-gradient(90deg, #ef4444, #f97316);
}

.fill-secondary {
  background: linear-gradient(90deg, #f59e0b, #fbbf24);
}

.load-role {
  font-size: 0.71rem;
  color: var(--text-muted);
  line-height: 1.3;
}
</style>
