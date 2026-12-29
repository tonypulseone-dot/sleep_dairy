import { useState } from 'react';
import { SERVICE_TYPES, matchesFilters, type ConsultantProfile } from '../../src/lib/showcase';

declare const DIRECTORY: ConsultantProfile[] | null;
const samples: ConsultantProfile[] = [
  {name:'Анна · пример', experienceYears:4, approach:'Разбираем записи сна за неделю и составляем режим на день.',
    photoUrl:'',contactUrl:'',services:[{kind:'analysis',title:'Разбор дневника',price:1500}]},
  {name:'Ирина · пример', experienceYears:7, approach:'Обсуждаем привычный распорядок и корректируем время дневных снов.',
    photoUrl:'',contactUrl:'',services:[{kind:'consultation',title:'Консультация',price:2500},{kind:'support',title:'Сопровождение',price:5000}]},
];
export function Directory() {
  const [kind,pick]=useState('');
  const [price,limit]=useState('');
  const profiles=(DIRECTORY??samples).filter(p=>matchesFilters(p,kind,price?Number(price):null,null));
  return <>
    {!DIRECTORY && <p className="muted">Тестовая витрина. Специалисты и цены вымышлены.</p>}
    <select aria-label="Услуга" value={kind} onChange={e=>pick(e.target.value)}>
      <option value="">Все услуги</option>
      {Object.entries(SERVICE_TYPES).map(([k,v])=><option key={k} value={k}>{v}</option>)}
    </select>
    <input aria-label="Цена до" type="number" placeholder="Цена до, ₽" min="0" value={price} onChange={e=>limit(e.target.value)}/>
    {profiles.map((p,i)=><section className="panel" key={i}>
      <h2>{p.name}</h2><small>Опыт работы в годах — {p.experienceYears}</small><p>{p.approach}</p>
      {p.services.map((s,j)=><div key={j} className="line"><span>{s.title||SERVICE_TYPES[s.kind]}</span><b>{s.price} ₽</b></div>)}
      {p.contactUrl && <a href={p.contactUrl}>Написать в Telegram</a>}
    </section>)}
    {!profiles.length && <p>Подходящих анкет пока нет.</p>}
  </>;
}
