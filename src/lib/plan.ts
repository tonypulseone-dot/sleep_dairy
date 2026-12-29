import { formatTimeOfDay, localDate, localMinutes, shiftDate, zonedTimeToUtc } from './sleep-day';

export type SleepPlan = { morning: number; wakes: number[]; naps: number[] };
export type PlanRecord = { kind: 'day' | 'night'; sleepDay: string; startedAt: Date; endedAt: Date | null };
export type Forecast = { label: string; time: string; at: number; wake?: string };

export function validPlan(input: unknown): input is SleepPlan {
  if (!input || typeof input !== 'object') return false;
  const { morning, wakes, naps } = input as SleepPlan;
  if (!Number.isInteger(morning) || morning < 0 || morning >= 1440 ||
      !Array.isArray(naps) || !Array.isArray(wakes) || naps.length > 12 || wakes.length !== naps.length + 1) return false;
  const values = [...wakes,...naps];
  return values.every(n => Number.isInteger(n) && n > 0) && values.reduce((a,b)=>a+b,0) < 1440;
}

// Only real marks anchor the forecast. Never insert a prediction into the diary.
export function forecast(plan: SleepPlan | null, rows: PlanRecord[], day: string, timeZone: string, calendarDay = day): Forecast[] {
  if (!validPlan(plan)) return [];
  const sorted = [...rows].sort((a,b)=>+a.startedAt - +b.startedAt);
  const current = sorted.filter(r=>r.sleepDay===day);
  const night = sorted.find(r=>r.kind==='night' && r.sleepDay===shiftDate(day,1));
  const result: Forecast[] = [];
  const clock = (at: Date) => formatTimeOfDay(localMinutes(at, timeZone));
  function push(label: string, at: Date, from?: Date) {
    const date = localDate(at,timeZone);
    const suffix = date === calendarDay ? '' : ' · '+date.slice(8)+'.'+date.slice(5,7);
    result.push({label, time: clock(at)+suffix, at:+at, wake: from && clock(from)+' – '+clock(at)});
  }
  if (night) {
    if (!night.endedAt) push('Утренний подъём',zonedTimeToUtc(shiftDate(day,1),plan.morning,timeZone));
    return result;
  }
  const last = current.at(-1);
  let at = last?.endedAt ?? zonedTimeToUtc(!last && calendarDay>day ? calendarDay : day,plan.morning,timeZone);
  const count = current.filter(r=>r.kind==='day').length;
  if (last && !last.endedAt && last.kind==='day') {
    const minutes = plan.naps[count-1];
    if (!minutes) return [];
    at = new Date(+last.startedAt + minutes*60000);
    push('Пробуждение',at);
  } else if (!last?.endedAt) push('Утренний подъём',at);
  for (let i=count;i<plan.naps.length;i++) {
    const start = at;
    at = new Date(+at + plan.wakes[i]*60000);
    push('Дневной сон '+(i+1),at,start);
    at = new Date(+at + plan.naps[i]*60000);
    push('Пробуждение',at);
  }
  push('Ночной сон',new Date(+at + plan.wakes.at(-1)!*60000),at);
  return result;
}

export function elapsedLabel(minutes: number, sleeping: boolean) {
  if(minutes < 1) return sleeping ? 'Спит уже < 1 мин' : 'Бодрствует < 1 мин';
  const value = [
    minutes >= 60 ? Math.floor(minutes/60)+' ч' : '',
    minutes%60 ? minutes%60+' мин' : '',
  ].filter(Boolean).join(' ');
  return (sleeping ? 'Спит уже ' : 'Бодрствует ') + value;
}
