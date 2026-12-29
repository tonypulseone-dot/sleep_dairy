import test from 'node:test';
import assert from 'node:assert/strict';
import { forecast, validPlan, type PlanRecord } from './plan';

const day = '2026-12-27';
const zone = 'Asia/Yekaterinburg';
const plan = {morning:420,wakes:[120,150,210],naps:[60,90]};
const time = (hour: string) => new Date(day+'T'+hour+':00+05:00');
const morning: PlanRecord = {kind:'night',sleepDay:day,startedAt:new Date('2026-12-26T21:00:00+05:00'),endedAt:time('07:20')};

test('план дня меняется по фактическому подъёму, засыпанию и пробуждению',()=>{
  const rows = [morning];
  assert.equal(forecast(plan,rows,day,zone)[0].time,'09:20');
  rows.push({kind:'day',sleepDay:day,startedAt:time('09:40'),endedAt:null});
  assert.equal(forecast(plan,rows,day,zone)[0].time,'10:40');
  rows[1].endedAt=time('10:20');
  const events=forecast(plan,rows,day,zone);
  assert.deepEqual(events.map(e=>e.time),['12:50','14:20','17:50']);
  assert.equal(events[0].wake,'10:20 – 12:50');
  assert.equal(rows.length,2);
});
test('после полуночи подъём показывается в правильной календарной дате',()=>{
  const open = {...morning,endedAt:null};
  assert.equal(forecast(plan,[open],'2026-12-26',zone,day)[0].time,'07:00');
  assert.equal(forecast(plan,[],'2026-12-26',zone,day)[0].at,+time('07:00'));
  assert.equal(forecast(plan,[open],'2026-12-26',zone)[0].time,'07:00 · 27.12');
});
test('нулевое число дневных снов допустимо, неверные длительности и пропуски отклоняются',()=>{
  assert.equal(forecast({morning:420,naps:[],wakes:[720]},[morning],day,zone)[0].time,'19:20');
  for(const wakes of [[1],[-1,2,3],[0,2,3],[60,60,1440],[60,60,1.1]]) assert.equal(validPlan({...plan,wakes}),false);
  assert.deepEqual(forecast(null,[morning],day,zone),[]);
});
