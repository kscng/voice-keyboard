import test from 'node:test';
import assert from 'node:assert/strict';
import { next, add, say, sentence } from '../few-words/sentence.js';
const fav = [{ name: 'Trains' }, { name: 'Peppa Pig' }];
const tap = (parts, ...texts) => texts.reduce((p, t) => { const o = next(p, fav).find(x => x.text === t); assert(o, `${t} not offered`); return add(p, o); }, parts);

test('taps make a sentence', () => {
  assert.equal(sentence(tap([], 'I want', 'to go to', 'the park', 'please')), 'I want to go to the park please.');
  assert.equal(sentence(tap([], 'Can I have', 'juice', 'please')), 'Can I have juice please?');
  assert.equal(sentence(tap([], 'I like', 'Peppa Pig', 'very much')), 'I like Peppa Pig very much.');
  assert.equal(sentence(tap([], 'I want', 'to watch', 'trains'), true), 'I want to watch trains');
});
test('“I want music” takes two taps', () => assert.equal(sentence(tap([], 'I want', 'trains')), 'I want trains.'));
test('spoken words get a start in front', () => {
  const p = say([], 'Blue train.');
  assert.equal(sentence(tap(p, 'Tell me about')), 'Tell me about blue train.');
  assert.equal(sentence(tap(tap(p, 'I want'), 'please')), 'I want blue train please.');
});
test('spoken words can finish what was tapped', () => {
  assert.equal(sentence(say(tap([], 'I want', 'to play with'), 'my LEGO')), 'I want to play with my LEGO.');
  assert.deepEqual(say([], ' . '), []);
});
test('every path ends within six taps and never repeats a button', () => {
  const walk = (p, depth) => { assert(depth <= 6); const o = next(p, fav); assert.equal(new Set(o.map(x => x.text)).size, o.length); for (const x of o) walk(add(p, x), depth + 1); };
  walk([], 0);
});

test('a grown-up’s own sentences and words come first', () => {
  const own = { phrases: 'I want music\n\nI need a break!\nI want music', things: 'my headphones\nWater' };
  assert.deepEqual(next([], fav, own).slice(0, 2).map(p => p.text), ['I want music', 'I need a break!']);
  assert.equal(sentence([next([], fav, own)[0]]), 'I want music.');
  assert.equal(sentence([next([], fav, own)[1]]), 'I need a break!');
  const want = next(tap([], 'I want'), fav, own);
  assert.equal(want[0].text, 'my headphones');
  assert.equal(want.filter(p => p.text.toLowerCase() === 'water').length, 1);
});
