import Link from 'next/link';
import { redirect } from 'next/navigation';
import { and, eq, inArray } from 'drizzle-orm';
import { currentChild, currentParent } from '@/lib/session';
import { todayOf } from '@/lib/today';
import { localDate, shiftDate } from '@/lib/sleep-day';
import { gigachatConfigured } from '@/lib/gigachat';
import { db } from '@/db';
import { sleeps } from '@/db/schema';
import { PlanEditor } from '@/components/PlanEditor';
import { savePlan } from '../actions';

export default async function PlanPage() {
  const parent = await currentParent();
  if (!parent) redirect('/login');
  const child = await currentChild(parent.id);
  if (!child) redirect('/onboarding');
  const zone = { dayBoundary: child.dayBoundaryMinutes, nightFrom: child.nightFromMinutes, timeZone: parent.timeZone };
  const day = await todayOf(child.id, zone);
  const rows = await db
    .select({ startedAt: sleeps.startedAt, endedAt: sleeps.endedAt, kind: sleeps.kind, sleepDay: sleeps.sleepDay })
    .from(sleeps)
    .where(and(eq(sleeps.childId, child.id), inArray(sleeps.sleepDay, [day, shiftDate(day, 1)])));

  return (
    <main className="iosMain detail">
      <div className="screenBody">
        <header>
          <h1>Мой дневник</h1>
        </header>
        <div className="planLinks">
          <Link href="/day">История снов</Link>
          <Link href="/stats">Статистика</Link>
          <Link href="/activities">Чем заняться</Link>
          {child.feedingLog && <Link href="/feeding">Кормления</Link>}
          {gigachatConfigured() && <Link href="/import">Перенос снов</Link>}
        </div>
        <PlanEditor
          plan={child.sleepPlan}
          day={day}
          calendarDay={localDate(new Date(), parent.timeZone)}
          zone={parent.timeZone}
          rows={rows}
          onSave={savePlan}
        />
      </div>
    </main>
  );
}
