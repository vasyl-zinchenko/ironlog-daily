import { ref } from 'vue';

export type AuthAccount = 'admin' | 'koval' | 'yulia';

const AUTH_STORAGE_KEY = 'ironlog_auth_account_v1';

const LOGIN_CREDENTIALS: Record<string, { account: AuthAccount; password: string }> = {
  admin: { account: 'admin', password: 'a123456' },
  koval: { account: 'koval', password: 'koval' },
  yuliia: { account: 'yulia', password: 'yuliia' },
};

function readStoredAccount(): AuthAccount | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (raw === 'admin' || raw === 'koval' || raw === 'yulia') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

const currentAccount = ref<AuthAccount | null>(readStoredAccount());

export function useAuth() {
  function login(username: string, password: string): { ok: boolean; error?: string } {
    const normalizedLogin = username.trim().toLowerCase();
    const trimmedPass = password.trim();
    const match = LOGIN_CREDENTIALS[normalizedLogin];

    if (!match || match.password !== trimmedPass) {
      return { ok: false, error: 'Невірний логін або пароль.' };
    }

    currentAccount.value = match.account;
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, match.account);
    } catch {
      // ignore storage errors
    }
    return { ok: true };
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
