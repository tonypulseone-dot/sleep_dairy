import { validPlan, type SleepPlan } from '../../src/lib/plan';
import { validDate, currentSleepDay, sleepDayFor, sleepKindOf, type DayWindow } from '../../src/lib/sleep-day';
import type { ThemePref } from '../../src/lib/theme';

export type Entry = { start: number; end: number | null };
export type Diary = {
  records: Entry[];
  birth: string;
  plan: SleepPlan | null;
  name: string;
  sex: 'boy' | 'girl';
  theme: ThemePref | 'system';
  morning: string;
  night: string;
};

export const empty: Diary = {
  birth: '', plan: null, name: '', sex: 'boy', records: [], theme: 'auto', morning: '06:00', night: '19:00',
};

interface Bridge {
  postMessage(body: {action: string; data?: string}): Promise<unknown>;
}
const native = (globalThis as {webkit?: {messageHandlers?: {diary?: Bridge}}}).webkit?.messageHandlers?.diary;
const key = 'stillup.phone.1';

let lastRead: string | null = null;
export class StaleDiaryError extends Error {}

export function parseDiary(raw: string): Diary {
  const item = JSON.parse(raw);
  if (!Array.isArray(item?.records)) throw Error('Ошибка чтения');
  const data: Diary = {...empty, ...item};
  const time = (s: string) => typeof s === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s);
  const stamp = (n: number) => Number.isSafeInteger(n) && n >= -62135596800000 && n < 253402300800000;
  if (!time(data.morning) || !time(data.night) || data.morning >= data.night ||
      typeof data.name !== 'string' || !['boy','girl'].includes(data.sex) ||
      !['auto','light','dark','system'].includes(data.theme) || (data.plan !== null && !validPlan(data.plan)) ||
      typeof data.birth !== 'string' || (data.birth !== '' && !validDate(data.birth))) {
    throw Error('Ошибка настроек');
  }
  let until = -Infinity;
  for (const row of data.records) {
    if (!row || !stamp(row.start) || row.start < until ||
        (row.end !== null && (!stamp(row.end) || row.end <= row.start))) throw Error('Ошибка записи сна');
    until = row.end ?? Infinity;
  }
  return data;
}

export async function readDiary(): Promise<Diary> {
  if (!native && navigator.userAgent.includes('StillupNative/')) throw Error('Хранилище недоступно');
  const raw = native ? await native.postMessage({action: 'read'}) : localStorage.getItem(key);
  if (raw === null || (native && raw === '')) { lastRead = null; return empty; }
  const diary = parseDiary(String(raw));
  lastRead = String(raw);
  return diary;
}

export async function writeDiary(diary: Diary | null) {
  const raw = diary ? JSON.stringify(diary) : null;
  if (raw !== null) parseDiary(raw);
  if (native) {
    await native.postMessage(raw ? {action: 'save', data: raw} : {action: 'clear'});
  } else {
    if (localStorage.getItem(key) !== lastRead) throw new StaleDiaryError('Дневник изменён в другой вкладке. Обновите страницу.');
    if (raw) localStorage.setItem(key, raw);
    else localStorage.removeItem(key);
  }
  lastRead = raw;
}

export async function share(text: string) {
  if (native) await native.postMessage({action:'share', data:text});
  else if (navigator.share) await navigator.share({text});
  else {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
    link.download = 'stillup.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  }
}

export function changeRecord(records: Entry[], old: Entry | null, next: Entry | null, now: number): Entry[] {
  const rest = records.filter(r => r !== old);
  if (!next) return rest;
  const {start, end} = next;
  if (!Number.isFinite(start) || (end !== null && !Number.isFinite(end))) throw Error('Укажите дату и время');
  if (start > now || (end !== null && end > now)) throw Error('Время ещё не наступило');
  if (end !== null && end <= start) throw Error('Пробуждение должно быть позже засыпания');
  if (rest.some(r => start < (r.end ?? Infinity) && (end ?? Infinity) > r.start))
    throw Error('Это время пересекается с другим сном');
  return [...rest, next].sort((a,b) => a.start-b.start);
}

export function dated(records: Entry[], zone: DayWindow, now: Date) {
  const rows = records.map(raw => {
    const startedAt = new Date(raw.start);
    const endedAt = raw.end === null ? null : new Date(raw.end);
    return {raw, startedAt, endedAt, sleepDay: sleepDayFor(startedAt, zone, endedAt),
      kind: sleepKindOf(startedAt, zone, endedAt)};
  });
  const last = rows.filter(r => r.kind === 'night' && r.endedAt).at(-1);
  return {rows, today: currentSleepDay(now, zone, last?.sleepDay)};
}

export function signalReady() {
  void native?.postMessage({action: 'ready'}).catch(() => {});
}

export function matchStatusBar(theme: 'light'|'dark'|'system') {
  void native?.postMessage({action: 'appearance', data: theme}).catch(() => {});
}

export async function openAccount(role: 'parent' | 'consultant') {
  if (native) {
    await native.postMessage({ action: 'account', data: role });
  } else {
    window.location.assign(role === 'parent' ? 'https://stillup.ru/login' : 'https://stillup.ru/pro/login');
  }
}
