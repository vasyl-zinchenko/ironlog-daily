<script setup lang="ts">
import { CalendarDays, Dumbbell, TrendingUp, User } from 'lucide-vue-next';

export type NavTabId = 'workout' | 'schedule' | 'progress' | 'profile';

defineProps<{
  activeTab: NavTabId;
  showProfile?: boolean;
}>();

const emit = defineEmits<{
  (event: 'select', tab: NavTabId): void;
}>();
</script>

<template>
  <nav class="top-nav-bar" aria-label="Основна навігація">
    <button
      type="button"
      class="nav-pill nav-workout"
      :class="{ active: activeTab === 'workout' }"
      :aria-current="activeTab === 'workout' ? 'page' : undefined"
      @click="emit('select', 'workout')"
    >
      <Dumbbell :size="14" />
      <span>Тренування</span>
    </button>

    <button
      type="button"
      class="nav-pill nav-schedule"
      :class="{ active: activeTab === 'schedule' }"
      :aria-current="activeTab === 'schedule' ? 'page' : undefined"
      @click="emit('select', 'schedule')"
    >
      <CalendarDays :size="14" />
      <span>План днів</span>
    </button>

    <button
      type="button"
      class="nav-pill nav-progress"
      :class="{ active: activeTab === 'progress' }"
      :aria-current="activeTab === 'progress' ? 'page' : undefined"
      @click="emit('select', 'progress')"
    >
      <TrendingUp :size="14" />
      <span>Прогрес</span>
    </button>

    <button
      v-if="showProfile"
      type="button"
      class="nav-pill nav-profile"
      :class="{ active: activeTab === 'profile' }"
      :aria-current="activeTab === 'profile' ? 'page' : undefined"
      @click="emit('select', 'profile')"
    >
      <User :size="14" />
      <span>Профіль</span>
    </button>
  </nav>
</template>

<style scoped>
.top-nav-bar {
  position: sticky;
  top: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 9px 14px;
  background: var(--app-surface);
  border-bottom: 1px solid var(--border-subtle);
  overflow-x: auto;
  scrollbar-width: none;
}

.top-nav-bar::-webkit-scrollbar {
  display: none;
}

.nav-pill {
  flex: 1 1 auto;
  min-width: fit-content;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 8px 10px;
  border-radius: 12px;
  border: 1px solid transparent;
  font-size: 0.74rem;
  font-weight: 800;
  letter-spacing: 0.01em;
  white-space: nowrap;
  cursor: pointer;
  transition: transform 0.14s ease, box-shadow 0.18s ease, background-color 0.18s ease, border-color 0.18s ease;
}

.nav-pill:active {
  transform: scale(0.97);
}

/* 1. Тренування — спокійний небесно-синій */
.nav-workout {
  background: var(--nav-workout-bg);
  border-color: var(--nav-workout-border);
  color: var(--nav-workout-text);
}

.nav-workout.active {
  background: var(--nav-workout-active-bg);
  border-color: var(--nav-workout-active-border);
  color: #ffffff;
  box-shadow: 0 4px 12px rgba(2, 132, 199, 0.28);
}

/* 2. План днів — теплий бурштиновий */
.nav-schedule {
  background: var(--nav-schedule-bg);
  border-color: var(--nav-schedule-border);
  color: var(--nav-schedule-text);
}

.nav-schedule.active {
  background: var(--nav-schedule-active-bg);
  border-color: var(--nav-schedule-active-border);
  color: #ffffff;
  box-shadow: 0 4px 12px rgba(217, 119, 6, 0.28);
}

/* 3. Прогрес — свіжий смарагдовий */
.nav-progress {
  background: var(--nav-progress-bg);
  border-color: var(--nav-progress-border);
  color: var(--nav-progress-text);
}

.nav-progress.active {
  background: var(--nav-progress-active-bg);
  border-color: var(--nav-progress-active-border);
  color: #ffffff;
  box-shadow: 0 4px 12px rgba(22, 163, 74, 0.28);
}

/* 4. Профіль — м’який лавандово-фіолетовий */
.nav-profile {
  background: var(--nav-profile-bg);
  border-color: var(--nav-profile-border);
  color: var(--nav-profile-text);
}

.nav-profile.active {
  background: var(--nav-profile-active-bg);
  border-color: var(--nav-profile-active-border);
  color: #ffffff;
  box-shadow: 0 4px 12px rgba(126, 34, 206, 0.28);
}

@media (max-width: 420px) {
  .top-nav-bar {
    padding: 8px 10px;
    gap: 5px;
  }

  .nav-pill {
    padding: 7px 8px;
    font-size: 0.7rem;
  }
}
</style>
