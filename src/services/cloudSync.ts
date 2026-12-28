import { ref } from 'vue';
import type { AuthAccount } from '../composables/useAuth';
import { isSupabaseConfigured, supabase } from './supabaseClient';

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export const cloudSyncStatus = ref<CloudSyncStatus>('idle');
export const cloudLastSyncedAt = ref<string | null>(null);

let activePushCallback: (() => void) | null = null;

export function triggerActiveAccountPush() {
  activePushCallback?.();
}

const UPDATED_AT_KEY_PREFIX = 'ironlog_cloud_updated_at_v1_';
const BODYWEIGHT_STORAGE_KEY = 'ironlog_athlete_bodyweights_v1';
const MULTIREP_REPS_STORAGE_KEY = 'ironlog_multirep_reps_v1';

export interface CloudAccountEnvelope<T> {
  program: T;
  bodyweights?: Record<string, number>;
  multirepReps?: Record<string, Record<number, number>>;
}

function readJsonRecord(key: string): Record<string, unknown> {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? '{}');
    return typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

export function readAccountAuxData(keys: string[]): {
  bodyweights: Record<string, number>;
  multirepReps: Record<string, Record<number, number>>;
} {
  const allBw = readJsonRecord(BODYWEIGHT_STORAGE_KEY);
  const allMr = readJsonRecord(MULTIREP_REPS_STORAGE_KEY);
  const bodyweights: Record<string, number> = {};
  const multirepReps: Record<string, Record<number, number>> = {};

  for (const k of keys) {
    const bw = allBw[k];
    if (typeof bw === 'number' && Number.isFinite(bw)) bodyweights[k] = bw;
    const mr = allMr[k];
    if (typeof mr === 'object' && mr !== null && !Array.isArray(mr)) {
      multirepReps[k] = mr as Record<number, number>;
    }
  }
  return { bodyweights, multirepReps };
}

export function mergeAccountAuxData(aux?: {
  bodyweights?: Record<string, number>;
  multirepReps?: Record<string, Record<number, number>>;
}) {
  if (!aux) return;
  try {
    if (aux.bodyweights && Object.keys(aux.bodyweights).length > 0) {
      const currBw = readJsonRecord(BODYWEIGHT_STORAGE_KEY);
      localStorage.setItem(BODYWEIGHT_STORAGE_KEY, JSON.stringify({ ...currBw, ...aux.bodyweights }));
    }
    if (aux.multirepReps && Object.keys(aux.multirepReps).length > 0) {
      const currMr = readJsonRecord(MULTIREP_REPS_STORAGE_KEY);
      localStorage.setItem(MULTIREP_REPS_STORAGE_KEY, JSON.stringify({ ...currMr, ...aux.multirepReps }));
    }
  } catch {
    // ignore storage errors
  }
}

export function getLocalUpdatedAt(accountId: AuthAccount): string | null {
  try {
    return localStorage.getItem(`${UPDATED_AT_KEY_PREFIX}${accountId}`);
  } catch {
    return null;
  }
}

export function setLocalUpdatedAt(accountId: AuthAccount, iso: string) {
  try {
    localStorage.setItem(`${UPDATED_AT_KEY_PREFIX}${accountId}`, iso);
  } catch {
    // ignore
  }
}

export async function pullAccountState<T>(
  accountId: AuthAccount,
): Promise<{ state: CloudAccountEnvelope<T>; updatedAt: string } | null> {
  if (!supabase || !isSupabaseConfigured) return null;
  const { data, error } = await supabase
    .from('ironlog_account_states')
    .select('state, updated_at')
    .eq('account_id', accountId)
    .maybeSingle();

  if (error) {
    throw error;
  }
  if (!data || !data.state) return null;
  return {
    state: data.state as CloudAccountEnvelope<T>,
    updatedAt: String(data.updated_at),
  };
}

