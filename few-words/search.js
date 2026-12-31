// Pure rules: what was heard -> a few searches to choose from, and a picture for each.
import { choices, takeReading } from '../text.js';

export const bare = s => s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const LEAD = /^(?:(?:um|uh|please|hey|ok|okay|can (?:i|you|we)|could you|i|i'm|we|want|wanna|would like|like|need|to|let's|let me|show|me|find|see|watch|look at|look for|looking for|search|for|play|put on|go to|google|youtube)\s+)+/i;

// Fragments are kept as they are. Only asking words and repeats go: "I want train blue train" -> "train blue".
export function query(tokens, lang, repeats = false) {
  let s = tokens.map((t, i) => (i ? t.pre : '') + t.text).join('').replace(/\s+/g, ' ').trim();
  if (lang === 'yue') return s;
  if (lang === 'en') s = s.replace(LEAD, '') || s;
  if (repeats) return s;
  const seen = new Set();
  return s.split(' ').filter(w => { const k = bare(w); return k && !seen.has(k) && seen.add(k); }).join(' ');
}

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    row = next;
  }
  return row[b.length];
}
// A favourite is said by its name or by the person's own words for it ("choo choo").
const saysOf = f => [f.name, ...(f.says ?? '').split(',')].map(bare).filter(Boolean);
const said = (heard, f) => saysOf(f).some(w => ` ${heard} `.includes(` ${w} `));
const near = (heard, f) => saysOf(f).some(w => w.length > 3 && distance(heard, w) <= Math.floor(w.length / 4));

// Up to `most` different searches. What was heard comes first, unless it is exactly somebody's word for a favourite.
export function searches(tokens, lang, favourites = [], most = 3) {
  const out = [], add = (text, favourite) => {
    if (text && !out.some(o => bare(o.text) === bare(text))) out.push({ text, favourite });
  };
  const text = query(tokens, lang), heard = bare(query(tokens, lang, true)); // “choo choo” needs both
  if (!heard) return [];
  const asFavourite = favourites.filter(f => saysOf(f).includes(heard));
  for (const f of asFavourite) add(f.search || f.name, f);
  add(text);
  for (const f of favourites) if (said(heard, f) || near(heard, f)) add(f.search || f.name, f);
  const doubtful = tokens.map((t, i) => [t.p ?? 1, i]).sort((a, b) => a[0] - b[0]);
  for (let k = 0; k < 4; k++) for (const [, i] of doubtful) {
    const o = choices(tokens, i)[k];
    if (o) add(query(takeReading(tokens, i, o, lang), lang));
  }
  return out.slice(0, most);
}

