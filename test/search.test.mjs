import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenize, clean } from '../text.js';
import { searches, query, picture, link, quietAfter } from '../few-words/search.js';

const hear = (text, lang = 'en') => clean(tokenize([{ text, start: 0, end: 1 }], lang), lang);
const texts = (...a) => searches(...a).map(s => s.text);

test('fragments stay as said, without asking words, repeats or punctuation', () => {
  assert.equal(query(hear('Train, blue. Fast one.'), 'en'), 'Train blue Fast one');
  assert.equal(query(hear('I want to watch train, blue train.'), 'en'), 'train blue');
  assert.equal(query(hear('Show me.'), 'en'), 'me');
  assert.equal(query(hear('파란 기차.', 'ko'), 'ko'), '파란 기차');
  assert.equal(query(hear('藍色火車。', 'yue'), 'yue'), '藍色火車');
});
test("a person's own word for a favourite finds it", () => {
  const f = [{ name: 'Trains', says: 'choo choo, chuffa', search: 'steam trains' }, { name: 'Dinosaurs' }];
  assert.equal(texts(hear('Chuffa.'), 'en', f)[0], 'steam trains');
  assert.equal(texts(hear('Dinosaur.'), 'en', f)[1], 'Dinosaurs');
  assert.deepEqual(texts(hear('Purple cat.'), 'en', f), ['Purple cat']);
  assert.deepEqual(texts([], 'en', f), []);
});
test('repeated sounds still match', () => {
  assert.equal(texts(hear('Choo choo.'), 'en', [{ name: 'Trains', says: 'choo choo' }])[0], 'Trains');
});
test('unsure words give other choices, three at most', () => {
  const t = tokenize([{ text: 'Blue', start: 0, end: 1, alts: [[4, 5, ' brain', 0.5], [4, 5, ' rain', 0.4], [4, 5, ' crane', 0.3]] }, { text: 'train', start: 1, end: 2 }], 'en');
  assert.deepEqual(texts(t, 'en'), ['Blue train', 'Blue brain', 'Blue rain']);
});
test('pictures and links', () => {
  assert.equal(picture('blue Train!'), '🚂');
  assert.equal(picture('something else'), null);
  assert.equal(link('google', 'a & b'), 'https://www.google.com/search?safe=active&q=a%20%26%20b');
});
test('it waits through pauses and stops after enough quiet', () => {
  const loud = new Float32Array(1600).fill(0.1), quiet = new Float32Array(1600).fill(0.001), done = quietAfter(4);
  const run = (c, n) => { for (let i = 0; i < n; i++) if (done(c)) return i + 1; return 0; };
  assert.equal(run(quiet, 100), 0);
  assert.equal(run(loud, 5), 0);
  assert.equal(run(quiet, 35), 0);
  assert.equal(run(loud, 5), 0);
  assert.ok(Math.abs(run(quiet, 60) - 40) <= 1);
});

test('messages keep the whole phrase and offer a fuller one', async () => {
  const { messages } = await import('../few-words/search.js');
  const say = s => messages(s.split(' ').map((text, i) => ({ text, pre: i ? ' ' : '' })), 'en').map(o => o.text);
  assert.deepEqual(say('I want music'), ['I want music']);
  assert.deepEqual(say('want music'), ['I want music', 'Want music']);
  assert.deepEqual(say('Music'), ['Music', 'I want music']);
  assert.deepEqual(say('No'), ['No']);
});
