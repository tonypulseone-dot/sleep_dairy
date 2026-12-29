import { createHash } from 'node:crypto';
import { eq, lte, sql } from 'drizzle-orm';
import { db } from '@/db';
import { loginLimits } from '@/db/schema';
import { UserError } from './action-result';

// Shared across workers. An expired window is not extended by further failures.
export async function beginLogin(role: 'parent' | 'consultant', login: string) {
  const key = createHash('sha256').update(role + '/' + login).digest('hex');
  const now = new Date();
  const expiresAt = new Date(+now + 5 * 60_000);
  await db.delete(loginLimits).where(lte(loginLimits.expiresAt, now));
  const [row] = await db.insert(loginLimits).values({key, attempts: 1, expiresAt})
    .onConflictDoUpdate({target: loginLimits.key, set: { attempts: sql`${loginLimits.attempts} + 1` }})
    .returning({attempts: loginLimits.attempts});
  if (row.attempts > 10) throw new UserError('Много попыток входа. Повторите через пять минут.');
  return async () => { await db.delete(loginLimits).where(eq(loginLimits.key, key)); };
}
