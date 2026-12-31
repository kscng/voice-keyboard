// The list of favourites a grown-up edits, used by the web page and the Android app.
export const START = ['Trains', 'Dinosaurs', 'Cats', 'Space', 'Music', 'Football'].map(name => ({ name }));
export const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
// Every way each favourite is said, so the recognizer listens for them.
export const spoken = favourites => favourites.flatMap(f => [f.name, ...(f.says ?? '').split(',')]).map(s => s.trim()).filter(Boolean).join(', ');

export function editor(box, addButton, favourites, keep, problem) {
  const draw = () => {
    box.replaceChildren(...favourites.map((f, i) => {
      const text = (key, label, hint) => el('label', {}, label, el('input', { value: f[key] ?? '', placeholder: hint, maxLength: 80, onchange: e => { const v = e.target.value.trim(); if (key === 'name' && !v) { e.target.value = f.name; return; } f[key] = v; keep(); } }));
      const photo = el('input', { type: 'file', accept: 'image/*', onchange: async e => { try { f.photo = await shrink(e.target.files[0]); } catch { return problem('That picture could not be opened.'); } keep(); draw(); } });
      return el('fieldset', {}, el('legend', {}, f.name), text('name', 'Name'), text('says', 'Also says', 'choo choo, chuffa'), text('search', 'Searches for', f.name),
        el('label', {}, 'Own picture', photo), el('div', { className: 'pair' },
          f.photo ? el('button', { type: 'button', onclick: () => { delete f.photo; keep(); draw(); } }, 'Remove picture') : '',
          el('button', { type: 'button', onclick: () => { favourites.splice(i, 1); keep(); draw(); } }, 'Remove favourite')));
    }));
    addButton.hidden = favourites.length >= 12;
  };
  addButton.onclick = () => { favourites.push({ name: 'New' }); keep(); draw(); box.lastElementChild.querySelector('input').select(); };
  draw();
}
async function shrink(file) {
  const b = await createImageBitmap(file), k = Math.max(320 / b.width, 320 / b.height), c = el('canvas', { width: 320, height: 320 });
  c.getContext('2d').drawImage(b, (320 - b.width * k) / 2, (320 - b.height * k) / 2, b.width * k, b.height * k);
  return c.toDataURL('image/jpeg', 0.8);
}
