'use client';

import { useState } from 'react';
import { forecast, validPlan, type SleepPlan, type PlanRecord } from '../lib/plan';
import { formatTimeOfDay, parseTimeOfDay } from '../lib/sleep-day';

export function PlanEditor({plan, rows, day, zone, calendarDay, onSave}: {
  plan: SleepPlan | null; rows: PlanRecord[]; day: string; zone: string; calendarDay: string;
  onSave: (plan: SleepPlan | null) => Promise<void>;
}) {
  const [editing, edit] = useState(!plan);
  const [count, setCount] = useState(plan?.naps.length ?? 2);
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState('');
  const [deleting, remove] = useState(false);
  const events = forecast(plan, rows, day, zone, calendarDay);

  async function submit(value: SleepPlan | null) {
    setBusy(true); fail('');
    try {
      await onSave(value);
      edit(!value); remove(false);
      setCount(value?.naps.length ?? 2);
    } catch { fail('Не удалось сохранить режим. Попробуйте ещё раз.'); }
    finally { setBusy(false); }
  }
  return <section className="sleepPlan">
    {error && <p role="alert">{error}</p>}
    {!editing && plan ? <>
      <h2>Прогноз на сегодня</h2>
      <p>Время меняется после каждой отметки сна и пробуждения. В историю попадают только ваши записи.</p>
      {events.length ? events.map(e=><div key={e.at}>
        {e.wake && <div className="planEvent planWake"><span>Бодрствование</span><span>{e.wake}</span></div>}
        <div className="planEvent"><span>{e.label}</span><b>{e.time}</b></div>
      </div>) :
        <p>Для следующего прогноза нужна новая отметка или уточнение режима.</p>}
      <button className="planSave" onClick={()=>edit(true)}>Изменить режим</button>
    </> : <form onSubmit={e=>{
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const value = { morning: parseTimeOfDay(String(f.get('morning'))),
        wakes: f.getAll('wake').map(Number), naps: f.getAll('nap').map(Number) };
      if (!validPlan(value)) {fail('Укажите длительности в минутах. До ночного сна должно пройти меньше 24 часов.');return}
      void submit(value);
    }}>
      <h2>Режим от консультанта</h2>
      <p>Внесите время подъёма и длительность каждого периода в минутах. Например, для 1 ч 30 мин введите 90.</p>
      <label>Утренний подъём<input type="time" required name="morning" defaultValue={plan?formatTimeOfDay(plan.morning):''}/></label>
      <label>Дневных снов<select value={count} onChange={e=>setCount(Number(e.target.value))}>
        {Array.from({length:13},(_,i)=><option key={i}>{i}</option>)}
      </select></label>
      {Array.from({length:count+1},(_,i)=><div key={i}>
        <label>{i===count?'До ночного сна':'Бодрствование '+(i+1)}<input name="wake" type="number" inputMode="numeric" min="1" max="1439" required placeholder="мин" defaultValue={plan?.wakes[i]}/></label>
        {i<count && <label>Дневной сон {i+1}<input name="nap" type="number" inputMode="numeric" min="1" max="1439" required placeholder="мин" defaultValue={plan?.naps[i]}/></label>}
      </div>)}
      <button className="planSave" disabled={busy}>Сохранить режим</button>
      {plan && <>
        <button type="button" disabled={busy} onClick={()=>{edit(false); remove(false); fail(''); setCount(plan.naps.length)}}>Отмена</button>
        <button type="button" className="planRemove" disabled={busy} onClick={()=>deleting?submit(null):remove(true)}>{deleting?'Подтвердить удаление режима':'Удалить режим'}</button>
      </>}
    </form>}
  </section>;
}
