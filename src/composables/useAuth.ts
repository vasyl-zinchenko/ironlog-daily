import { ref } from 'vue';
import { isSupabaseConfigured, supabase } from '../services/supabaseClient';

export type AuthAccount = 'admin' | 'koval' | 'yulia';

const AUTH_STORAGE_KEY = 'ironlog_auth_account_v1';

function isValidAccount(value: unknown): value is AuthAccount {
  return value === 'admin' || value === 'koval' || value === 'yulia';
}

function readStoredAccount(): AuthAccount | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (isValidAccount(raw)) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

const currentAccount = ref<AuthAccount | null>(readStoredAccount());

export function useAuth() {
  async function login(username: string, password: string): Promise<{ ok: boolean; error?: string }> {
    const normalizedLogin = username.trim().toLowerCase();
    const trimmedPass = password.trim();

    if (!normalizedLogin || !trimmedPass) {
      return { ok: false, error: 'Введіть логін та пароль.' };
    }

    if (!supabase || !isSupabaseConfigured) {
      return { ok: false, error: 'База даних не підключена (перевірте змінні середовища).' };
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { ok: false, error: 'Для входу в акаунт потрібне підключення до інтернету.' };
    }

    try {
      const { data, error } = await supabase.rpc('verify_ironlog_login', {
        p_username: normalizedLogin,
        p_password: trimmedPass,
      });

      if (error) {
        console.warn('Помилка перевірки входу:', error);
        return { ok: false, error: 'Не вдалося перевірити вхід. Спробуйте ще раз.' };
      }

      if (!isValidAccount(data)) {
        return { ok: false, error: 'Невірний логін або пароль.' };
      }

      currentAccount.value = data;
      try {
        localStorage.setItem(AUTH_STORAGE_KEY, data);
      } catch {
        // ignore storage errors
      }
      return { ok: true };
    } catch (error) {
      console.warn('Мережева помилка під час входу:', error);
      return { ok: false, error: 'Помилка з’єднання із сервером.' };
    }
  }

  function logout() {
    currentAccount.value = null;
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }

  return {
    currentAccount,
    login,
    logout,
  };
}
