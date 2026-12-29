import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rolePath } from './store';

test('роль родителя и консультанта открывают соответствующие маршруты входа', () => {
  assert.equal(rolePath('parent'), '/login');
  assert.equal(rolePath('consultant'), '/pro/login');
});
