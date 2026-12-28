<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import {
  Calendar,
  Cloud,
  CloudOff,
  LogOut,
  Moon,
  RefreshCw,
  Sun,
  Wifi,
  WifiOff,
} from 'lucide-vue-next';
import { useTheme } from '../../composables/useTheme';
import { useAuth } from '../../composables/useAuth';
import { cloudSyncStatus } from '../../services/cloudSync';
import { isSupabaseConfigured } from '../../services/supabaseClient';

defineProps<{
  todayDateInfo: {
    formattedFullDate: string;
    weekdayName: string;
    dayAndMonth: string;
  };
}>();

const isOnline = ref<boolean>(
  typeof navigator !== 'undefined' ? navigator.onLine : true,
);
const { isDark, toggleTheme } = useTheme();
const { currentAccount, logout } = useAuth();

const statusLabel = computed(() => {
  if (!isOnline.value) return 'ОФЛАЙН';
  if (!isSupabaseConfigured) return 'В МЕРЕЖІ';
  if (cloudSyncStatus.value === 'syncing') return 'СИНХР...';
  if (cloudSyncStatus.value === 'synced') return '';
  if (cloudSyncStatus.value === 'error') return 'ЛОКАЛЬНО';
  return 'В МЕРЕЖІ';
});

const statusTitle = computed(() => {
  if (!isOnline.value)
    return 'Автономний режим (зберігається локально, синхронізується онлайн)';
  if (cloudSyncStatus.value === 'synced')
    return 'Дані синхронізовано з хмарою Supabase';
  if (cloudSyncStatus.value === 'syncing') return 'Синхронізація з хмарою...';
  if (cloudSyncStatus.value === 'error') return 'Тимчасово локальне збереження';
  return 'Підключено до мережі';
});

function updateOnlineStatus() {
  isOnline.value = navigator.onLine;
}

onMounted(() => {
  window.addEventListener('online', updateOnlineStatus);
  window.addEventListener('offline', updateOnlineStatus);
});

onUnmounted(() => {
  window.removeEventListener('online', updateOnlineStatus);
  window.removeEventListener('offline', updateOnlineStatus);
});
</script>

<template>
  <header class="app-top-header">
    <div class="brand-row">
      <!-- Brand Logo -->
      <div class="brand-badge">
        <div class="brand-icon-pod">
          <img src="/icon-192.png" alt="IronLog" class="brand-logo-img" />
        </div>
        <span class="brand-name">IRONLOG</span>
        <span class="brand-slash">//</span>
        <span class="brand-tag">DAILY</span>
      </div>

      <div class="header-actions">
        <button
          type="button"
          class="theme-toggle"
          :aria-label="
            isDark ? 'Увімкнути світлу тему' : 'Увімкнути темну тему'
          "
          :title="isDark ? 'Увімкнути світлу тему' : 'Увімкнути темну тему'"
          @click="toggleTheme"
        >
          <Sun v-if="isDark" :size="16" />
          <Moon v-else :size="16" />
        </button>

        <button
          v-if="currentAccount"
          type="button"
          class="theme-toggle"
          aria-label="Вийти з акаунта"
          title="Вийти з акаунта"
          @click="logout"
        >
          <LogOut :size="15" />
        </button>

        <!-- Online / Offline / Cloud Sync Pill -->
        <div
          class="network-status-pill"
          :class="{ offline: !isOnline || cloudSyncStatus === 'error' }"
          :title="statusTitle"
        >
          <span class="status-dot"></span>
          <RefreshCw
            v-if="isOnline && cloudSyncStatus === 'syncing'"
            :size="11"
          />
          <Cloud
            v-else-if="isOnline && cloudSyncStatus === 'synced'"
            :size="11"
          />
          <CloudOff
            v-else-if="isOnline && cloudSyncStatus === 'error'"
            :size="11"
          />
          <component :is="isOnline ? Wifi : WifiOff" v-else :size="11" />
          <span>{{ statusLabel }}</span>
        </div>
      </div>
    </div>

    <!-- Date Strip: Day of Week & Date -->
    <div class="date-strip">
      <div class="date-left">
        <Calendar :size="14" class="date-icon" />
        <span class="weekday">{{ todayDateInfo.weekdayName }},</span>
        <strong class="day-month">{{ todayDateInfo.dayAndMonth }}</strong>
      </div>
      <span class="mode-badge">ТРЕНУВАННЯ</span>
    </div>
  </header>
</template>

<style scoped>
.app-top-header {
  padding: 14px 18px 12px;
  background: rgba(255, 255, 255, 0.95);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border-bottom: 1px solid #bae6fd;
  position: sticky;
  top: 0;
  z-index: 50;
  display: flex;
  flex-direction: column;
  gap: 8px;
  box-shadow: 0 4px 16px rgba(2, 132, 199, 0.05);
}

.brand-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.brand-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 900;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #0f172a;
}

.brand-icon-pod {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  background: #e0f2fe;
  border: 1px solid #bae6fd;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  padding: 0;
}

.brand-logo-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.brand-name {
  font-size: 1.05rem;
  font-weight: 900;
  letter-spacing: 0.04em;
  color: #0f172a;
}

.brand-slash {
  color: #38bdf8;
  font-size: 0.85rem;
}

.brand-tag {
  color: #0284c7;
  font-size: 0.8rem;
  font-weight: 800;
  letter-spacing: 0.08em;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.theme-toggle {
  width: 32px;
  height: 32px;
  display: grid;
  place-items: center;
  border: 1px solid #bae6fd;
  border-radius: 50%;
  background: #e0f2fe;
  color: #0369a1;
  cursor: pointer;
  transition:
    background 0.18s ease,
    transform 0.18s ease,
    color 0.18s ease;
}

.theme-toggle:hover {
  background: #bae6fd;
  color: #0c4a6e;
  transform: rotate(-8deg);
}

.theme-toggle:focus-visible {
  outline: 2px solid #0284c7;
  outline-offset: 3px;
}

.network-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: #e0f2fe;
  border: 1px solid #bae6fd;
  color: #0369a1;
  border-radius: 999px;
  padding: 4px 8px;
  font-size: 0.65rem;
  font-weight: 800;
  letter-spacing: 0.04em;
}

.network-status-pill.offline {
  background: #fef2f2;
  border-color: #fecaca;
  color: #dc2626;
}

.status-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #0284c7;
}

.network-status-pill.offline .status-dot {
  background: #dc2626;
}

.date-strip {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.8rem;
  color: #64748b;
}

.date-left {
  display: flex;
  align-items: center;
  gap: 6px;
}

.date-icon {
  color: #0284c7;
}

.weekday {
  color: #64748b;
}

.day-month {
  color: #0f172a;
  font-weight: 700;
}

.mode-badge {
  font-size: 0.65rem;
  font-weight: 800;
  letter-spacing: 0.06em;
  color: #0369a1;
  background: #e0f2fe;
  padding: 2px 8px;
  border-radius: 6px;
  border: 1px solid #bae6fd;
}
</style>
