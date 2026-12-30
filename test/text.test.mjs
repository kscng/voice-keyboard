import test from 'node:test';
import assert from 'node:assert/strict';
import { choices, takeReading, tokenize, textOf, clean, applyCommand, replaceRange, removeRange, typed } from '../text.js';

const say = (s, lang = 'en') => typed(s, lang);
const cleaned = (s, lang) => textOf(clean(say(s, lang), lang ?? 'en'));

test('fillers go, and the sentence closes up around them', () => {
  assert.equal(cleaned("Um, I'll be, uh, late."), "I'll be late.");
  assert.equal(cleaned('Um, see you there.'), 'See you there.');
  assert.equal(cleaned('See you there, um.'), 'See you there.');
  assert.equal(cleaned('음, 내일 봐요.', 'ko'), '내일 봐요.');
  assert.equal(cleaned('Um.'), '');
});
test('stutters go but meant repeats stay', () => {
  assert.equal(cleaned('I I think so.'), 'I think so.');
  assert.equal(cleaned('He had had enough. No, no.'), 'He had had enough. No, no.');
  assert.equal(cleaned('謝謝。', 'yue'), '謝謝。');
});
test('Cantonese groups characters into words with their timing', () => {
  const t = tokenize([...'我哋聽日見面。'].map((c, i) => ({ text: c, start: i, end: i + 1, join: true })), 'yue');
  assert.equal(textOf(t), '我哋聽日見面。');
  assert.deepEqual(t.map(k => k.text), ['我哋', '聽日', '見面']);
  assert.equal(t.at(-1).punct, '。');
  assert.equal(t[1].start, 1.8);
});
test('scratch that removes the sentence before it', () => {
  const run = (a, b, l = 'en') => { const r = applyCommand(say(a, l), say(b, l), l); return [textOf(r.tokens), r.command]; };
  assert.deepEqual(run('Hi there.', 'Meet at five. Scratch that.'), ['Hi there.', true]);
  assert.deepEqual(run('Hi there. Meet at five.', 'Scratch that.'), ['Hi there.', true]);
  assert.deepEqual(run('Hi there.', 'Meet at five, scratch that.'), ['Hi there.', true]);
  assert.deepEqual(run('', 'Scratch that.'), ['', true]);
  assert.deepEqual(run('Hi.', 'I need to scratch that itch.'), ['Hi. I need to scratch that itch.', false]);
  assert.deepEqual(run('안녕하세요. 내일 봐요.', '방금 거 지워 줘.', 'ko'), ['안녕하세요.', true]);
  assert.deepEqual(run('안녕.', '그 파일 지워 줘.', 'ko'), ['안녕. 그 파일 지워 줘.', false]);
});
test('a replacement takes on the sentence it lands in', () => {
  const rep = (s, i, j, w) => textOf(replaceRange(say(s), i, j, say(w), 'en'));
  assert.equal(rep('Meet Friday, at noon.', 1, 1, 'Saturday.'), 'Meet Saturday, at noon.');
  assert.equal(rep('Meet at noon.', 2, 2, 'Midnight.'), 'Meet at midnight.');
  assert.equal(rep('Tell Bob now.', 1, 1, 'Priya.'), 'Tell Priya now.');
  assert.equal(rep('Meet at noon.', 0, 0, 'eat.'), 'Eat at noon.');
  assert.equal(rep('We go to the park.', 1, 2, 'Drive past.'), 'We drive past the park.');
  assert.equal(rep('We go.', 1, 1, ''), 'We go.');
});
test('neighbours repeated with a fix are not doubled', () => {
  const rep = (s, i, j, w) => textOf(replaceRange(say(s), i, j, say(w), 'en'));
  assert.equal(rep('Dinner on Friday at eight.', 2, 2, 'On Saturday.'), 'Dinner on Saturday at eight.');
  assert.equal(rep('Dinner on Friday at eight.', 2, 2, 'On Saturday at eight.'), 'Dinner on Saturday at eight.');
  assert.equal(rep('Dinner on Friday at eight.', 2, 2, 'Saturday at.'), 'Dinner on Saturday at eight.');
  assert.equal(rep('No no way.', 1, 1, 'No.'), 'No no way.');
});
test('a Cantonese block is timed by position', () => {
  const t = tokenize([{ text: '我哋聽日見面。', start: 1, end: 8 }], 'yue');
  assert.deepEqual(t.map(k => +k.start.toFixed(1)), [0.8, 2.8, 4.8]);
  assert.deepEqual(t.map(k => +k.end.toFixed(1)), [3, 5, 7]);
});
test('a word is as sure as all its pieces together, not its punctuation', () => {
  const [a, b] = tokenize([
    { text: 'Friday,', start: 1, end: 2, toks: [[0, 1, 0.2, 0.9], [3, 1.4, 0.9, 0.5], [6, 1.9, 0.1, 0.1]] },
    { text: 'ok', start: 2, end: 3, toks: [[0, 2, 0.4, 1]] },
  ], 'en');
  assert.equal(+a.p.toFixed(2), 0.45);
  assert.equal(b.p, 1);
  assert.deepEqual([a.doubt, b.doubt], [2, 0]);
  assert.equal(say('typed')[0].p, undefined);
});
test('other readings replace whole words and keep the punctuation', () => {
  const w = (text, alts) => ({ text, start: 0, end: 1, alts });
  const t = tokenize([w('Meet', [[4, 2, ' it', 0.5], [6, 3, ' this', 0.4], [6, 9, ' the sinner', 0.3], [6, 3, ' The', 0.9]]), w('at'), w('the'), w('dinner,'), w('ok')], 'en');
  assert.deepEqual(choices(t, 1).map(o => o.text), ['it']);
  assert.deepEqual(choices(t, 2).map(o => o.text), ['this']);
  assert.deepEqual(choices(t, 3).map(o => [o.text, o.n]), [['sinner', 1]]);
  const next = takeReading(t, 3, choices(t, 3)[0], 'en');
  assert.equal(textOf(next), 'Meet at the sinner, ok');
  assert.deepEqual(choices(next, 3), []);
});
test('other readings can join, split and swap Cantonese words', () => {
  const en = tokenize([{ text: 'A', start: 0, end: 1, alts: [[1, 3, 'llot', 0.5]] }, { text: 'lot.', start: 1, end: 2 }], 'en');
  assert.equal(textOf(takeReading(en, 1, choices(en, 1)[0], 'en')), 'Allot.');
  const yue = tokenize([{ text: '我哋聽日見。', start: 0, end: 2, alts: [[2, 1, '今', 0.5]] }], 'yue');
  assert.deepEqual(choices(yue, 1).map(o => o.text), ['今日']);
  assert.equal(textOf(takeReading(yue, 1, choices(yue, 1)[0], 'yue')), '我哋今日見。');
});
test('Cantonese pieces carry their own times', () => {
  const t = tokenize([{ text: '我哋聽日', start: 1, end: 4, toks: [[0, 1, 1, 0.9], [1, 1.2, 1, 0.8], [2, 3, 1, 1], [3, 3.2, 1, 1]] }], 'yue');
  assert.deepEqual(t.map(k => [k.text, +k.start.toFixed(1), +k.end.toFixed(1), +k.p.toFixed(2)]), [['我哋', 0.8, 3, 0.72], ['聽日', 2.8, 4, 1]]);
});
test('deleting the last word keeps the full stop', () => {
  assert.equal(textOf(removeRange(say('See you there now.'), 3, 3)), 'See you there.');
  assert.equal(textOf(removeRange(say('One two.'), 0, 1)), '');
  assert.equal(textOf(removeRange(say('So see you there.'), 0, 0)), 'See you there.');
});