export async function pushAccountState<T>(
  accountId: AuthAccount,
  payload: CloudAccountEnvelope<T>,
  updatedAt: string,
): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured) return false;
  const { error } = await supabase
    .from('ironlog_account_states')
    .upsert(
      {
        account_id: accountId,
        state: payload,
        updated_at: updatedAt,
      },
      { onConflict: 'account_id' },
    );

  if (error) {
    throw error;
  }
  return true;
}

export function createAccountSyncController<T>(
  accountId: AuthAccount,
  options: {
    auxKeys: string[];
    getLocalProgramState: () => T;
    applyRemoteProgramState: (programState: T) => void;
  },
) {
  let pushTimer: ReturnType<typeof setTimeout> | null = null;
  let inFlight = false;

  function buildEnvelope(): CloudAccountEnvelope<T> {
    const aux = readAccountAuxData(options.auxKeys);
    return {
      program: options.getLocalProgramState(),
      bodyweights: aux.bodyweights,
      multirepReps: aux.multirepReps,
    };
  }

  async function syncNow() {
    if (!isSupabaseConfigured || !supabase) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      cloudSyncStatus.value = 'offline';
      return;
    }
    if (inFlight) return;
    inFlight = true;
    cloudSyncStatus.value = 'syncing';

    try {
      const localUpdatedAt = getLocalUpdatedAt(accountId);
      const remote = await pullAccountState<T>(accountId);
      const localMs = localUpdatedAt ? Date.parse(localUpdatedAt) : 0;
      const remoteMs = remote?.updatedAt ? Date.parse(remote.updatedAt) : 0;

      if (remote && remote.state?.program && remoteMs > localMs) {
        mergeAccountAuxData(remote.state);
        options.applyRemoteProgramState(remote.state.program);
        setLocalUpdatedAt(accountId, remote.updatedAt);
        cloudLastSyncedAt.value = remote.updatedAt;
        cloudSyncStatus.value = 'synced';
      } else {
        const pushTime = localUpdatedAt ?? new Date().toISOString();
        if (!remote || localMs > remoteMs) {
          await pushAccountState(accountId, buildEnvelope(), pushTime);
          setLocalUpdatedAt(accountId, pushTime);
        }
        cloudLastSyncedAt.value = pushTime;
        cloudSyncStatus.value = 'synced';
      }
    } catch (error) {
      console.warn(`[IronLog Sync:${accountId}] Помилка синхронізації:`, error);
      cloudSyncStatus.value = typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error';
    } finally {
      inFlight = false;
    }
  }

  function schedulePush() {
    const nowIso = new Date().toISOString();
    setLocalUpdatedAt(accountId, nowIso);

    if (!isSupabaseConfigured || !supabase) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      cloudSyncStatus.value = 'offline';
      return;
    }

    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        cloudSyncStatus.value = 'offline';
        return;
      }
      cloudSyncStatus.value = 'syncing';
      try {
        const ts = getLocalUpdatedAt(accountId) ?? new Date().toISOString();
        await pushAccountState(accountId, buildEnvelope(), ts);
        cloudLastSyncedAt.value = ts;
        cloudSyncStatus.value = 'synced';
      } catch (error) {
        console.warn(`[IronLog Sync:${accountId}] Не вдалося зберегти в хмару:`, error);
        cloudSyncStatus.value = typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error';
      }
    }, 800);
  }

  function handleOnline() {
    void syncNow();
  }

  function handleVisibilityChange() {
    if (document.visibilityState === 'visible') {
      void syncNow();
    }
  }

  function attach() {
    activePushCallback = schedulePush;
    void syncNow();
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }

  function detach() {
    if (activePushCallback === schedulePush) {
      activePushCallback = null;
    }
    if (pushTimer) clearTimeout(pushTimer);
    window.removeEventListener('online', handleOnline);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  }

  return {
    syncNow,
    schedulePush,
    attach,
    detach,
  };
}
