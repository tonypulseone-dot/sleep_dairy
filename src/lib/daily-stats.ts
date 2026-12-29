/**
 * Статистика по дням: четыре цифры суток — бодрствование, дневной, ночной и
 * суточный сон — день за днём, чтобы мама и Виктория одним взглядом видели
 * динамику («дневной сон за пять дней уменьшился»).
 *
 * Сутки — как в остальном дневнике (см. sleep-day.ts): ночь, которой они
 * начинаются, дневные сны и бодрствование до ухода в следующую ночь.
 * Сегодняшние сутки ещё идут: их цифры показываем, но в среднее, минимум,
 * максимум они не идут.
 */
import { diaryColumns } from './consultant-table';
import {
  durationMinutes,
  openingNight,
  summarizeDay,
  type DayWindow,
  type SleepRecord,
} from '@/lib/sleep-day';

export type MetricKey = 'wake' | 'day' | 'night' | 'total';

export const METRIC_KEYS: MetricKey[] = ['wake', 'day', 'night', 'total'];

export interface StatDay {
  sleepDay: string;
  isToday: boolean;
  complete: boolean;
  /** Записей за сутки нет — цифр нет, это пропуск, а не ноль. */
  empty: boolean;
  /** Минуты. */
  values: Record<MetricKey, number>;
}

export interface StatRecord extends SleepRecord {
  sleepDay: string;
}

/** Больше 16 часов «бодрствует сейчас» — это пропуск в записях (как на экране дня). */
const MAX_CURRENT_WAKE = 16 * 60;

export function dailyStats(input: {
  /** Сутки периода по порядку, от старых к новым. */
  days: string[];
  records: StatRecord[];
  window: DayWindow;
  today: string;
  now: Date;
}): StatDay[] {
  if (!input.days.length) return [];
  const byDay = new Map<string, StatRecord[]>();
  for (const record of input.records) {
    const list = byDay.get(record.sleepDay) ?? [];
    list.push(record);
    byDay.set(record.sleepDay, list);
  }

  const until = nextDate(input.days.at(-1)!);
  const period = input.records.filter(r => r.sleepDay >= input.days[0] && r.sleepDay <= until);
  const columns = diaryColumns(input.days, period, input.window, input.now);
  return input.days.map((sleepDay, index) => {
    const column = columns[index];
    const rows = [...(byDay.get(sleepDay) ?? [])].sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
    const isToday = sleepDay === input.today;
    if (rows.length === 0) {
      return { sleepDay, isToday, complete: false, empty: true, values: { wake: 0, day: 0, night: 0, total: 0 } };
    }
    const nextNight = openingNight(byDay.get(nextDate(sleepDay)) ?? [], input.window);
    const totals = summarizeDay(sleepDay, rows, input.window, input.now, nextNight);

    // Сегодня, пока малыш не уснул, идёт и текущее бодрствование — как на экране дня.
    let current = 0;
    const last = rows.at(-1);
    if (isToday && !nextNight && last?.endedAt) {
      const minutes = durationMinutes(last.endedAt, null, input.now);
      if (minutes < MAX_CURRENT_WAKE) current = minutes;
    }

    return {
      sleepDay,
      isToday,
      complete: sleepDay < input.today && column.complete,
      empty: false,
      values: {
        wake: column.complete ? column.awake! : totals.totalWake + current,
        day: totals.daySleep,
        night: totals.nightSleep,
        total: totals.totalSleep,
      },
    };
  });
}

export interface MetricSummary {
  /** По завершённым суткам с записями; null — таких нет. */
  average: number | null;
  min: number | null;
  max: number | null;
}

/** Сутки, которые идут в среднее: закончились и записаны. */
export function isComplete(day: StatDay): boolean {
  return day.complete;
}

export function summarizeMetric(days: StatDay[], key: MetricKey): MetricSummary {
  const values = days.filter(isComplete).map((day) => day.values[key]);
  if (values.length === 0) return { average: null, min: null, max: null };
  return {
    average: Math.round(values.reduce((sum, value) => sum + value, 0) / values.length),
    min: Math.min(...values),
    max: Math.max(...values),
  };
}

/** Сутки периода: `count` дней, заканчивая `last`, от старых к новым. */
export function periodDays(last: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => shift(last, index - (count - 1)));
}

function nextDate(date: string): string {
  return shift(date, 1);
}

function shift(date: string, days: number): string {
  const at = new Date(`${date}T12:00:00Z`);
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
}