// For a message rather than a search: what was said is kept whole, with a full phrase offered beside it.
// "want music" -> "I want music"; "music" -> "Music" or "I want music".
const WHOLE = /^(?:i|i'm|i'll|i've|you|he|she|it|it's|we|they|my|the|this|that|there|can|could|will|do|does|is|are|am|what|where|when|who|why|how|yes|no|ok|okay|stop|hello|hi|hey|bye|thank|thanks|sorry|please|let's|look|help|go|come|not|don't|tell)\b/i;
const VERB = /^(?:want|need|like|love|hate|feel|don't (?:want|like))\b/i;
export function messages(tokens, lang, favourites = [], most = 3) {
  const out = [], up = s => s && s[0].toUpperCase() + s.slice(1), down = s => /^[A-Z][a-z]*( |$)/.test(s) && !/^I\b/.test(s) ? s[0].toLowerCase() + s.slice(1) : s;
  const push = text => { if (text && !out.some(o => bare(o.text) === bare(text))) out.push({ text, favourite: favourites.find(f => saysOf(f).includes(bare(text))) }); };
  const offer = toks => {
    const text = toks.map((t, i) => (i ? t.pre : '') + t.text).join('').replace(/\s+/g, ' ').trim().replace(/’/g, "'");
    if (lang !== 'en') return push(text);
    if (VERB.test(text)) push('I ' + down(text));
    push(up(text));
    if (!VERB.test(text) && !WHOLE.test(text) && text.split(' ').length <= 4) push('I want ' + down(text));
  };
  offer(tokens);
  const doubtful = tokens.map((t, i) => [t.p ?? 1, i]).sort((a, b) => a[0] - b[0]);
  for (let k = 0; k < 4 && out.length < most; k++) for (const [, i] of doubtful) { const o = choices(tokens, i)[k]; if (o) offer(takeReading(tokens, i, o, lang)); }
  return out.slice(0, most);
}

const PICTURES = `🚂 train trains railway steam locomotive|🚇 subway metro mtr|🚌 bus buses|🚗 car cars|🏎️ race racing|🚚 truck trucks lorry|🚜 tractor digger excavator|🚒 fire engine firetruck|🚓 police|🚑 ambulance|✈️ plane planes airplane aeroplane|🚁 helicopter|🚀 rocket rockets space|🛳️ ship ships boat boats|🚲 bike bikes bicycle|🛗 lift lifts elevator elevators|🦖 dinosaur dinosaurs dino trex|🐱 cat cats kitten kitty|🐶 dog dogs puppy|🐴 horse horses pony|🐟 fish|🦈 shark sharks|🐳 whale whales|🐙 octopus|🐘 elephant elephants|🦁 lion lions|🐯 tiger tigers|🐻 bear bears|🐼 panda pandas|🐵 monkey monkeys|🐰 rabbit bunny|🐦 bird birds|🦋 butterfly|🐝 bee bees|🐸 frog frogs|🐍 snake snakes|🐷 pig pigs|🐮 cow cows|🐔 chicken|🐧 penguin penguins|🌙 moon|⭐ star stars|☀️ sun sunny|🪐 planet planets saturn|🌍 earth world|🌈 rainbow|🌧️ rain rainy|⛄ snow snowman|🌊 sea ocean beach|🌋 volcano|🌳 tree trees|🌸 flower flowers|🎵 music song songs|🥁 drum drums|🎹 piano|🎸 guitar|⚽ football soccer ball|🏀 basketball|🏊 swim swimming|🎮 game games minecraft roblox|🧱 lego blocks|🧸 toy toys teddy|🎈 balloon balloons|🎂 birthday cake|🍕 pizza|🍦 ice cream|🍎 apple|🍌 banana|🍪 cookie cookies|🍟 fries chips|🎨 paint painting draw drawing|📚 book books story|🔢 number numbers counting|🔤 letters alphabet abc|🤖 robot robots|🦸 superhero superheroes spiderman batman|👻 ghost|🏰 castle|👸 princess|🎬 film movie movies|📺 cartoon cartoons show|🌀 fan fans spin spinning|🧼 washing machine|🏠 house home|🎢 rollercoaster coaster|🎆 fireworks`
  .split('|').flatMap(l => { const [e, ...ws] = l.split(' '); return ws.map(w => [w, e]); });
const PICTURE = new Map(PICTURES);
export const picture = text => bare(text).split(' ').map(w => PICTURE.get(w)).find(Boolean) ?? null;

const PLACES = {
  google: ['Google (safe search)', q => `https://www.google.com/search?safe=active&q=${q}`],
  images: ['Google pictures (safe search)', q => `https://www.google.com/search?safe=active&tbm=isch&q=${q}`],
  youtube: ['YouTube', q => `https://www.youtube.com/results?search_query=${q}`],
  kids: ['YouTube Kids', q => `https://www.youtubekids.com/search?q=${q}`],
};
export const places = Object.entries(PLACES).map(([id, [name]]) => ({ id, name }));
export const link = (place, text) => (PLACES[place] ?? PLACES.google)[1](encodeURIComponent(text));

// Ends a recording once speech has been followed by `pause` seconds of quiet. Feed it chunks; true means stop.
export function quietAfter(pause, rate = 16000, giveUp = 25) {
  let floor = 0.02, spoke = false, quiet = 0, all = 0;
  return chunk => {
    let sum = 0;
    for (const v of chunk) sum += v * v;
    const level = Math.sqrt(sum / chunk.length), t = chunk.length / rate;
    all += t;
    floor = level < floor ? level : floor + (level - floor) * t * 0.05;
    if (level > Math.max(0.008, floor * 3)) { spoke = true; quiet = 0; } else quiet += t;
    return spoke ? quiet >= pause : all >= giveUp;
  };
}
