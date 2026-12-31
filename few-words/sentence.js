// Building an English sentence one tap at a time. A sentence is a list of parts { text, kind, pic }; `next` says what
// can sensibly come after it, so every path through the buttons reads as a sentence.
const part = (kind, s) => s.split('|').map(x => { const [pic, text] = x.split(':'); return { text, kind, pic }; });
const STARTS = [
  ...part('want', '🙋:I want'), ...part('like', '👍:I like|👎:I don’t like'), ...part('have', '🤲:Can I have'), ...part('go', '🚗:Can we go to'),
  ...part('feel', '🙂:I feel'), ...part('where', '🔍:Where is'), ...part('look', '👀:Look at'), ...part('about', '📖:Tell me about'), ...part('help', '🤝:Help me'), ...part('done', '✅:Yes|❌:No|🛑:Stop'),
];
const VERBS = [...part('watch', '📺:to watch'), ...part('play', '🧸:to play with'), ...part('go', '🚗:to go to')];
const FOOD = part('thing', '💧:water|🧃:juice|🍎:a snack|🍽️:food');
const TOYS = part('thing', '📱:my tablet|📕:a book|🧸:a toy');
const PLACES = part('thing', '🏠:home|🏫:school|🌳:the park|🛒:the shop|🚽:the toilet|🛏️:bed');
const FEELINGS = part('feeling', '😀:happy|😢:sad|😴:tired|😋:hungry|😠:angry|😨:scared|🤒:sick|🤩:excited');
const PEOPLE = part('thing', '👩:mum|👨:dad|👩‍🏫:my teacher|📱:my tablet|🎒:my bag|🧸:my toy');
const HELPS = part('thing', '📦:open it|🔍:find it|🔧:fix it|👉:with this');
const PLEASE = part('end', '🙏:please|⏰:now|🕓:later'), VERY = part('end', '❗:very much|⏰:now');
// Before words that were said on their own.
const FRONT = STARTS.filter(p => ['want', 'like', 'look', 'about'].includes(p.kind));

// Default favourites are common words; a name a grown-up typed keeps its capitals.
const COMMON = new Set(['Trains', 'Dinosaurs', 'Cats', 'Space', 'Music', 'Football']);
const mine = favourites => favourites.map(f => ({ text: COMMON.has(f.name) ? f.name.toLowerCase() : f.name, kind: 'thing', photo: f.photo, name: f.name }));

/** What a grown-up typed, one per line. */
export const lines = s => [...new Set((s ?? '').split('\n').map(x => x.trim()).filter(Boolean))].slice(0, 24);

/** The buttons to offer after `parts`. Those with `front` go before what is there. */
export function next(parts, favourites, own = {}) {
  const once = list => list.filter((p, i) => list.findIndex(q => q.text.toLowerCase() === p.text.toLowerCase()) === i);
  if (!parts.length) return once([...lines(own.phrases).map(text => ({ text, kind: 'done', name: text })), ...STARTS]);
  const extra = lines(own.things).map(text => ({ text, kind: 'thing', name: text }));
  const last = parts.at(-1), asks = parts.some(p => ['have', 'go', 'want', 'help'].includes(p.kind));
  switch (last.kind) {
    case 'want': return once([...extra, ...mine(favourites), ...VERBS, ...FOOD, ...TOYS]);
    case 'have': return once([...extra, ...FOOD, ...TOYS, ...mine(favourites)]);
    case 'like': case 'look': case 'about': case 'watch': return mine(favourites);
    case 'play': return once([...TOYS, ...mine(favourites)]);
    case 'go': return PLACES;
    case 'feel': return FEELINGS;
    case 'where': return PEOPLE;
    case 'help': return HELPS;
    case 'said': return parts.length === 1 ? FRONT.map(p => ({ ...p, front: true })) : asks ? PLEASE : [];
    case 'feeling': return PLEASE.filter(p => p.text === 'now');
    case 'thing': return asks ? PLEASE : parts[0].kind === 'like' ? VERY : [];
    default: return [];
  }
}
export const add = (parts, p) => p.front ? [{ ...p, front: false }, ...parts] : [...parts, p];
/** Words that were spoken; they join the sentence as one part. */
export function say(parts, text) {
  const t = text.trim().replace(/[.?!,]+$/, '');
  const word = t.split(' ')[0];
  return t ? [...parts, { text: /^[A-Z][a-z]+$/.test(word) ? word.toLowerCase() + t.slice(word.length) : t, kind: 'said' }] : parts;
}
/** The sentence as typed: a capital, a question mark where it asks, and in a message a full stop. */
export function sentence(parts, search) {
  const s = parts.map(p => p.text).join(' ');
  if (!s) return '';
  if (/[.?!]$/.test(s)) return s[0].toUpperCase() + s.slice(1);
  return s[0].toUpperCase() + s.slice(1) + (/^(can|where|what|who|when|why|how|is|are)\b/i.test(s) ? '?' : search ? '' : '.');
}
