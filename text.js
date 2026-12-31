// Pure text rules: recognizer words -> tokens (one per tappable key), cleanup, voice commands, replacing words.
// A token is { pre, text, punct, start, end, clip, p }: pre is the space before it, punct what trails it, p how sure
// the recognizer is of it (0 to 1; undefined for typed words) and doubt what to make of that (0 fine, 1 check, 2 wrong?).
// alts are other things it may have heard there: see otherReadings.

const PUNCT = /[.,!?;:…。，！？；：、]+$/u;
const ENDS = /[.!?…。！？]/u;
const low = s => s.toLowerCase().replace(/’/g, "'");

export const LANGS = {
  en: { name: 'English', key: 'EN', file: 'en-es-it-pt', mb: 32, shaky: 0.9 },
  ko: { name: '한국어', key: '한', file: 'ko', mb: 38, shaky: 0.9 },
  yue: { name: '廣東話', key: '粵', file: 'yue', mb: 40, shaky: 0.8 },
};

const FILLERS = {
  en: new Set(['um', 'umm', 'uh', 'uhh', 'uhm', 'er', 'erm']),
  ko: new Set(['음', '으음', '어어']),
  yue: new Set(['呃', '嗯']),
};
// Only words that are never doubled on purpose ("had had" and 謝謝 are left alone).
const STUTTER = new Set(['i', 'the', 'a', 'to', 'and', 'we', 'in', 'of', 'my']);
// Korean and Cantonese commands must be the whole utterance: their endings are also ordinary sentences.
const COMMAND = {
  ko: new Set(['방금거지워', '방금거지워줘', '방금거지워주세요']),
  yue: new Set(['刪除上一句', '刪咗上一句']),
};

// Everyday Cantonese words the browser's Chinese word list splits into single characters.
const YUE_WORDS = ('我哋 你哋 佢哋 人哋 聽日 尋日 琴日 今日 後日 今晚 聽晚 而家 頭先 邊個 邊度 邊位 呢個 嗰個 呢度 嗰度 呢啲 嗰啲 點解 點樣 ' +
  '幾多 幾時 唔係 唔好 唔使 唔該 唔知 唔得 唔緊要 係咪 冇問題 鍾意 得閒 返工 返學 食飯 屋企 朋友 對唔住 早晨 飲茶 收工 搞掂 見面').split(' ');
const YUE = new RegExp(YUE_WORDS.sort((a, b) => b.length - a.length).join('|'), 'g');

function* yueWords(s) {
  const cut = new Set([0, s.length]);
  for (const g of new Intl.Segmenter('zh-Hant', { granularity: 'word' }).segment(s)) cut.add(g.index);
  for (const m of s.matchAll(YUE)) {
    const end = m.index + m[0].length;
    for (let i = m.index + 1; i < end; i++) cut.delete(i);
    cut.add(m.index); cut.add(end);
  }
  const at = [...cut].sort((a, b) => a - b);
  for (let i = 0; i + 1 < at.length; i++) yield [at[i], s.slice(at[i], at[i + 1])];
}

// Measured on 197 recordings: under a language's shaky level are 52 to 61% of the wrong words, and 27 to 46% of the
// words there are wrong. Under DOUBTFUL more than half are (54 to 91%), but few words get that low.
const DOUBTFUL = 0.5;
const doubt = (p, lang) => p >= LANGS[lang].shaky ? 0 : p >= DOUBTFUL ? 1 : 2;

// TinyASR reports a word about 0.2 s after it is heard. A Cantonese sentence is one timed block; the times inside it
// come from its pieces (toks: [offset, time, P, P if any text belongs here]).
const LATE = 0.2;

