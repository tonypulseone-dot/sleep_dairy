'use client';
import { useState } from 'react';
import { unwrap } from '@/lib/action-result';
import { accessDiary } from './actions';
import styles from '@/components/Pro.module.css';

export function ParentLogin({link=false}:{link?:boolean}) {
  const [mode,choose]=useState<'login'|'register'|'link'>(link?'link':'login');
  const [busy,lock]=useState(false);
  const [error,warn]=useState('');
  return <form className={styles.loginForm} onSubmit={async e=>{
    e.preventDefault();
    if(busy)return;
    const data=new FormData(e.currentTarget);
    lock(true);warn('');
    try {
      unwrap(await accessDiary(mode,String(data.get('login')),String(data.get('password')),Intl.DateTimeFormat().resolvedOptions().timeZone));
      window.location.replace(link?'/settings':'/');
    } catch (e) { warn(e instanceof Error && !e.message.includes('Server Components')?e.message:'Сервер не ответил. Повторите позже.');lock(false); }
  }}>
    <h1>{link?'Вход с другого устройства':mode==='login'?'Вход для родителей':'Новый дневник'}</h1>
    <p className={styles.hint}>{link?'Придумайте логин и пароль. С ними на iPhone откроется этот же дневник.':
      mode==='login'?'Уже ведёте дневник в Telegram? Задайте логин и пароль в его настройках.':
      'Создаётся отдельный дневник на сервере. Сохраните логин и пароль в менеджере паролей.'}</p>
    <label className={styles.field}><span>Логин</span>
      <input required name="login" autoCapitalize="none" autoCorrect="off" autoComplete="username" minLength={4} maxLength={40} placeholder="От 4 латинских букв или цифр"/>
    </label>
    <label className={styles.field}><span>Пароль</span>
      <input key={mode} required name="password" type="password" autoComplete={mode==='login'?'current-password':'new-password'} minLength={10} maxLength={128} placeholder="Не менее 10 символов"/>
    </label>
    {error && <p role="alert" className={styles.error}>{error}</p>}
    <button className={styles.primary} disabled={busy}>{busy?'Подождите…':link?'Подключить вход':mode==='login'?'Войти':'Создать дневник'}</button>
    {!link && <button type="button" className={styles.linkish} disabled={busy} onClick={()=>{choose(mode==='login'?'register':'login');warn('')}}>
      {mode==='login'?'Создать новый дневник':'Уже есть аккаунт'}
    </button>}
    {mode!=='login' && <a className={styles.hint} href="/privacy">Политика конфиденциальности</a>}
  </form>;
}
