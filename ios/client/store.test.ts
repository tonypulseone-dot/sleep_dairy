import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changeRecord, empty, parseDiary } from './store';
import { validDate } from '../../src/lib/sleep-day';

test('при чтении сохраняются секунды таймера и настройки старого дневника', () => {
  const records = [{start: 51003, end: 80234}, {start: 80234, end: null}];
  assert.deepEqual(parseDiary(JSON.stringify({ records })), { ...empty, records });
});

test('некорректный файл нельзя открыть как пустой дневник', () => {
  for (const value of [
    null, {}, {records:[null]}, {records:[{start:42,end:42}]},
    {records:[{start:10,end:null},{start:12,end:null}]},
    {records:[{start:2,end:6},{start:5,end:7}]},
    {records:[],morning:'25:00'}, {records:[],birth:'2025-02-29'},
    {records:[],plan:{naps:[],wakes:[]}}, {records:[],theme:'unknown'}
  ]) assert.throws(() => parseDiary(JSON.stringify(value)));
  assert.equal(validDate('2024-02-29'),true);
});

test('таймер не заменяет соседнюю запись и не сохраняет время из будущего', () => {
  const old = {start:8,end:null};
  const rows = [{start:1,end:5},old];
  assert.throws(()=>changeRecord(rows,old,{start:4,end:10},11));
  assert.throws(()=>changeRecord(rows,old,{start:8,end:12},11));
  assert.deepEqual(changeRecord(rows,old,{start:5,end:10},11),[rows[0],{start:5,end:10}]);
  assert.deepEqual(changeRecord(rows,old,null,11),[rows[0]]);
});

test('старые темы и системное оформление сохраняются вместе с записями', () => {
  for (const theme of ['auto','system','light','dark']) {
    const data = {...empty,theme,records:[{start:123456,end:null}]};
    assert.deepEqual(parseDiary(JSON.stringify(data)),data);
  }
});
