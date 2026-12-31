// The keyboard's page. Native is Keyboard.java, which records, recognizes, and types into the app being used.
import { tokenize, clean, choices, takeReading, removeRange } from '../text.js';
import { searches, messages, picture } from '../few-words/search.js';
import { next, add, say, sentence } from '../few-words/sentence.js';
import { START, el, spoken } from '../few-words/favourites.js';

const $ = id => document.getElementById(id);
const saved = (k, d) => { try { return JSON.parse(Native.get(k)) ?? d; } catch { return d; } };
let opt, favourites, tokens = [], state = 'home', picked = null, making = false, parts = [], searching = false;
const load = () => { opt = { lang: 'en', pause: 4, words: false, voice: true, press: true, sentence: true, abc: true, ...saved('options', {}) }; favourites = saved('favourites', START); };

const found = () => (searching ? searches : messages)(tokens, opt.lang, favourites);

function card(text, favourite) {
  const pic = favourite?.photo ? el('img', { src: favourite.photo, alt: '' }) : el('span', { className: 'pic', ariaHidden: 'true' }, picture(text) || (favourite && picture(favourite.name)) || '💬');
  const box = el('div', { className: 'cell' }, el('button', { className: 'card', onclick: () => { Native.put(text, opt.press); tokens = []; picked = null; show('home'); } }, pic, el('b', {}, favourite?.name ?? text)));
  if (opt.voice && Native.canSay(opt.lang)) box.append(el('button', { className: 'say', ariaLabel: `Say ${text}`, onclick: () => Native.say(favourite?.name ?? text, opt.lang) }, '🔊'));
  return box;
}

const SAY = { home: 'Tap and talk, or pick a picture', listening: 'I’m listening. Take your time.', thinking: 'One moment', choose: 'Which one?', again: 'Let’s try again, or pick a picture', nomic: 'The microphone is off. A grown-up can open the Few Words app to turn it on.', letters: 'This box needs letters. Tap ABC.' };
// Building a sentence: what is made so far along the top, and what can come next below.
function build() {
  const text = sentence(parts, searching), busy = state === 'listening' || state === 'thinking';
  $('say').hidden = !busy && state !== 'nomic' && parts.length > 0; $('made').hidden = !$('say').hidden;
  if (!busy && state !== 'nomic') $('say').textContent = state === 'again' ? 'Let’s try again, or tap a start' : 'Tap a start, or talk';
  $('made').replaceChildren(...parts.map((p, i) => el('button', { ariaLabel: `Take out ${p.text}`, onclick: () => { parts = parts.slice(0, i).concat(parts[i].kind === 'said' || i === parts.length - 1 ? parts.slice(i + 1) : []); show('home'); } }, i ? p.text : p.text[0].toUpperCase() + p.text.slice(1))));
  $('home').disabled = false;
  $('use').hidden = busy || !parts.length;
  $('hear').hidden = $('use').hidden || !Native.canSay(opt.lang);
  $('hear').onclick = () => Native.say(text, opt.lang);
  $('use').onclick = () => { Native.put(text, opt.press); parts = []; making = false; show('home'); };
  $('cards').className = 'favourites parts';
  $('cards').replaceChildren(...next(parts, favourites, opt).map(p => el('div', { className: 'cell' }, el('button', { className: 'card', onclick: () => { parts = add(parts, p); show('home'); } },
    p.photo ? el('img', { src: p.photo, alt: '' }) : el('span', { className: 'pic', ariaHidden: 'true' }, p.pic || picture(p.name) || '💬'), el('b', {}, p.text)))));
  if (!$('cards').childElementCount) $('cards').append(el('p', { className: 'hint' }, 'Tap “Use it”, or talk to add more.'));
  $('cards').scrollTop = 0; $('made').scrollLeft = 9999; $('made').scrollLeft = 9999;
}
$('sentence').onclick = () => { parts = say([], tokens.map(t => t.text).join(' ')); tokens = []; picked = null; making = true; show('home'); };

function show(to = state) {
  state = to;
  for (const id of ['made', 'hear', 'use']) $(id).hidden = true;
  $('say').hidden = false;
  $('sentence').hidden = making || !opt.sentence || opt.lang !== 'en' || state === 'letters';
  const choosing = state === 'choose', busy = state === 'listening' || state === 'thinking';
  $('say').textContent = SAY[state];
  $('talk').className = state;
  $('talkText').textContent = state === 'listening' ? 'Done' : state === 'thinking' ? '' : 'Talk';
  $('talk').disabled = state === 'thinking' || state === 'letters';
  $('home').disabled = !choosing && !busy && state !== 'again';
  $('letters').className = state === 'letters' ? 'big' : '';
  $('letters').hidden = !opt.abc && state !== 'letters';
  $('cards').className = choosing ? 'choices' : 'favourites';
  $('cards').replaceChildren(...(state === 'letters' ? [] : choosing ? found().map(s => card(s.text, s.favourite)) : favourites.map(f => card(f.search || f.name, f))));
  $('cards').inert = $('sentence').disabled = busy;
  $('cards').style.pointerEvents = busy ? 'none' : '';
  $('words').hidden = !choosing || !opt.words;
  $('words').replaceChildren(...tokens.map((t, i) => el('button', { ariaPressed: String(picked === i), onclick: () => { picked = picked === i ? null : i; show(); } }, t.text)));
  if (making) return build();
  const other = choosing && opt.words && picked !== null && tokens[picked];
  $('others').hidden = !other;
  if (other) {
    const change = make => () => { tokens = make(); picked = null; show(tokens.length ? 'choose' : 'home'); };
    $('others').replaceChildren(...choices(tokens, picked).map(o => el('button', { onclick: change(() => takeReading(tokens, picked, o, opt.lang)) }, o.text)),
      el('button', { className: 'gone', onclick: change(() => removeRange(tokens, picked, picked)) }, 'Take it out'));
  }
}
$('talk').onclick = () => {
  if (state === 'listening') return Native.done();
  tokens = []; picked = null; show('listening');
  Native.talk(opt.lang, spoken(favourites), opt.pause);
};
$('home').onclick = () => { if (state === 'listening' || state === 'thinking') Native.cancel(); making = false; parts = []; tokens = []; picked = null; show('home'); };
$('back').onclick = () => Native.back();
$('go').onclick = () => Native.go();
$('letters').onclick = () => Native.letters();

globalThis.page = {
  field: f => { load(); making = false; parts = []; searching = f.search; tokens = []; picked = null; $('go').setAttribute('aria-label', f.search ? 'Search' : 'Go'); show(f.letters ? 'letters' : 'home'); },
  thinking: () => show('thinking'),
  nomic: () => show('nomic'),
  heard: words => { tokens = clean(tokenize(words, opt.lang), opt.lang); if (making) { const n = parts.length; parts = say(parts, tokens.map(t => t.text).join(' ')); tokens = []; return show(parts.length > n ? 'home' : 'again'); } show(found().length ? 'choose' : 'again'); },
};
load(); show(); Native.ready();
