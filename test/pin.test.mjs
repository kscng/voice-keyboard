import test from 'node:test';
import assert from 'node:assert/strict';
import { START, attempt, waiting } from '../android/app/src/main/assets/android/pin.js';
test('five wrong tries mean a wait, then a longer one, and the right PIN clears it', () => {
  let lock = { ...START, pin: '2580' }, now = 1e12;
  const bad = n => { for (let i = 0; i < n; i++) { const r = attempt(lock, '0000', now); assert(!r.open); lock = r.lock; } };
  bad(4); assert.equal(waiting(lock, now), 0);
  bad(1); assert.equal(waiting(lock, now), 30);
  assert(!attempt(lock, '2580', now).open); // even the right one has to wait
  now += 30000; bad(5); assert.equal(waiting(lock, now), 60);
  now += 60000; const r = attempt(lock, '2580', now); assert(r.open); assert.equal(r.lock.wrong, 0);
});
