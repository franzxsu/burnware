/* Emergency: numbers to call, the phrases that get you help, and an allergy card to show at restaurants.
   #/emergency   #/emergency?allergy=1 */
import { h, icon, btn, toast, frag } from '../lib/dom.js';
import { trip } from '../lib/data.js';
import { kv } from '../lib/store.js';
import { topbar, section, pcard, showBig, jtext, jspan, mixed } from './parts.js';
import { kana } from '../lib/ruby.js';

/* allergens: the names staff will recognise (kana where shops usually write kana) */
const ALLERGENS = [
  ['{卵|たまご}', 'egg'], ['{乳製品|にゅうせいひん}', 'dairy (milk)'], ['{小麦|こむぎ}', 'wheat'], ['そば', 'buckwheat (soba)'], ['ピーナッツ', 'peanuts'],
  ['エビ', 'shrimp'], ['カニ', 'crab'], ['くるみ', 'walnuts'], ['ナッツ{類|るい}', 'tree nuts'], ['{大豆|だいず}', 'soy'], ['ごま', 'sesame'],
  ['{魚|さかな}', 'fish'], ['{貝|かい}', 'shellfish'], ['{果物|くだもの}', 'fruit'],
];
export function allergyLines(picked, opts) {
  const names = picked.map(i => ALLERGENS[i][0]), en = picked.map(i => ALLERGENS[i][1]);
  if (!names.length) return null;
  const joined = names.length === 1 ? names[0] + 'アレルギー' : names.length === 2 ? names[0] + 'と' + names[1] + 'のアレルギー' : names.join('、') + 'のアレルギー';
  let j = `{私|わたし}は${joined}があります。`, e = `I am allergic to ${en.join(', ')}.`;
  if (opts.severe) { j += '{少|すこ}しでも{食|た}べると{危険|きけん}です。'; e += ' Even a small amount is dangerous.'; }
  if (opts.hidden) { j += 'だしや{調味料|ちょうみりょう}に{入|はい}っていてもだめです。'; e += ' It must not be in the broth or seasonings either.'; }
  j += '{入|はい}っていない{料理|りょうり}はどれですか。'; e += ' Which dishes don’t contain it?';
  return { id: 'allergy.card', j, e, k: kana(j) };
}

export async function render(ctx) {
  const { root, query } = ctx;
  root.append(topbar({ title: 'Emergency', back: '/trip', sub: 'Help, hospitals, lost things, allergies' }));
  const call = (num, big, label) => h('a', { href: 'tel:' + num }, h('b', big), h('span', label));
  root.append(h('div.emerg', call('110', '110', 'Police (ひゃくとおばん)'), call('119', '119', 'Ambulance · fire'), call('05038162787', '24h', 'Japan Visitor Hotline (English)')),
    h('p.hint', '110 and 119 are free from any phone. The Japan Visitor Hotline (050-3816-2787) is run by the Japan National Tourism Organization, 24 hours, in English. Not sure if you need an ambulance? In Tokyo, Osaka and some other areas, #7119 gives medical advice.'));
  const card = h('div'); root.append(section('Allergy card', null, card, 'utensils'));
  const picked = new Set((await kv.get('allergy', [])) || []), opts = Object.assign({ severe: true, hidden: true }, await kv.get('allergyOpts', {}));
  const preview = h('div');
  const chips = h('div.allergy.pad-x', ALLERGENS.map(([j, e], i) => { const b = h('button.chip', { type: 'button', class: picked.has(i) ? 'on' : '' }, jspan(j), h('small', e)); b.addEventListener('click', () => { picked.has(i) ? picked.delete(i) : picked.add(i); b.classList.toggle('on'); save(); }); return b; }));
  const tog = (k, label) => { const b = h('button.chip' + (opts[k] ? '.on' : ''), { type: 'button' }, label); b.addEventListener('click', () => { opts[k] = !opts[k]; b.classList.toggle('on'); save(); }); return b; };
  card.append(h('p.hint', 'Pick what you can’t eat. The card is saved on this phone; show it before you order.'), chips, h('div.chips.wrap.gpad', { style: { marginTop: '10px' } }, tog('severe', 'Even a little is dangerous'), tog('hidden', 'Not in broth or seasonings either')), preview);
  function save() { kv.set('allergy', [...picked]); kv.set('allergyOpts', opts); paint(); }
  function paint() {
    const c = allergyLines([...picked], opts);
    preview.replaceChildren(frag(c ? h('div.plist', { style: { marginTop: '12px' } }, h('div.pc.open.peek', h('div.pc-main', jtext(c.j, 'm'), h('div.en', c.e)), h('div.pc-side'))) : h('p.hint', { style: { marginTop: '10px' } }, 'Nothing picked yet.'),
      c ? h('div.cta-row', btn('btn primary', icon('show', 18) + 'Show it to staff', () => showBig(c))) : null));
  }
  paint();
  const s = await trip.get('emergency').catch(() => null);
  if (s) root.append(section('Get help: phrases', '#/sit/emergency', h('div.plist', s.say.slice(0, 14).map(x => pcard(x)))));
  if (query.allergy) setTimeout(() => card.scrollIntoView({ behavior: 'smooth', block: 'start' }), 200);
  void toast; void mixed;
}
