'use server';

import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { parents, parentLogins } from '@/db/schema';
import { currentParent, setSessionCookie, clearSessionCookie } from '@/lib/session';
import { guard, UserError } from '@/lib/action-result';
import { hashPassword, verifyPassword } from '@/lib/password';
import { beginLogin } from '@/lib/login-limit';

export async function accessDiary(mode: 'login'|'register'|'link', identifier: string, password: string, zone: string) {
  return guard(async () => {
    const login = typeof identifier === 'string' ? identifier.trim().toLowerCase() : '';
    if (!/^[a-z0-9][a-z0-9._-]{3,39}$/.test(login)) throw new UserError('Логин от 4 до 40 символов. Используйте латинские буквы и цифры.');
    if (typeof password !== 'string' || password.length < 10 || password.length > 128)
      throw new UserError('Пароль должен содержать от 10 до 128 символов.');
    if (mode !== 'login' && mode !== 'register' && mode !== 'link') throw new UserError('Выберите способ входа.');
    const parent = await currentParent();
    if (mode === 'link' && !parent?.telegramId) throw new UserError('Откройте настройки дневника в Telegram.');
    if (mode !== 'link' && parent) throw new UserError('Сначала выйдите из текущего аккаунта.');
    const done = await beginLogin('parent',login);
    if (mode === 'login') {
      const [row] = await db.select().from(parentLogins).where(eq(parentLogins.login,login)).limit(1);
      const valid = verifyPassword(password, row?.passwordHash ?? ('scrypt:'+'0'.repeat(32)+':'+'0'.repeat(128)));
      if (!row || !valid) throw new UserError('Неверный логин или пароль.');
      await setSessionCookie(row.parentId);
    } else {
      let timeZone = 'Europe/Moscow';
      try {
        if (typeof zone === 'string' && zone.length < 80) timeZone = new Intl.DateTimeFormat('ru', {timeZone: zone}).resolvedOptions().timeZone;
      } catch { /* The parent can adjust the time zone in settings. */ }
      const passwordHash = hashPassword(password);
      const owner = await db.transaction(async tx => {
        const id = parent?.id ?? (await tx.insert(parents).values({timeZone}).returning({id:parents.id}))[0].id;
        const [created] = await tx.insert(parentLogins).values({parentId:id,login,passwordHash})
          .onConflictDoNothing().returning({id:parentLogins.parentId});
        if (!created) throw new UserError('Логин уже занят или дневник уже подключён.');
        return id;
      });
      if (!parent) await setSessionCookie(owner);
    }
    await done();
    return {ok:true};
  });
}

export async function parentLogout() {
  await clearSessionCookie();
  redirect('/login');
}
