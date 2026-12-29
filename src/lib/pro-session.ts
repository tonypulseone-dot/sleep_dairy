import { endSession, issueSession, sessionOwner } from './login-session';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { consultants } from '@/db/schema';

export const setProSession = (id: string) => issueSession('consultantId', id);
export const clearProSession = () => endSession('consultantId');

export async function currentConsultant() {
  const id = await sessionOwner('consultantId');
  if (!id) return null;
  const [consultant] = await db.select().from(consultants).where(eq(consultants.id, id)).limit(1);
  return consultant ?? null;
}
