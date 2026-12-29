'use client';
import { useState } from 'react';
import Link from 'next/link';
import { BrandMark } from '@/components/BrandMark';
import { unwrap } from '@/lib/action-result';
import { accessDiary } from './actions';
import styles from '@/components/Pro.module.css';

export function ParentLogin() {
  const [mode, choose] = useState<'login' | 'register'>('login');
  const [busy, lock] = useState(false);
  const [error, warn] = useState('');
  return (
    <form
      className={styles.loginForm}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const data = new FormData(e.currentTarget);
        lock(true);
        warn('');
        try {
          unwrap(
            await accessDiary(
              mode,
              String(data.get('login')),
              String(data.get('password')),
              Intl.DateTimeFormat().resolvedOptions().timeZone,
            ),
          );
          window.location.replace('/');
        } catch (err) {
          warn(
            err instanceof Error && !err.message.includes('Server Components')
              ? err.message
              : 'Сервер не ответил. Повторите позже.',
          );
          lock(false);
        }
      }}
    >
      <BrandMark compact />
      <h1>{mode === 'login' ? 'Вход для родителей' : 'Новый дневник'}</h1>
      <p className={styles.hint}>
        {mode === 'login'
          ? 'Войдите по логину и паролю, чтобы открыть дневник малыша.'
          : 'Создаётся аккаунт на сервере. Сохраните логин и пароль в менеджере паролей.'}
      </p>
      <label className={styles.field}>
        <span>Логин</span>
        <input
          required
          name="login"
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="username"
          minLength={4}
          maxLength={40}
          placeholder="От 4 латинских букв или цифр"
        />
      </label>
      <label className={styles.field}>
        <span>Пароль</span>
        <input
          key={mode}
          required
          name="password"
          type="password"
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          minLength={10}
          maxLength={128}
          placeholder="Не менее 10 символов"
        />
      </label>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <button className={styles.primary} disabled={busy}>
        {busy ? 'Подождите…' : mode === 'login' ? 'Войти' : 'Создать дневник'}
      </button>
      <button
        type="button"
        className={styles.linkish}
        disabled={busy}
        onClick={() => {
          choose(mode === 'login' ? 'register' : 'login');
          warn('');
        }}
      >
        {mode === 'login' ? 'Создать новый дневник' : 'Уже есть аккаунт'}
      </button>
      <Link href="/welcome" className={styles.linkish}>
        Выбрать другую роль
      </Link>
      {mode !== 'login' && (
        <Link className={styles.hint} href="/privacy">
          Политика конфиденциальности
        </Link>
      )}
    </form>
  );
}
