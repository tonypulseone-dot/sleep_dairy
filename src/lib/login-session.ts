import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { and, eq, gt, isNotNull, lte, or } from 'drizzle-orm';
import { db } from '@/db';
import { loginSessions } from '@/db/schema';

const roles = {
  parentId: { cookie: 'sd_session', days: 180 },
  consultantId: { cookie: 'sd_pro', days: 30 },
};
type Role = keyof typeof roles;
const digest = (token: string) => createHash('sha256').update(token).digest('hex');

function matches(role: Role, token?: string) {
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return undefined;
  return and(eq(loginSessions.tokenHash, digest(token)), isNotNull(loginSessions[role]));
}

export async function sessionOwner(role: Role) {
  const match = matches(role, (await cookies()).get(roles[role].cookie)?.value);
  if (!match) return null;
  const [session] = await db.select({ id: loginSessions[role] }).from(loginSessions)
    .where(and(match, gt(loginSessions.expiresAt, new Date()))).limit(1);
  return session?.id ?? null;
}

export async function issueSession(role: Role, id: string) {
  const store = await cookies();
  const { cookie, days } = roles[role];
  const maxAge = days * 86400;
  const token = randomBytes(32).toString('hex');
  const previous = matches(role, store.get(cookie)?.value);
  await db.transaction(async tx => {
    await tx.delete(loginSessions).where(or(lte(loginSessions.expiresAt, new Date()), previous));
    await tx.insert(loginSessions).values({
      tokenHash: digest(token), [role]: id, expiresAt: new Date(Date.now() + maxAge * 1000),
    });
  });
  store.set(cookie, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge });
}

export async function endSession(role: Role) {
  const store = await cookies();
  const { cookie } = roles[role];
  const match = matches(role, store.get(cookie)?.value);
  if (match) await db.delete(loginSessions).where(match);
  store.delete(cookie);
}
