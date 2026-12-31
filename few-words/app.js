import { LANGS, tokenize, clean, choices, takeReading, removeRange } from '../text.js';
import { audioContext, listen, rest, closeMic } from '../mic.js';
import { searches, picture, places, link, quietAfter } from './search.js';

const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('fewwords.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('fewwords.' + k, JSON.stringify(v)); return true; } catch { return false; } },
};
const START = ['Trains', 'Dinosaurs', 'Cats', 'Space', 'Music', 'Football'].map(name => ({ name }));
const opt = { lang: 'en', pause: 4, place: 'google', words: false, voice: true, ...store.get('options', {}) };
let favourites = store.get('favourites', START), tokens = [], state = 'home', picked = null, rec = null;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

const engine = new Worker('../engine.js'), waiting = new Map();
let calls = 0, inited;
engine.onmessage = ({ data: m }) => {
  if (m.type === 'progress') { $('bar').max = m.total || LANGS[opt.lang].mb * 1e6; $('bar').value = m.got; return; }
  const w = waiting.get(m.id);
  waiting.delete(m.id);
  if (m.error) w.no(new Error(m.error)); else w.ok(m);
};
engine.onerror = e => { waiting.forEach(w => w.no(new Error(e.message || 'The speech engine stopped'))); waiting.clear(); };
const ask = (call, data = {}) => new Promise((ok, no) => { waiting.set(++calls, { ok, no }); engine.postMessage({ id: calls, call, ...data }); });
async function loadVoice() {
  try { await (inited ??= ask('init')); await ask('load', { file: LANGS[opt.lang].file }); } catch (e) { inited = null; throw e; }
}

// ---- talking: tap, talk, and it waits. A second tap ends it sooner. ----
async function talk() {
  if (rec) return finish();
  audioContext();
  const r = rec = { chunks: [], n: 0, done: quietAfter(opt.pause) };
  picked = null; speechSynthesis?.cancel(); show('listening');
  try {
    await listen(c => {
      r.chunks.push(c); r.n += c.length;
      if (r === rec && !r.over && (r.done(c) || r.n > 60 * 16000)) finish();
    });
  } catch { if (rec === r) rec = null; return show('nomic'); }
  if (rec !== r) rest();
}
async function finish() {
  const r = rec;
  if (!r || r.over) return;
  r.over = true; rest(); show('thinking');
  const pcm = new Float32Array(r.n);
  let at = 0;
  for (const c of r.chunks) { pcm.set(c, at); at += c.length; }
  let heard = [];
  try {
    const names = favourites.flatMap(f => [f.name, ...(f.says ?? '').split(',')]).map(s => s.trim()).filter(Boolean).join(', ');
    if (r.n > 5000) heard = clean(tokenize((await ask('final', { lang: opt.lang, pcm, names })).result, opt.lang), opt.lang);
  } catch (e) { console.warn(e); }
  rec = null; tokens = heard;
  show(searches(tokens, opt.lang, favourites).length ? 'choose' : 'again');
}

// ---- drawing: the same places every time, and nothing moves by itself ----
function card(text, favourite) {
  const pic = favourite?.photo ? el('img', { src: favourite.photo, alt: '' }) : el('span', { className: 'pic', ariaHidden: 'true' }, favourite?.emoji || picture(text) || '🔎');
  const a = el('a', { className: 'card', href: link(opt.place, text), target: '_blank', rel: 'noopener' }, pic, el('b', {}, favourite?.name ?? text));
  const box = el('div', { className: 'cell' }, a), voice = opt.voice && speaker();
  if (voice) box.append(el('button', { className: 'say', ariaLabel: `Say ${text}`, onclick: () => { const u = new SpeechSynthesisUtterance(favourite?.name ?? text); u.voice = voice; u.rate = 0.9; speechSynthesis.cancel(); speechSynthesis.speak(u); } }, '🔊'));
  return box;
}
// Only voices that work on the device: others would send the words away.
const speaker = () => globalThis.speechSynthesis?.getVoices().find(v => v.localService && v.lang.toLowerCase().startsWith({ en: 'en', ko: 'ko', yue: 'zh-hk' }[opt.lang]));

const SAY = { home: 'Tap and talk, or pick a picture', listening: 'I’m listening. Take your time.', thinking: 'One moment', choose: 'Which one?', again: 'Let’s try again, or pick a picture', nomic: 'The microphone is off. A grown-up can turn it on in the browser’s settings.' };
function show(next = state) {
  state = next;
  $('say').textContent = SAY[state];
  $('talk').className = state;
  $('talkText').textContent = state === 'listening' ? 'Done' : state === 'thinking' ? '' : 'Talk';
  $('talk').disabled = state === 'thinking';
  $('home').disabled = state !== 'choose' && state !== 'again';
  const choosing = state === 'choose';
  $('cards').className = choosing ? 'choices' : 'favourites';
  $('cards').replaceChildren(...(choosing ? searches(tokens, opt.lang, favourites).map(s => card(s.text, s.favourite)) : favourites.map(f => card(f.search || f.name, f))));
  $('cards').inert = state === 'listening' || state === 'thinking';
  $('words').hidden = !choosing || !opt.words;
  $('words').replaceChildren(...tokens.map((t, i) => el('button', { ariaPressed: String(picked === i), onclick: () => { picked = picked === i ? null : i; show(); } }, t.text)));
  const other = choosing && opt.words && picked !== null && tokens[picked];
  $('others').hidden = !other;
  if (other) {
    const change = next => () => { tokens = next(); picked = null; show(tokens.length ? 'choose' : 'home'); };
    $('others').replaceChildren(...choices(tokens, picked).map(o => el('button', { onclick: change(() => takeReading(tokens, picked, o, opt.lang)) }, o.text)),
      el('button', { className: 'gone', onclick: change(() => removeRange(tokens, picked, picked)) }, 'Take it out'));
  }
}
$('talk').onclick = talk;
$('home').onclick = () => { tokens = []; picked = null; show('home'); };
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (rec && !rec.over) { rec = null; show('home'); } closeMic(); } });

