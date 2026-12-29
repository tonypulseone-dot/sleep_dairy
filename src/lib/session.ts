import { endSession, issueSession, sessionOwner } from './login-session';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { db } from '@/db';
import { children, parents } from '@/db/schema';

export const setSessionCookie = (id: string) => issueSession('parentId', id);
export const clearSessionCookie = () => endSession('parentId');
export const currentParentId = () => sessionOwner('parentId');

export async function currentParent() {
  const id = await currentParentId();
  if (!id) return null;
  const [parent] = await db.select().from(parents).where(eq(parents.id, id)).limit(1);
  return parent ?? null;
}

/**
 * Ребёнок, с которым мама работает сейчас.
 * Пока один на маму — второй появится, когда попросят, а не «на всякий случай».
 */
export async function currentChild(parentId: string) {
  const [child] = await db
    .select()
    .from(children)
    .where(and(eq(children.parentId, parentId), isNull(children.archivedAt)))
    .orderBy(desc(children.createdAt))
    .limit(1);
  return child ?? null;
}

/** Заводит родителя по телеграм-аккаунту или возвращает существующего. */
export async function upsertParent(input: {
  telegramId: string;
  firstName?: string | null;
  timeZone?: string;
}) {
  const [existing] = await db
    .select()
    .from(parents)
    .where(eq(parents.telegramId, input.telegramId))
    .limit(1);
  if (existing) return existing;

  const [created] = await db
    .insert(parents)
    .values({
      telegramId: input.telegramId,
      firstName: input.firstName ?? null,
      timeZone: input.timeZone ?? 'Europe/Moscow',
    })
    .returning();
  return created;
}
