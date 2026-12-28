<script setup lang="ts">
import { ref } from 'vue';
import { Lock, LogIn, User } from 'lucide-vue-next';
import { useAuth } from '../composables/useAuth';

const { login } = useAuth();

const username = ref('');
const password = ref('');
const errorMessage = ref<string | null>(null);
const isSubmitting = ref(false);

async function handleSubmit() {
  if (isSubmitting.value) return;
  errorMessage.value = null;
  isSubmitting.value = true;
  try {
    const result = await login(username.value, password.value);
    if (!result.ok) {
      errorMessage.value = result.error ?? 'Помилка входу.';
    }
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<template>
  <main class="login-page">
    <section class="login-card" aria-label="Вхід у програму тренувань">
      <div class="login-brand">
        <div class="brand-icon-pod">
          <img src="/icon-192.png" alt="IronLog" class="brand-logo-img" />
        </div>
        <h1>IRONLOG <span>DAILY</span></h1>
        <p>Персональна програма силової підготовки</p>
      </div>

      <form class="login-form" @submit.prevent="handleSubmit">
        <label class="field-group">
          <span><User :size="14" /> Логін</span>
          <input
            v-model="username"
            type="text"
            autocomplete="username"
            placeholder="Введіть логін"
            required
          />
        </label>

        <label class="field-group">
          <span><Lock :size="14" /> Пароль</span>
          <input
            v-model="password"
            type="password"
            autocomplete="current-password"
            placeholder="Введіть пароль"
            required
          />
        </label>

        <p v-if="errorMessage" class="login-error" role="alert">
          {{ errorMessage }}
        </p>

        <button type="submit" class="login-submit-btn" :disabled="isSubmitting">
          <LogIn :size="17" />
          <span>{{ isSubmitting ? 'Перевірка...' : 'Увійти' }}</span>
        </button>
      </form>
    </section>
  </main>
</template>

<style scoped>
.login-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: var(--stage-surface);
}

.login-card {
  width: 100%;
  max-width: 390px;
  background: var(--card-bg);
  border: 1px solid var(--border-accent);
  border-radius: 22px;
  padding: 28px 24px;
  box-shadow: var(--shadow-lg);
}

.login-brand {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  margin-bottom: 22px;
}

.brand-icon-pod {
  width: 52px;
  height: 52px;
  border-radius: 14px;
  background: var(--accent-surface);
  border: 1px solid var(--border-accent);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 10px;
  overflow: hidden;
  padding: 0;
}

.brand-logo-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.login-brand h1 {
  margin: 0;
  font-size: 1.35rem;
  font-weight: 900;
  letter-spacing: 0.04em;
  color: var(--text-strong);
}

.login-brand h1 span {
  color: var(--accent);
}

.login-brand p {
  margin: 4px 0 0;
  font-size: 0.82rem;
  color: var(--text-muted);
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-group span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.78rem;
  font-weight: 700;
  color: var(--text-secondary);
}

.field-group input {
  width: 100%;
  padding: 11px 13px;
  border-radius: 12px;
  border: 1px solid var(--input-border);
  background: var(--input-surface);
  color: var(--input-text);
  font: inherit;
  font-size: 0.95rem;
}

.field-group input:focus-visible {
  outline: 2px solid var(--border-focus);
  outline-offset: 1px;
}

.login-error {
  margin: 0;
  padding: 9px 12px;
  border-radius: 10px;
  background: rgba(220, 38, 38, 0.1);
  border: 1px solid rgba(220, 38, 38, 0.35);
  color: #dc2626;
  font-size: 0.82rem;
  font-weight: 600;
  text-align: center;
}

.login-submit-btn {
  margin-top: 4px;
  width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 13px 18px;
  border: none;
  border-radius: 14px;
  background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%);
  color: #ffffff;
  font-size: 0.95rem;
  font-weight: 800;
  cursor: pointer;
  box-shadow: var(--shadow-btn);
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.login-submit-btn:hover {
  transform: translateY(-1px);
}

.login-submit-btn:active {
  transform: translateY(1px);
}
</style>