// ---- grown-ups: behind a sum, because it holds links out and settings ----
let sum;
$('grown').onclick = () => { const a = 6 + Math.floor(Math.random() * 4), b = 3 + Math.floor(Math.random() * 6); sum = a * b; $('sum').textContent = `${a} × ${b} =`; $('answer').value = ''; $('gate').showModal(); };
$('gateForm').onsubmit = e => { e.preventDefault(); if (+$('answer').value === sum) { $('gate').close(); settings(); } else { $('answer').value = ''; } };
$('gateClose').onclick = () => $('gate').close();
const save = () => { store.set('options', opt); show(); };
function settings() {
  for (const k of ['pause', 'place', 'lang']) $(k).value = opt[k];
  $('optWords').checked = opt.words; $('optVoice').checked = opt.voice;
  $('note').textContent = '';
  list(); if (!$('settings').open) $('settings').showModal();
}
function list() {
  $('list').replaceChildren(...favourites.map((f, i) => {
    const text = (key, label, hint) => el('label', {}, label, el('input', { value: f[key] ?? '', placeholder: hint, maxLength: 80, onchange: e => { const v = e.target.value.trim(); if (key === 'name' && !v) { e.target.value = f.name; return; } f[key] = v; keep(); } }));
    const photo = el('input', { type: 'file', accept: 'image/*', onchange: async e => { try { f.photo = await shrink(e.target.files[0]); } catch { $('note').textContent = 'That picture could not be opened.'; return; } keep(); list(); } });
    return el('fieldset', {}, el('legend', {}, f.name), text('name', 'Name'), text('says', 'Also says', 'choo choo, chuffa'), text('search', 'Searches for', f.name),
      el('label', {}, 'Own picture', photo), el('div', { className: 'pair' },
        f.photo ? el('button', { type: 'button', onclick: () => { delete f.photo; keep(); list(); } }, 'Remove picture') : '',
        el('button', { type: 'button', onclick: () => { favourites.splice(i, 1); keep(); list(); } }, 'Remove favourite')));
  }));
  $('add').hidden = favourites.length >= 12;
}
function keep() { $('note').textContent = store.set('favourites', favourites) ? '' : 'This device’s storage is full. The last change will be lost when you close the page.'; show(); }
async function shrink(file) {
  const b = await createImageBitmap(file), k = Math.max(320 / b.width, 320 / b.height), c = el('canvas', { width: 320, height: 320 });
  c.getContext('2d').drawImage(b, (320 - b.width * k) / 2, (320 - b.height * k) / 2, b.width * k, b.height * k);
  return c.toDataURL('image/jpeg', 0.8);
}
$('add').onclick = () => { favourites.push({ name: 'New' }); keep(); list(); $('list').lastElementChild.querySelector('input').select(); };
$('pause').onchange = () => { opt.pause = +$('pause').value; save(); };
$('place').onchange = () => { opt.place = $('place').value; save(); };
$('optWords').onchange = () => { opt.words = $('optWords').checked; save(); };
$('optVoice').onchange = () => { opt.voice = $('optVoice').checked; save(); };
$('lang').onchange = async () => {
  const before = opt.lang;
  opt.lang = $('lang').value; $('lang').disabled = true; $('note').textContent = `Downloading ${LANGS[opt.lang].name} (${LANGS[opt.lang].mb} MB, once)`;
  try { await loadVoice(); $('note').textContent = `${LANGS[opt.lang].name} is ready.`; } catch { opt.lang = before; $('lang').value = before; $('note').textContent = 'That didn’t download. Check the connection and try again.'; }
  $('lang').disabled = false; tokens = []; state = 'home'; save();
};
$('settingsClose').onclick = () => $('settings').close();
$('place').append(...places.map(p => el('option', { value: p.id }, p.name)));
$('lang').append(...Object.entries(LANGS).map(([v, l]) => el('option', { value: v }, l.name)));

// ---- start ----
async function begin(first) {
  $('go').disabled = true; $('bar').hidden = false; $('setupNote').textContent = 'Getting ready. The first time takes a little longer.';
  try {
    if (first) { audioContext(); await listen(() => {}); closeMic(); }
    await loadVoice();
    store.set('ready', true);
    $('setup').hidden = true; $('main').hidden = false; show('home');
  } catch (e) {
    $('setupNote').textContent = e.name === 'NotAllowedError' ? 'The microphone is blocked. Allow it for this page, then try again.' : `That didn’t work: ${e.message}. Check the connection and try again.`;
    $('bar').hidden = true; $('go').disabled = false;
  }
}
$('go').onclick = () => begin(true);
if ('serviceWorker' in navigator) {
  try {
    await navigator.serviceWorker.register('../sw.js');
    await navigator.serviceWorker.ready;
    if (!crossOriginIsolated && !sessionStorage.getItem('voicekb.reloaded')) { sessionStorage.setItem('voicekb.reloaded', '1'); location.reload(); await new Promise(() => {}); }
  } catch (e) { console.warn('Running on one core:', e); }
}
$('go').disabled = false;
if (store.get('ready')) begin(false);
globalThis.speechSynthesis?.addEventListener?.('voiceschanged', () => { if (state !== 'listening') show(); });
