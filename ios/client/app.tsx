import { useState, useLayoutEffect, useEffect, useMemo, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { childWords } from '../../src/lib/words';
import { resolveTheme } from '../../src/lib/theme';
import { dailyStats, periodDays, METRIC_KEYS, summarizeMetric } from '../../src/lib/daily-stats';
import { shortDate } from '../../src/lib/stat-labels';
import { durationMinutes, formatDuration as duration, parseTimeOfDay, shiftDate, sleepDayFor } from '../../src/lib/sleep-day';
import { IconHome, IconUser, IconSettings, IconBack, IconEdit, IconForward, IconMoon, IconSun, IconCalendar, IconChart } from '../../src/components/Icons';
import { openAccount, matchStatusBar, signalReady, StaleDiaryError, changeRecord, dated, empty, readDiary, share, writeDiary, type Diary, type Entry } from './store';
import '../../src/app/fonts.css';
import '../../src/app/globals.css';
import '../../src/app/parent.css';
import { PlanEditor } from '../../src/components/PlanEditor';
import { elapsedLabel, forecast } from '../../src/lib/plan';
import { ageWords } from '../../src/lib/pro-format';
import { Directory } from './directory';
import './phone.css';

const root = createRoot(document.getElementById('root')!);
const clock = (at: Date) => at.toLocaleTimeString('ru-RU', {hour:'2-digit', minute:'2-digit', hourCycle:'h23'});
const local = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset()*60000).toISOString().slice(0,16);
type Page = 'Вход' | 'Мой дневник' | 'Консультанты' | 'Сегодня' | 'Дневник' | 'Статистика' | 'Настройки' | 'Запись сна' | 'Конфиденциальность';
const metrics = {day:'Дневной сон',night:'Ночной сон',wake:'Бодрствование',total:'Суточный сон'};
const tabs = [['Сегодня',IconHome],['Мой дневник',IconCalendar],['Настройки',IconSettings],['Консультанты',IconUser]] as const;

function Stars() {
  return <svg className="stars" aria-hidden="true" viewBox="0 0 380 188" fill="currentColor">
    {[[28,83,1],[88,28,.62],[329,150,.9],[351,58,.68],[68,166,.7],[280,12,.8]].map(([x,y,r])=>
      <path key={x} transform={'translate('+x+' '+y+') scale('+r+')'} d="M0-9Q1-1 8 0 1 1 0 9-1 1-8 0-1-1 0-9"/>)}
    {[[16,132,2],[50,54,2.4],[316,25,1.8],[362,119,2.3],[145,18,2],[33,156,1.5],[251,165,1.8],[122,176,1.7],[342,92,1.3]].map(([x,y,r])=>
      <circle key={x} cx={x} cy={y} r={r} opacity=".7"/>)}
  </svg>;
}

const looks = [
  ['light','Светлая', IconSun], ['dark','Тёмная', IconMoon],
  ['system','Как на iPhone', IconSettings], ['auto','По режиму дня', IconCalendar],
] as const;
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

