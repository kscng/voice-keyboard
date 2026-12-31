// The app's own screen: turning the keyboard on, then its settings. Native is SetupActivity.java.
import { LANGS } from '../text.js';
import { START as PIN, attempt, waiting } from './pin.js';
import { START, el, editor } from '../few-words/favourites.js';

const $ = id => document.getElementById(id);
const saved = (k, d) => { try { return JSON.parse(Native.get(k)) ?? d; } catch { return d; } };
const opt = { lang: 'en', pause: 4, words: false, voice: true, press: true, sentence: true, abc: true, ...saved('options', {}) };
const favourites = saved('favourites', START);
const note = text => { $('note').textContent = text; };
const save = (key, value) => note(Native.set(key, JSON.stringify(value)) ? '' : 'This tablet’s storage is full, so that wasn’t saved.');

function check() {
  const step = Native.step();
  $('steps').hidden = !step; $('ready').hidden = !!step;
  for (const i of [1, 2, 3]) $('s' + i).className = i === step ? 'now' : i < step ? 'done' : '';
}
globalThis.page = { check };
for (const id of ['turnOn', 'microphone', 'choose']) $(id).onclick = () => Native[id]();
$('again').onclick = () => Native.choose();

// ---- the parent PIN: chosen the first time, then asked for whenever the settings are opened ----
let lock = saved('lock', PIN), typed = '', first = null, setting = false, left = 0;
const keepLock = l => { lock = l; return Native.set('lock', JSON.stringify(l)); };
function gate(text = '') {
  $('gate').hidden = false; $('settings').hidden = true;
  $('gateTitle').textContent = !setting ? 'Parent PIN' : first === null ? 'Choose a parent PIN' : 'Type it once more';
  $('gateNote').textContent = text || (setting && first === null ? 'Four numbers. Keep a note of it: if it’s forgotten, the only way back in is to clear the app’s storage, which removes your favourites and sentences.' : '');
  $('dots').textContent = '●'.repeat(typed.length) + '○'.repeat(4 - typed.length);
}
function ask(change = false) { typed = ''; first = null; setting = change || !lock.pin; gate(); $('gate').scrollIntoView(); }
function shut() { typed = ''; first = null; $('gate').hidden = $('settings').hidden = true; }
function unlock() {
  const v = saved('speed', null); $('speed').textContent = v ? `Speed on this tablet: the last ${v.sound} seconds of sound took ${v.took} seconds to turn into words.` : '';
  $('gate').hidden = true; $('settings').hidden = false;
  editor($('list'), $('add'), favourites, () => save('favourites', favourites), note);
}
function full() {
  const t = typed; typed = '';
  if (setting) {
    if (first === null) { first = t; return gate(); }
    if (t !== first) { first = null; return gate('Those didn’t match. Choose again.'); }
    setting = false;
    if (!keepLock({ ...PIN, pin: t })) { lock = { ...PIN }; setting = true; first = null; return gate('This tablet’s storage is full, so the PIN wasn’t saved.'); }
    return unlock();
  }
  const r = attempt(lock, t, Date.now()); keepLock(r.lock);
  if (r.open) return unlock();
  const s = waiting(r.lock, Date.now()); gate(s ? `Too many tries. Wait ${s} seconds.` : 'That isn’t the PIN.');
}
function key(k) {
  if (k === '⌫') typed = typed.slice(0, -1);
  else {
    const s = setting ? 0 : waiting(lock, Date.now());
    if (s) return gate(`Too many tries. Wait ${s} seconds.`);
    typed += k;
  }
  typed.length === 4 ? full() : gate();
}
$('pad').append(...['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map(k => k ? el('button', { type: 'button', ariaLabel: k === '⌫' ? 'Delete' : k, onclick: () => key(k) }, k) : el('span')));
$('open').onclick = () => ask();
$('newPin').onclick = () => ask(true);
$('lockNow').onclick = shut;
// Choosing a photo leaves the app for a moment; being away longer locks the settings.
document.addEventListener('visibilitychange', () => { if (document.hidden) left = Date.now(); else if (left && Date.now() - left > 60000) shut(); });
setInterval(() => { if (document.hidden && left && Date.now() - left > 60000) shut(); }, 5000);

const langs = JSON.parse(Native.langs());
$('lang').append(...langs.map(l => el('option', { value: l }, LANGS[l]?.name ?? l)));
$('langRow').hidden = langs.length < 2;
$('lang').value = opt.lang; $('pause').value = opt.pause;
$('lang').onchange = () => { opt.lang = $('lang').value; save('options', opt); };
$('pause').onchange = () => { opt.pause = +$('pause').value; save('options', opt); };
for (const [id, key] of [['press', 'press'], ['optSentence', 'sentence'], ['optAbc', 'abc'], ['optWords', 'words'], ['optVoice', 'voice']]) {
  $(id).checked = opt[key];
  $(id).onchange = () => { opt[key] = $(id).checked; save('options', opt); };
}
for (const id of ['phrases', 'things']) { $(id).value = opt[id] ?? ''; $(id).oninput = () => { opt[id] = $(id).value; save('options', opt); }; }
check();