export function tokenize(words, lang, clip = null) {
  let s = '';
  const readings = []; // what each word's alts say, with the place in s they count from
  const at = []; // [start, end, piece, its probability] of each character
  for (const w of words) {
    const t = w.text.replace(/\s+/g, ' ');
    if (!t.trim()) continue;
    if (s && !w.join) { s += ' '; at.push([w.start, w.start]); }
    if (w.alts) readings.push([s.length, w.alts]);
    const step = (w.end - w.start) / t.length;
    let k = 0;
    for (let i = 0; i < t.length; i++) {
      while (k + 1 < w.toks?.length && w.toks[k + 1][0] <= i) k++;
      const piece = w.toks?.[k], timed = piece && !w.untimed;
      const from = timed ? piece[1] : w.start + i * step;
      const to = !timed ? w.start + (i + 1) * step : Math.max(piece[1] + 0.2, w.toks[k + 1]?.[1] ?? w.end);
      at.push([Math.max(0, from - LATE), to, piece, piece?.[3]]);
    }
    s += t;
  }
  const spans = [];
  if (lang === 'yue') {
    spans.push(...yueWords(s));
  } else {
    for (const m of s.matchAll(/\S+/g)) spans.push([m.index, m[0]]);
  }
  const out = [], where = []; // where: each token's [from, to) in s
  let space = '';
  for (const [i, seg] of spans) {
    if (!seg.trim()) { space = ' '; continue; }
    const punct = seg.match(PUNCT)?.[0] ?? '';
    const text = seg.slice(0, seg.length - punct.length);
    if (!text) { if (out.length) { out.at(-1).punct += punct; where.at(-1)[1] = i + seg.length; } continue; }
    const pre = lang === 'yue' ? space : out.length ? ' ' : '';
    // Sure of a word means sure of every piece of it. Its punctuation doesn't count.
    const pieces = new Map();
    for (let j = 0; j < text.length; j++) if (at[i + j][2] && /[\p{L}\p{N}]/u.test(text[j])) pieces.set(at[i + j][2], at[i + j][3]);
    const t = { pre, text, punct, start: at[i][0], end: at[i + text.length - 1][1], clip };
    if (pieces.size) {
      t.p = [...pieces.values()].reduce((a, b) => a * b, 1);
      t.doubt = doubt(t.p, lang);
    }
    out.push(t); where.push([i, i + seg.length]);
    space = '';
  }
  otherReadings(s, out, where, readings, lang);
  return out;
}