function App({initial}: {initial: Diary}) {
  const [diary,set] = useState(initial);
  useEffect(() => {
    const frame = requestAnimationFrame(() => { requestAnimationFrame(signalReady); });
    return () => cancelAnimationFrame(frame);
  }, []);
  const [page,show] = useState<Page>('Вход');
  const [date,select] = useState('');
  const [entry,edit] = useState<Entry|null>(null);
  const [origin,remember] = useState<Page>('Дневник');
  const [offset,choose] = useState(0);
  const [period,range] = useState(5);
  const [error,warn] = useState('');
  const [confirm,ask] = useState(false);
  const [busy,lock] = useState(false);
  const saving = useRef(false);
  const [now,tick] = useState(() => new Date());
  useEffect(()=>{
    const update = () => tick(new Date());
    const timer = setInterval(update,15000);
    document.addEventListener('visibilitychange',update);
    return () => {clearInterval(timer); document.removeEventListener('visibilitychange', update)};
  },[]);
  const zone = useMemo(()=>({timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,
    dayBoundary:parseTimeOfDay(diary.morning), nightFrom:parseTimeOfDay(diary.night)}),[diary.morning,diary.night]);
  const [dark, setDark] = useState(systemTheme.matches);
  useEffect(()=>{
    const update = () => setDark(systemTheme.matches);
    systemTheme.addEventListener('change',update);
    return () => systemTheme.removeEventListener('change',update);
  },[]);
  const theme = diary.theme === 'system' ? (dark ? 'dark' : 'light') : resolveTheme(diary.theme,zone,now);
  useLayoutEffect(()=>{
    document.documentElement.dataset.theme=theme;
    matchStatusBar(diary.theme === 'system' ? 'system' : theme);
  },[theme,diary.theme]);
  const {rows,today} = useMemo(()=>dated(diary.records,zone,now),[diary.records,zone,now]);
  const last = rows.at(-1);
  const active = last && !last.endedAt ? last : null;
  const words = childWords(diary.sex);
  const day = date || today;
  const days = periodDays(today,period);
  const stats = dailyStats({records:rows,days,window:zone,today,now});
  const current = stats.at(-1)!;
  const predictions = forecast(diary.plan,rows,today,zone.timeZone,local(+now).slice(0,10));
  const nextEvent = active ? predictions[0] : predictions.find(event => event.at >= +now && event.label !== 'Пробуждение');
  const since = last && (last.endedAt || last.startedAt);
  const elapsed = since ? Math.max(0,Math.floor((+now - +since)/60000)) : 0;
  const items = rows.filter(r=>r.sleepDay===day);
  const latest = last && last.sleepDay > today ? last.sleepDay : today;

  const screen = useRef<HTMLDivElement>(null);
  const direction = useRef<'tab'|'open'|'back'>('open');
  const swipe = useRef<{x:number;y:number;at:number;dx:number}|null>(null);
  const [fromSettings,returnToSettings] = useState(false);
  useLayoutEffect(()=>{
    const el=screen.current;
    if (!el) return;
    el.style.transform='';
    if(reduced.matches) return;
    const mode=direction.current;
    const start = mode==='tab' ? 'translateY(7px)' : mode==='back' ? 'translateX(-22px)' : 'translateX(32px)';
    const effect=el.animate([{opacity:.3,transform:start},{opacity:1,transform:'none'}],
      {duration:mode==='tab'?185:235,easing:'cubic-bezier(.2,.8,.24,1)'});
    return ()=>effect.cancel();
  },[page]);

  function go(p: Page, d='', transition:'tab'|'open'|'back'='open') {
    if(p==='Вход') returnToSettings(page==='Настройки');
    direction.current=transition;
    warn(''); ask(false); choose(0); select(d); show(p); window.scrollTo(0,0);
  }
  async function save(next: Diary|null, dest: Page | null, d='') {
    if(saving.current) return;
    saving.current=true; lock(true);
    try {
      await writeDiary(next);
      set(next ?? empty); tick(new Date());
      if(dest) go(dest,d,'back'); else warn('');
    } catch (cause) {
      if(dest==='Мой дневник') throw cause;
      warn(cause instanceof StaleDiaryError ? cause.message : 'Сохранить не удалось. Проверьте свободное место и повторите.');
      window.scrollTo(0,0);
    }
    finally {saving.current=false; lock(false)}
  }
  function change(old: Entry|null, next: Entry|null, home=false) {
    try {
      const records = changeRecord(diary.records, old, next, Date.now());
      const target = next ? sleepDayFor(new Date(next.start),zone,next.end===null?null:new Date(next.end)) : day;
      void save({...diary, records},home?'Сегодня':'Дневник',home?'':target);
    } catch (e) { warn((e as Error).message); }
  }
  function editor(value: Entry|null) {remember(page);edit(value);go('Запись сна',day)}
  const showElapsed = since && (active || elapsed < 16 * 60);
  const action = active ? words.wokeUp : words.fellAsleep;
  const back = page==='Вход'?'Настройки':page==='Дневник'||page==='Статистика'?'Мой дневник':page==='Конфиденциальность'?'Настройки':page==='Запись сна'?origin:'Сегодня';
  const initialEnd = day===today ? +now : Math.min(+now,+new Date(day+'T14:00'));
  const report = stats.filter(s=>!s.empty).map(s=>[s.sleepDay,...METRIC_KEYS.map(k=>metrics[k]+' '+duration(s.values[k]))].join(' · ')).join('\n');
  const home = page==='Сегодня';
  const selectedTab = page==='Дневник' || page==='Статистика' ? 'Мой дневник' :
    page==='Конфиденциальность' ? 'Настройки' : page;
  const entryScreen = page==='Вход';
  const canBack = !home && (!entryScreen || fromSettings);
  const goBack = () => {if(canBack && !busy)go(back, back==='Дневник'?day:'','back')};
  function finishSwipe(cancel=false) {
    const gesture=swipe.current;
    swipe.current=null;
    const el=screen.current;
    if (!el || !gesture) return;
    const distance=gesture.dx;
    el.style.transform='';
    if (!cancel && (distance>Math.min(innerWidth*.26,110) ||
        (distance>48 && distance/(performance.now()-gesture.at)>.45))) {
      goBack();
    } else if (distance>0 && !reduced.matches) {
      el.animate([{transform:'translateX('+distance+'px)'},{transform:'none'}],{duration:170,easing:'ease-out'});
    }
  }
  return <main className={entryScreen?'welcome':home?'home':'detail'}
    onTouchStart={e=>{
      const t=e.touches[0];
      if (!canBack || busy || e.touches.length!==1 || t.clientX>38 ||
          (e.target as Element).closest('.dock,.strip,input,textarea,select')) {finishSwipe(true);return}
      swipe.current={x:t.clientX,y:t.clientY,dx:0,at:performance.now()};
    }} onTouchMove={e=>{
      const g=swipe.current;
      if(!g)return;
      const t=e.touches[0], dx=t.clientX-g.x, dy=Math.abs(t.clientY-g.y);
      if(e.touches.length!==1 || dx < -5 || (dy>9 && dy>dx*.72)){finishSwipe(true);return}
      g.dx=Math.max(0,dx);
      if(!reduced.matches && g.dx>6 && screen.current) screen.current.style.transform='translateX('+g.dx+'px)';
    }} onTouchEnd={()=>finishSwipe()} onTouchCancel={()=>finishSwipe(true)}>
    <div ref={screen} className="screenBody">
    {entryScreen ? <>
      {fromSettings && <button aria-label="Назад" className="round" onClick={goBack}><IconBack/></button>}
      <section className="welcomeIntro">
        <div className="brand" role="img" aria-label="Спи уже."/>
        <h1>Вход в приложение</h1>
        <p>Выберите, как вы будете пользоваться дневником</p>
      </section>
      <div className="accounts">
        {(['parent','consultant'] as const).map(role=>
          <button key={role} className="panel account" onClick={()=>openAccount(role).catch(()=>warn('Не удалось открыть вход. Повторите попытку.'))}>
            <i>{role==='parent'?<IconMoon/>:<IconUser/>}</i>
            <span><strong>{role==='parent'?'Я родитель':'Я консультант'}</strong>
              <small>{role==='parent'?'Дневник малыша и режим сна':'Клиенты, статистика и анкета'}</small></span><IconForward size={18}/>
          </button>)}
      </div>
      <div className="localChoice">
        <button className="manual" onClick={()=>go('Сегодня','','back')}>Открыть дневник на iPhone</button>
        <p>Без входа и интернета. Записи на этом устройстве хранятся отдельно от аккаунта.</p>
      </div>
    </> : <header>
      {page==='Сегодня' ? <div className="brand" role="img" aria-label="Спи уже."/> :
        <button aria-label="Назад" className="round" disabled={busy} onClick={goBack}><IconBack/></button>}
      {page==='Сегодня'?<button className="identity" onClick={()=>go('Настройки')}>
        <span><strong>{diary.name||'Малыш'}</strong>
        <small>{diary.birth?ageWords(diary.birth,new Date(local(+now).slice(0,10))):'Указать возраст'}</small></span><i><IconUser size={21}/></i>
      </button>:<h1>{page}</h1>}
    </header>}
    {error && <p role="alert">{error}</p>}
    {page==='Сегодня' && <>
      <div className="todayDate">{now.toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long'})}</div>
      <section className="hero">
        <div className="nightSky"><Stars/>
        <button className="toggle" disabled={busy} onClick={()=>{
          const at=Date.now()-offset*60000;
          change(active?.raw??null,active?{start:active.raw.start,end:at}:{start:at,end:null},true);
        }}><strong>{action}</strong>{showElapsed && <small>{elapsedLabel(elapsed,!!active)}</small>}</button>
        </div>
        {!since && <div className="muted">Первый сон ещё не отмечен</div>}
        {nextEvent && <div className="time">{nextEvent.label} · ориентир {nextEvent.time}</div>}
        {since && <button className="muted" onClick={()=>editor(last!.raw)}>{showElapsed?'с':'Последняя отметка'} {clock(since)} · изменить</button>}
      </section>
      <div className="controls">
        <div className="seg" role="group" aria-label="Время отметки">{[0,5,10,15].map(m=>
          <button key={m} disabled={!!active && m>0 && m>=elapsed} aria-label={m?m+' мин назад':'Сейчас'}
            aria-pressed={offset===m} onClick={()=>choose(m)}>{m?'−'+m+' мин':'Сейчас'}</button>)}</div>
        <button className="manual" onClick={()=>editor(null)}>
          <svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M10 3v14M3 10h14"/></svg>
          Внести сон вручную
        </button>
      </div>
      <button className="panel totals" onClick={()=>go('Дневник')}>
        <span className="wide">Сон за сутки <IconForward size={18}/></span>
        {(['day','night','total'] as const).map((k,i)=>{
          const Symbol = [IconSun, IconMoon, IconChart][i];
          return <span key={k} className={'metric '+k}>
            <span><Symbol size={16}/>{['Днём','Ночью','Всего'][i]}</span>
            <b>{current.empty?'—':duration(current.values[k])}</b>
          </span>
        })}
      </button>
    </>}
    {page==='Мой дневник' && <>
      <div className="planLinks"><button onClick={()=>go('Дневник')}>История снов</button>
        <button onClick={()=>go('Статистика')}>Статистика</button></div>
      <PlanEditor plan={diary.plan} rows={rows} day={today} calendarDay={local(+now).slice(0,10)} zone={zone.timeZone} onSave={plan=>save({...diary,plan},'Мой дневник')}/>
    </>}
    {page==='Консультанты' && <Directory/>}
    {page==='Дневник' && <>
      <div className="line"><button aria-label="Вчера" onClick={()=>select(shiftDate(day,-1))}><IconBack/></button>
        <input aria-label="Дата" type="date" value={day} max={latest} onChange={e=>select(e.target.value)}/>
        <button aria-label="Следующий день" disabled={day>=latest} onClick={()=>select(shiftDate(day,1))}><IconForward/></button></div>
      <button className="primary" onClick={()=>editor(null)}>+ Внести сон вручную</button>
      {!items.length && <p className="muted center">За эти сутки записей нет</p>}
      {items.map((r,i)=>{
        const next=items[i+1] ?? rows.find(n=>n.sleepDay===shiftDate(day,1)&&n.kind==='night');
        const gap=r.endedAt && (next || day===today) ? durationMinutes(r.endedAt,next?.startedAt??now):0;
        return <div key={r.raw.start}><button className="panel line" onClick={()=>editor(r.raw)}>
          {r.kind==='night'?<IconMoon/>:<IconSun/>}<span>{r.kind==='night'?'Ночной сон':'Дневной сон'}<small>{clock(r.startedAt)} – {r.endedAt?clock(r.endedAt):'сейчас'}</small></span>
          <b>{duration(durationMinutes(r.startedAt,r.endedAt,now))}</b><IconEdit size={18}/></button>
          {gap>0 && gap<960 && !(r.kind==='night' && next?.kind==='night') && <p className="center muted">Бодрствование · {duration(gap)}</p>}</div>
      })}
    </>}
    {page==='Запись сна' && <form className="panel" onSubmit={e=>{
      e.preventDefault(); const f=new FormData(e.currentTarget);
      const readTime = (key: string, previous?: number|null) => {
        const value = String(f.get(key));
        return previous != null && local(previous) === value ? previous : +new Date(value);
      };
      const start=readTime('start',entry?.start), end=f.get('end')?readTime('end',entry?.end):null;
      change(entry,{start,end});
    }}>
      <label>Засыпание<input type="datetime-local" name="start" required max={local(+now)} defaultValue={local(entry?.start??initialEnd-3600000)}/></label>
      <label>Пробуждение<input type="datetime-local" name="end" max={local(+now)} required={entry?.end!==null} defaultValue={entry?.end===null?'':local(entry?.end??initialEnd)}/></label>
      <p className="muted">Укажите фактические даты. Ночь с 26-го на 27-е попадёт в дневник за 27-е.</p>
      <button className="primary" disabled={busy}>Сохранить</button>
      {entry && (!confirm ? <button type="button" className="danger" onClick={()=>ask(true)}>Удалить сон</button> :
        <section className="confirmation"><p>Удалить эту запись сна?</p>
          <button type="button" onClick={()=>ask(false)}>Отмена</button>
          <button type="button" disabled={busy} className="danger" onClick={()=>change(entry,null)}>Удалить запись</button>
        </section>)}
    </form>}
    {page==='Статистика' && <>
      <div className="seg">{[5,7,14].map(p=><button key={p} aria-pressed={p===period} onClick={()=>range(p)}>{p} дней</button>)}</div>
      {METRIC_KEYS.map(k=>{
        const mean=summarizeMetric(stats,k).average;
        return <section className="panel" key={k}><h2>{metrics[k]}</h2>
          <p className="muted">{mean===null?'Пока нет завершённых суток':'В среднем '+duration(mean)}</p>
          <div className="strip">{stats.map(s=><button key={s.sleepDay} onClick={()=>go('Дневник',s.sleepDay)}><small>{shortDate(s.sleepDay)}</small><b>{s.empty?'—':duration(s.values[k])}</b></button>)}</div>
        </section>})}
      {report && <button className="primary" onClick={()=>share(report).catch(e=>{if(e.name!=='AbortError')warn('Не удалось открыть отчёт')})}>Поделиться отчётом</button>}
    </>}
    {page==='Настройки' && <>
      <section className="panel appearance">
        <h2>Тема оформления</h2>
        <div className="looks" role="group" aria-label="Тема оформления">
          {looks.map(([value,title,Icon])=><button type="button" key={value} aria-pressed={diary.theme===value}
            disabled={busy} onClick={()=>{if(value!==diary.theme)void save({...diary,theme:value},null)}}>
              <Icon size={18}/>{title}
          </button>)}
        </div>
        <small>{diary.theme==='auto'?'Светлая с '+diary.morning+' до '+diary.night+', затем тёмная.':
          diary.theme==='system'?'Повторяет оформление iPhone.':'Выбранная тема действует весь день.'}</small>
      </section>
      <button className="panel account" onClick={()=>go('Вход')}><i><IconUser/></i><span><strong>Войти в аккаунт</strong>
        <small>Сейчас дневник только на iPhone</small></span><IconForward size={18}/></button>
      <form className="panel" onSubmit={e=>{
        e.preventDefault();const f=new FormData(e.currentTarget);
        const next={...diary,...Object.fromEntries(f)} as Diary;
        if(next.morning>=next.night){warn('Начало утра должно быть раньше начала ночи');return}
        void save(next,'Сегодня');
      }}>
        <label>Имя ребёнка<input name="name" placeholder="Малыш" maxLength={36} defaultValue={diary.name}/></label>
        <label>Дата рождения<input type="date" name="birth" max={local(+now).slice(0,10)} defaultValue={diary.birth}/></label>
        <label>Обращение<select name="sex" defaultValue={diary.sex}><option value="boy">Уснул / проснулся</option><option value="girl">Уснула / проснулась</option></select></label>
        <label>Начало утра<input required name="morning" type="time" defaultValue={diary.morning}/></label>
        <label>Начало ночи<input required name="night" type="time" defaultValue={diary.night}/></label>
        <button className="primary" disabled={busy}>Сохранить</button>
      </form>
      <button onClick={()=>go('Конфиденциальность')}>Конфиденциальность</button>
      {!confirm ? <button className="danger" onClick={()=>ask(true)}>Удалить данные дневника</button> :
        <section className="panel confirmation"><p>Все записи и настройки на этом устройстве будут удалены без возможности восстановления.</p>
          <button onClick={()=>ask(false)}>Отмена</button>
          <button className="danger" disabled={busy} onClick={()=>save(null,'Сегодня')}>Удалить безвозвратно</button>
        </section>}
    </>}
    {page==='Конфиденциальность' && <section className="panel">
      <h2>Данные на вашем устройстве</h2><p>В режиме без входа дневник хранит введённое имя, дату рождения, режим, настройки и время снов на этом устройстве. Записи нужны для расчёта сна и бодрствования. У разработчика и консультанта нет автоматического доступа к ним.</p>
      <p>В аккаунте записи хранятся на сервере stillup.ru. Записи с телефона автоматически туда не переносятся. Отчёт передаётся только по вашему выбору. Получатель сможет сохранить копию.</p>
      <p>В настройках можно удалить все данные. При удалении приложения записи также теряются. Дневник предназначен для родителей и не даёт медицинских рекомендаций.</p>
    </section>}
    </div>
    {!entryScreen && page!=='Запись сна' && <nav aria-label="Основное меню" className="dock">{tabs.map(([p,Icon])=>
      <button key={p} aria-current={selectedTab===p?'page':undefined} onClick={()=>go(p,'','tab')}><Icon size={23}/><span>{p==='Сегодня'?'Главная':p==='Мой дневник'?'Дневник':p}</span></button>)}</nav>}
  </main>
}

readDiary().then(initial=>root.render(<App initial={initial}/>)).catch(()=>{signalReady();root.render(
  <main><h1>Не удалось открыть дневник</h1><p>Проверьте доступ к хранилищу и повторите попытку. Записи сохранены без изменений.</p><button onClick={()=>location.reload()}>Повторить</button></main>)});
