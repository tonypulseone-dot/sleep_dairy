import Link from 'next/link';
import { redirect } from 'next/navigation';
import { and, asc, desc, eq, gte, isNotNull, isNull } from 'drizzle-orm';
import { db } from '@/db';
import { accessGrants, rhythmNorms, sleeps } from '@/db/schema';
import { IconChart, IconForward, IconMoon, IconSun, IconUser } from '@/components/Icons';
import { SexPrompt } from '@/components/SexPrompt';
import { defaultConsultant } from '@/lib/default-consultant';
import { SleepToggle } from '@/components/SleepToggle';
import { ageWords } from '@/lib/pro-format';
import { currentChild, currentParent } from '@/lib/session';
import { todayOf } from '@/lib/today';
import { ageInMonths, ownNapLength, ownNightLength, rhythmHint } from '@/lib/rhythm';
import { forecast } from '@/lib/plan';
import {
  localDate,
  formatDuration,
  openingNight,
  shiftDate,
  summarizeDay,
  type DayWindow,
} from '@/lib/sleep-day';

/** 85 → «1 ч 25 мин». */
function human(minutes: number): string {
  if (minutes < 60) return `${minutes} мин`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} ч` : `${hours} ч ${rest} мин`;
}

export default async function Home() {
  const parent = await currentParent();
  if (!parent) redirect('/welcome');

  const child = await currentChild(parent.id);
  if (!child) redirect('/onboarding');

  const window: DayWindow = {
    dayBoundary: child.dayBoundaryMinutes,
    nightFrom: child.nightFromMinutes,
    timeZone: parent.timeZone,
  };

  const now = new Date();
  const today = await todayOf(child.id, window, now);
  const weekAgo = shiftDate(today, -6);

  const [weekRows, openRows, endedRows, norms] = await Promise.all([
    db
      .select()
      .from(sleeps)
      .where(and(eq(sleeps.childId, child.id), gte(sleeps.sleepDay, weekAgo)))
      .orderBy(asc(sleeps.startedAt)),
    db
      .select()
      .from(sleeps)
      .where(and(eq(sleeps.childId, child.id), isNull(sleeps.endedAt)))
      .orderBy(desc(sleeps.startedAt))
      .limit(1),
    db
      .select()
      .from(sleeps)
      .where(and(eq(sleeps.childId, child.id), isNotNull(sleeps.endedAt)))
      .orderBy(desc(sleeps.endedAt))
      .limit(1),
    child.showRhythmHint ? db.select().from(rhythmNorms) : Promise.resolve([]),
  ]);

  const open = openRows[0] ?? null;
  const todayRows = weekRows.filter((row) => row.sleepDay === today);
  const records = todayRows.map((row) => ({ startedAt: row.startedAt, endedAt: row.endedAt }));
  const recordsOf = (sleepDay: string) =>
    weekRows
      .filter((row) => row.sleepDay === sleepDay)
      .map((row) => ({ startedAt: row.startedAt, endedAt: row.endedAt }));
  const totals = summarizeDay(today, records, window, now, openingNight(recordsOf(shiftDate(today, 1)), window));

  const weekDays = Array.from({ length: 7 }, (_, offset) => {
    const sleepDay = shiftDate(today, -offset);
    return summarizeDay(sleepDay, recordsOf(sleepDay), window, now, openingNight(recordsOf(shiftDate(sleepDay, 1)), window));
  });

  const hint = child.showRhythmHint
    ? rhythmHint(weekDays, norms, ageInMonths(child.birthDate, child.dueDate, now))
    : null;

  const wakeHintText = hint
    ? hint.source === 'own'
      ? `Обычно бодрствует около ${human(hint.min)}`
      : `В этом возрасте бодрствуют ${human(hint.min)} – ${human(hint.max)}. Это ориентир, а не мерка`
    : null;

  const pastDays = weekDays.slice(1);
  const sleepLength = open && child.showRhythmHint
    ? open.kind === 'night'
      ? ownNightLength(pastDays)
      : ownNapLength(pastDays)
    : null;
  const sleepHintText = sleepLength === null
    ? null
    : open?.kind === 'night'
      ? `Ночью обычно спит около ${human(sleepLength)}`
      : `Дневной сон обычно длится около ${human(sleepLength)}`;

  const predictions = forecast(child.sleepPlan, weekRows, today, window.timeZone, localDate(now, window.timeZone));
  const next = open ? predictions[0] : predictions.find((event) => event.at >= +now && event.label !== 'Пробуждение');
  const hintText = next ? `${next.label} · ориентир ${next.time}` : open ? sleepHintText : wakeHintText;

  const lastEnded = endedRows[0] ?? null;

  const consultant = await defaultConsultant();
  const [everGranted] = consultant
    ? await db
        .select({ id: accessGrants.id })
        .from(accessGrants)
        .where(and(eq(accessGrants.childId, child.id), eq(accessGrants.consultantId, consultant.id)))
        .limit(1)
    : [null];
  const askConsultant = consultant && !everGranted ? consultant : null;

  const STALE_AFTER_MINUTES = 20 * 60;
  const stale =
    open !== null && (now.getTime() - open.startedAt.getTime()) / 60000 > STALE_AFTER_MINUTES;

  const dateLabel = new Intl.DateTimeFormat('ru-RU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: parent.timeZone,
  }).format(now);

  const timeFmt = new Intl.DateTimeFormat('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: parent.timeZone,
  });
  const sinceDate = open ? open.startedAt : lastEnded?.endedAt ?? null;
  const sinceClock = sinceDate ? timeFmt.format(sinceDate) : null;
  const emptyDay = todayRows.length === 0;

  return (
    <main className="iosMain home">
      <div className="screenBody">
        <header>
          <div className="brand" role="img" aria-label="Спи уже." />
          <Link href="/settings" className="identity">
            <span>
              <strong>{child.name}</strong>
              <small>{ageWords(child.birthDate, new Date(localDate(now, parent.timeZone)))}</small>
            </span>
            <i>
              <IconUser size={21} />
            </i>
          </Link>
        </header>

        {child.sex === null && <SexPrompt name={child.name} />}

        {askConsultant && (
          <Link href={`/connect?c=${encodeURIComponent(askConsultant.slug)}`} className="panel inviteCard">
            <strong>{askConsultant.name} пока не видит ваш дневник</strong>
            <span>Открыть доступ, чтобы консультант видел сны малыша</span>
          </Link>
        )}

        <div className="todayDate">{dateLabel}</div>

        <SleepToggle
          sleepingSince={open ? open.startedAt.toISOString() : null}
          awakeSince={lastEnded?.endedAt ? lastEnded.endedAt.toISOString() : null}
          sinceClock={sinceClock}
          hint={hintText}
          stale={stale}
          sex={child.sex}
        />

        <Link href="/day" className="panel totals" aria-label="Открыть дневник за сегодня">
          <span className="wide">
            Сон за сутки <IconForward size={18} />
          </span>
          <span className="metric day">
            <span>
              <IconSun size={16} />
              Днём
            </span>
            <b>{emptyDay ? '—' : formatDuration(totals.daySleep)}</b>
          </span>
          <span className="metric night">
            <span>
              <IconMoon size={16} />
              Ночью
            </span>
            <b>{emptyDay ? '—' : formatDuration(totals.nightSleep)}</b>
          </span>
          <span className="metric total">
            <span>
              <IconChart size={16} />
              Всего
            </span>
            <b>{emptyDay ? '—' : formatDuration(totals.totalSleep)}</b>
          </span>
        </Link>
      </div>
    </main>
  );
}