// Gives each token the other readings that touch it: { back, n, was, text }. A reading replaces n whole tokens, the
// first of them `back` places before this one, by text. The recognizer lists them likeliest first, each as [letters
// before the change, letters it replaces, new text, P against the best reading].
const bare = s => low(s).replace(/[^\p{L}\p{N}]/gu, '');
function otherReadings(s, tokens, where, readings, lang) {
  if (!readings.length) return;
  const letters = [...s.matchAll(/[\p{L}\p{N}]/gu)].map(m => [m.index, m.index + m[0].length]);
  for (const [from, alts] of readings) {
    const base = letters.findIndex(l => l[0] >= from);
    for (const [skip, n, text, p] of alts) {
      if (p < 0.005) continue;
      const a = base + skip, b = a + n;
      if (base < 0 || b > letters.length) continue;
      const left = s.slice(0, a ? letters[a - 1][1] : 0), gap = s.slice(left.length, letters[a]?.[0]);
      const lead = lang !== 'yue' && /^\s/.test(text) && a ? (gap.trim() ? gap.trimEnd() : '') + ' ' : '';
      const now = left + lead + text.trim() + s.slice(b ? letters[b - 1][1] : 0);
      // what really differs, then out to whole tokens
      let lo = 0, hi = 0;
      while (lo < Math.min(s.length, now.length) && low(s[lo]) === low(now[lo])) lo++;
      while (hi < Math.min(s.length, now.length) - lo && low(s.at(-1 - hi)) === low(now.at(-1 - hi))) hi++;
      let i = where.findLastIndex(w => w[0] <= lo), j = where.findIndex(w => w[1] >= s.length - hi);
      if (i < 0) i = 0;
      if (j < 0) j = where.length - 1;
      if (j < i) j = i;
      if (j - i > 3) continue;
      const was = s.slice(where[i][0], where[j][1]);
      const to = now.slice(where[i][0], now.length - (s.length - where[j][1])).replace(/[«»“”"]/g, '').trim().replace(PUNCT, '');
      if (!bare(to) || bare(to) === bare(was)) continue;
      // Small changes come first: of two equally likely ones, the shorter is easier to read and to judge.
      const extra = j - i + Math.max(0, [...bare(to)].length - [...bare(was)].length - 2);
      if (extra > 5) continue;
      for (let k = i; k <= j; k++) {
        const list = tokens[k].alts ?? (tokens[k].alts = []);
        if (!list.some(o => bare(o.text) === bare(to) && o.back === k - i && o.n === j - i + 1)) list.push({ back: k - i, n: j - i + 1, was: bare(was), text: to, fit: p / (1 + 2 * extra) });
      }
    }
  }
}

// The readings to offer for token i. One is left out once the words it would replace have changed.
export const choices = (tokens, i) => (tokens[i].alts ?? []).filter(o => i >= o.back &&
  bare(tokens.slice(i - o.back, i - o.back + o.n).map(t => t.text + t.punct).join('')) === o.was)
  .sort((a, b) => b.fit - a.fit).slice(0, CHOICES);
const CHOICES = 4;


export function takeReading(tokens, i, o, lang) {
  const from = i - o.back, to = from + o.n - 1, a = tokens[from], b = tokens[to];
  const mid = typed(o.text, lang).map(t => ({ ...t, start: a.start, end: b.end, clip: a.clip }));
  mid[0].pre = a.pre;
  mid.at(-1).punct = b.punct;
  if (lang === 'en' && startsSentence(tokens, from)) mid[0].text = capital(mid[0].text);
  return [...tokens.slice(0, from), ...mid, ...tokens.slice(to + 1)];
}

export const textOf = tokens => tokens.map((t, i) => (i ? t.pre : '') + t.text + t.punct).join('');

const capital = s => s.charAt(0).toUpperCase() + s.slice(1);
const startsSentence = (tokens, i) => i === 0 || ENDS.test(tokens[i - 1].punct);

export function clean(tokens, lang) {
  const out = [];
  let raise = false;
  for (const t of tokens) {
    const prev = out.at(-1), w = low(t.text);
    if (FILLERS[lang]?.has(w)) {
      if (startsSentence(out, out.length)) raise = true;
      else if (ENDS.test(t.punct)) prev.punct = t.punct;
      else if (/^[,，]$/.test(prev.punct) && /^[,，]$/.test(t.punct)) prev.punct = '';
      continue;
    }
    if (lang === 'en' && prev && STUTTER.has(w) && low(prev.text) === w && !ENDS.test(prev.punct)) {
      prev.punct = t.punct;
      continue;
    }
    out.push({ ...t, text: raise && lang === 'en' ? capital(t.text) : t.text });
    raise = false;
  }
  return out;
}

const dropLastSentence = tokens => {
  let i = tokens.length - 1;
  while (i > 0 && !ENDS.test(tokens[i - 1].punct)) i--;
  return tokens.slice(0, Math.max(i, 0));
};

// "Scratch that" ends an utterance and takes out the sentence before it, which may be from an earlier utterance.
export function applyCommand(before, said, lang) {
  if (lang === 'en') {
    const [a, b] = said.slice(-2);
    if (b && low(a.text) === 'scratch' && low(b.text) === 'that' && !ENDS.test(a.punct)) {
      return { tokens: dropLastSentence([...before, ...said.slice(0, -2)]), command: true };
    }
  } else if (COMMAND[lang]?.has(said.map(t => t.text).join('').replace(/\s/g, ''))) {
    return { tokens: dropLastSentence(before), command: true };
  }
  return { tokens: append(before, said, lang), command: false };
}

export function append(before, said, lang) {
  if (!before.length || !said.length) return [...before, ...said];
  return [...before, { ...said[0], pre: lang === 'yue' ? said[0].pre : ' ' }, ...said.slice(1)];
}

// People often repeat a word or two around the one they are fixing ("on Saturday" over "Friday"), which also helps
// the recognizer. The repeated neighbours are dropped so they don't appear twice.
function withoutNeighbours(tokens, from, to, said) {
  const same = (a, b) => a.length === b.length && a.every((t, i) => low(t.text) === low(b[i].text));
  let a = Math.min(from, said.length - 1);
  while (a > 0 && !same(tokens.slice(from - a, from), said.slice(0, a))) a--;
  const rest = said.slice(Math.max(a, 0));
  let b = Math.min(tokens.length - 1 - to, rest.length - 1);
  while (b > 0 && !same(tokens.slice(to + 1, to + 1 + b), rest.slice(-b))) b--;
  return b > 0 ? rest.slice(0, -b) : rest;
}

// Replaces tokens[from..to]. The sentence's own spacing and punctuation win over the replacement's: a word said by
// itself comes back as a sentence ("Saturday.").
export function replaceRange(tokens, from, to, heard, lang, keepCase = false) {
  const said = withoutNeighbours(tokens, from, to, heard);
  if (!said.length) return tokens;
  const mid = said.map(t => ({ ...t }));
  const first = tokens[from];
  mid[0].pre = first.pre;
  mid.at(-1).punct = tokens[to].punct;
  if (lang === 'en' && !keepCase) {
    const w = mid[0].text;
    if (startsSentence(tokens, from)) mid[0].text = capital(w);
    // A capital on an ordinary word is only there because it began the utterance; names replacing names keep theirs.
    else if (/^[A-Z][a-z']*$/.test(w) && !/^[A-Z]/.test(first.text) && !/^I('|$)/.test(w) && !isName(w)) mid[0].text = w.toLowerCase();
  }
  return [...tokens.slice(0, from), ...mid, ...tokens.slice(to + 1)];
}
const NAMES = new Set(('monday tuesday wednesday thursday friday saturday sunday january february april june july august ' +
  'september october november december english korean cantonese').split(' '));
const isName = w => NAMES.has(w.toLowerCase());

export function removeRange(tokens, from, to) {
  const out = tokens.map(t => ({ ...t }));
  const gone = out.splice(from, to - from + 1);
  const end = gone.at(-1).punct;
  if (out[from] && startsSentence(out, from) && startsSentence(tokens, from)) out[from].text = capital(out[from].text);
  if (from > 0 && ENDS.test(end) && !ENDS.test(out[from - 1].punct)) out[from - 1].punct = end;
  return out;
}

// Typed text becomes tokens with no audio behind them.
export const typed = (text, lang) => tokenize([{ text: text.trim(), start: 0, end: 0 }], lang);
