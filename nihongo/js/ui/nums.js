/* Numbers: prices, counters, times and dates. Listening drills (hear it, type or pick it),
   a speaking drill (say the price on the tag), and tables of every counter with its sound changes.
   #/numbers   #/numbers/price | say | counter | time | date | table */
import { h, icon, btn, haptic, esc, frag } from '../lib/dom.js';
import { nav } from '../lib/nav.js';
import { shuffle } from '../lib/data.js';
import { log } from '../lib/store.js';
import { activity } from '../lib/activity.js';
let answered = 0;
const tally = () => { if (++answered === 10) activity.done('numbers'); };
import { tts, sr } from '../lib/speech.js';
import { num, count, yen, time, time12, date, fmt, randomPrice, COUNTERS, WEEKDAYS, day, month } from '../lib/numbers.js';
import { topbar, srError } from './parts.js';

const MODES = [
  ['price', 'ear', 'Prices: listen', 'Hear a price, type the number (さんぜんごひゃくえん → 3,500)'],
  ['say', 'mic', 'Prices: say it', 'See a price tag, say it out loud'],
  ['counter', 'hash', 'Counters', '3 bottles = さんぼん, 6 cups = ろっぱい…'],
  ['time', 'clock', 'Times', 'Hear a time, pick the clock (しちじ vs いちじ)'],
  ['date', 'calendar', 'Dates', 'Hear a date, pick it (よっか vs ようか)'],
  ['table', 'list', 'Tables', 'Every counter 1–10, days of the month, hours'],
];
const speak = (k, slow) => tts.speak(k, { slow });

export async function render(ctx) {
  const { root, params } = ctx, m = params[0];
  if (m === 'price') return priceListen(ctx);
  if (m === 'say') return priceSay(ctx);
  if (m === 'counter') return choiceDrill(ctx, 'Counters', counterQ);
  if (m === 'time') return choiceDrill(ctx, 'Times', timeQ);
  if (m === 'date') return choiceDrill(ctx, 'Dates', dateQ);
  if (m === 'table') return tables(ctx);
  root.append(topbar({ title: 'Numbers', back: '/trip', sub: 'Prices, counters, times, dates' }),
    h('p.intro', 'Numbers are where conversations break down: a price said fast, a platform number, a time. Drill them until they are automatic.'),
    h('div.modes', MODES.map(([k, ic, t, d]) => h('a.mode', { href: '#/numbers/' + k, html: `${icon(ic)}<span>${t}<small>${esc(d)}</small></span>${icon('chevR', 18)}` }))));
}

/* ---- hear a price, type it ---- */
function priceListen(ctx) {
  const { root } = ctx;
  let n = 0, entry = '', round = 0, right = 0, answered = false;
  const head = h('div.qhead'), box = h('div.answer-box'), fb = h('div.feedback'), reading = h('div.jp.l', { lang: 'ja' });
  const card = h('div.qcard', h('div.prompt', 'How much? Type what you hear.'), h('div.row-btns', btn('play', icon('volume'), () => speak(yen(n))), btn('play', icon('slow'), () => speak(yen(n), true))), box, fb, reading);
  const keys = h('div.keypad', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK'].map(k => btn(k === 'OK' ? 'ok' : 'k', k, () => press(k))));
  root.append(topbar({ title: 'Prices: listen', back: '/numbers' }), head, card, keys);
  next();
  function paint() { box.innerHTML = (entry ? '¥' + fmt(+entry) : '<span class="mini">¥ …</span>'); }
  function next() { n = randomPrice(); entry = ''; answered = false; round++; fb.textContent = ''; fb.className = 'feedback'; reading.innerHTML = ''; paint(); head.replaceChildren(h('span', `Round ${round}`), h('span', `${right} right`)); setTimeout(() => speak(yen(n)), 200); }
  function press(k) {
    haptic();
    if (answered) { if (k === 'OK') next(); return; }
    if (k === '⌫') entry = entry.slice(0, -1); else if (k === 'OK') return check(); else if (entry.length < 7) entry += k;
    paint();
  }
  function check() {
    answered = true; const ok = +entry === n; if (ok) right++;
    fb.className = 'feedback ' + (ok ? 'good' : 'bad'); fb.textContent = ok ? '✓ Right!' : `It was ¥${fmt(n)}`;
    reading.innerHTML = `${esc(yen(n))}<div class="en">¥${fmt(n)} · tap OK for the next one</div>`;
    log.add({ item: 'price', kind: 'num', tag: 'price', ok }); activity.add('items', 1); activity.add(ok ? 'ok' : 'bad', 1); tally();
    head.replaceChildren(h('span', `Round ${round}`), h('span', `${right} right`));
  }
}

/* ---- read a price tag out loud ---- */
const KN = { 〇: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
export function kanjiNum(s) {   // 三千五百 → 3500 (what speech recognition sometimes writes)
  let total = 0, man = 0, cur = 0, d = 0;
  for (const c of s) {
    if (c in KN) d = KN[c];
    else if (c === '十') { cur += (d || 1) * 10; d = 0; }
    else if (c === '百') { cur += (d || 1) * 100; d = 0; }
    else if (c === '千') { cur += (d || 1) * 1000; d = 0; }
    else if (c === '万') { man += (cur + d || 1) * 10000; cur = 0; d = 0; }
  }
  return total + man + cur + d;
}
function heardNumber(t) {
  const s = t.normalize('NFKC').replace(/[,，円えん\s]/g, '');
  const digits = s.match(/\d+/); if (digits && !/[一二三四五六七八九十百千万]/.test(s)) return +digits[0];
  const m = s.match(/[〇一二三四五六七八九十百千万\d]+/); if (!m) return NaN;
  return kanjiNum(m[0].replace(/\d/g, (x) => '〇一二三四五六七八九'[+x]));
}
function priceSay(ctx) {
  const { root } = ctx;
  let n = 0, round = 0, right = 0;
  const tag = h('div.big'), out = h('div.heard'), reveal = h('div.jp.l', { lang: 'ja' });
  const mic = h('button.mic', { type: 'button', 'aria-label': 'Say it', html: icon('mic', 30) });
  mic.addEventListener('click', listen);
  const card = h('div.qcard', h('div.prompt', 'Say this price out loud.'), tag, h('div.turn-tools', sr.ok() ? mic : null, btn('btn ghost', icon('eye', 18) + 'Show the reading', show)), out, reveal);
  const nextB = btn('btn primary wide', 'Next price', next);
  root.append(topbar({ title: 'Prices: say it', back: '/numbers' }), card, nextB, h('p.hint', sr.ok() ? 'Tap the mic and say it. Or say it to yourself, then show the reading and play it.' : 'Say it out loud, then tap “Show the reading” and listen to check yourself.'));
  next();
  function next() { n = randomPrice(); round++; tag.textContent = '¥' + fmt(n); out.innerHTML = ''; reveal.innerHTML = ''; }
  function show() { reveal.innerHTML = `${esc(yen(n))}`; reveal.append(h('div.row-btns', btn('play', icon('volume'), () => speak(yen(n))), btn('play', icon('slow'), () => speak(yen(n), true)))); speak(yen(n)); activity.add('speak', 1); }
  async function listen() {
    mic.classList.add('on'); out.innerHTML = '<span class="mini">Listening…</span>';
    try {
      const r = await sr.listen({ onInterim: (t) => { out.innerHTML = `<span class="jp">${esc(t)}</span>`; } });
      mic.classList.remove('on');
      const got = r.alts.map(heardNumber).find(x => x === n) ?? heardNumber(r.text);
      const ok = got === n; if (ok) right++;
      out.innerHTML = `${ok ? '✓ ' : ''}Heard: <span class="jp">${esc(r.text || '…')}</span>${ok ? '' : ' <small class="mini">(not ¥' + fmt(n) + ')</small>'}`;
      log.add({ item: 'price-say', kind: 'num', tag: 'say', ok }); activity.add('speak', 1); tally();
      show();
    } catch (e) { mic.classList.remove('on'); out.innerHTML = `<span class="mini">${esc(srError(e))}</span>`; }
  }
  void round; void right;
}

/* ---- multiple-choice drills (counters, times, dates) ---- */
function choiceDrill(ctx, title, make) {
  const { root } = ctx;
  let round = 0, right = 0, q = null;
  const head = h('div.qhead'), card = h('div.qcard'), opts = h('div.qopts'), after = h('div.cta-row');
  root.append(topbar({ title, back: '/numbers' }), head, card, opts, after);
  next();
  function next() {
    q = make(); round++; after.replaceChildren(); delete opts.dataset.done;
    head.replaceChildren(h('span', `Round ${round}`), h('span', `${right} right`));
    card.replaceChildren(frag(h('div.prompt', q.prompt), q.big ? h('div.big', q.big) : null, q.audio ? h('div.row-btns', btn('play', icon('volume'), () => speak(q.audio)), btn('play', icon('slow'), () => speak(q.audio, true))) : null));
    if (q.audio) setTimeout(() => speak(q.audio), 200);
    opts.className = 'qopts' + (q.two ? ' two' : '');
    opts.replaceChildren(...q.opts.map(o => { const b = btn('qopt', '', () => pick(o, b)); if (q.jpOpts) b.innerHTML = `<span class="jp" lang="ja">${esc(o)}</span>`; else b.textContent = o; return b; }));
  }
  function pick(o, b) {
    if (opts.dataset.done) return; opts.dataset.done = '1'; haptic();
    const ok = o === q.answer; if (ok) right++;
    opts.querySelectorAll('.qopt').forEach(x => { x.disabled = true; if (x.textContent === q.answer) x.classList.add('ok'); });
    if (!ok) b.classList.add('bad');
    card.append(frag(h('div.feedback.' + (ok ? 'good' : 'bad'), ok ? '✓ Right' : 'Answer: ' + q.answer), q.explain ? h('div.jp.m', { lang: 'ja' }, q.explain) : null));
    if (q.say) speak(q.say);
    log.add({ item: title, kind: 'num', tag: title.toLowerCase(), ok }); activity.add('items', 1); activity.add(ok ? 'ok' : 'bad', 1); tally();
    after.replaceChildren(btn('btn primary', 'Next', next));
  }
}
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
const TRICKY = [1, 3, 4, 6, 8, 10, 1, 3, 6, 8, 2, 5, 7, 9];
const DRILL_COUNTERS = ['hon', 'hai', 'hiki', 'ko', 'kaif', 'haku', 'fun', 'nin', 'tsu', 'satsu', 'sai', 'mai', 'kai', 'zen', 'soku', 'chaku', 'nen', 'jikan'];
function counterQ() {
  const key = pickOne(DRILL_COUNTERS), c = COUNTERS[key], n = pickOne(TRICKY), right = count(n, key);
  const wrong = new Set();
  const plainN = (x) => num(x) + (c.c || '');
  if (c.c) wrong.add(plainN(n));
  const swaps = { ほん: ['ぼん', 'ぽん'], ぼん: ['ほん', 'ぽん'], ぽん: ['ほん', 'ぼん'], はい: ['ばい', 'ぱい'], ばい: ['はい', 'ぱい'], ぱい: ['はい', 'ばい'], ひき: ['びき', 'ぴき'], びき: ['ひき', 'ぴき'], ぴき: ['ひき', 'びき'], ふん: ['ぷん'], ぷん: ['ふん'], はく: ['ぱく', 'ばく'], ぱく: ['はく', 'ばく'], かい: ['がい'], がい: ['かい'], そく: ['ぞく'], ぞく: ['そく'] };
  for (const [a, bs] of Object.entries(swaps)) if (right.endsWith(a)) bs.forEach(b => wrong.add(right.slice(0, -a.length) + b));
  if (n === 4 && c.c) { wrong.add('し' + c.c); wrong.add((right.startsWith('よん') ? 'よ' : 'よん') + c.c); }
  if (n === 7 && c.c) wrong.add((right.startsWith('なな') ? 'しち' : 'なな') + c.c);
  if (n === 9 && c.c) wrong.add((right.startsWith('きゅう') ? 'く' : 'きゅう') + c.c);
  if ([1, 6, 8, 10].includes(n) && c.c) wrong.add(num(n) + c.c);
  if (key === 'nin' && n <= 2) { wrong.add(num(n) + 'にん'); }
  if (key === 'tsu') { wrong.add(num(n) + 'つ'); wrong.add(count(n === 10 ? 9 : n + 1, 'tsu')); }
  wrong.delete(right);
  const opts = shuffle([right, ...shuffle([...wrong].filter(w => w && w !== right)).slice(0, 3)]);
  while (opts.length < 3) opts.push(count(Math.min(10, n + opts.length), key) || plainN(n + opts.length));
  return { prompt: `How do you say ${n} ${c.en}? (${n}${c.k})`, big: `${n}${c.k}`, opts: [...new Set(opts)], answer: right, jpOpts: true, say: right, explain: null, two: true };
}
const pad = (x) => String(x).padStart(2, '0');
function timeQ() {
  const h24 = Math.floor(Math.random() * 24), m = pickOne([0, 0, 5, 10, 15, 20, 25, 30, 30, 35, 40, 45, 50, 55, 1, 3, 4, 6, 8]);
  const use12 = Math.random() < 0.4, han = m === 30 && Math.random() < 0.5;
  const audio = use12 ? time12(h24, m, han) : time(h24, m, han);
  const label = (hh, mm) => use12 ? `${hh % 12 || 12}:${pad(mm)} ${hh < 12 ? 'AM' : 'PM'}` : `${hh}:${pad(mm)}`;
  const conf = { 1: [7, 11], 7: [1, 17], 4: [8, 14], 9: [19, 5], 14: [4, 24 % 24], 17: [7, 11], 19: [9, 7] };
  const set = new Set([label(h24, m)]);
  for (const hh of (conf[h24] || [(h24 + 1) % 24, (h24 + 12) % 24])) set.add(label(hh, m));
  set.add(label(h24, (m + 10) % 60)); set.add(label((h24 + 2) % 24, m));
  const opts = shuffle([label(h24, m), ...shuffle([...set].filter(x => x !== label(h24, m))).slice(0, 3)]);
  return { prompt: 'What time did you hear?', audio, opts, answer: label(h24, m), two: true, explain: audio };
}
function dateQ() {
  const mo = 1 + Math.floor(Math.random() * 12), d = pickOne([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 14, 20, 24, 4, 8, 20, 2, 17, 19, 27, 29, 31].filter(x => x <= new Date(2027, mo, 0).getDate()));
  const M = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], label = (m2, d2) => `${M[m2]} ${d2}`;
  const conf = { 4: [8, 14], 8: [4, 18], 2: [20, 12], 20: [2, 21], 14: [24, 4], 24: [14, 4], 1: [10, 11], 9: [19, 5], 7: [17, 1], 17: [7, 27], 19: [9, 29] };
  const set = new Set();
  for (const dd of (conf[d] || [d + 1, d > 1 ? d - 1 : d + 2])) if (dd >= 1 && dd <= 31) set.add(label(mo, dd));
  const moConf = { 4: 7, 7: 4, 9: 1, 1: 7 };
  set.add(label(moConf[mo] || (mo % 12) + 1, d));
  set.delete(label(mo, d));
  return { prompt: 'Which date did you hear?', audio: date(mo, d), opts: shuffle([label(mo, d), ...shuffle([...set]).slice(0, 3)]), answer: label(mo, d), two: true, explain: date(mo, d) };
}

/* ---- tables to look things up ---- */
function tables(ctx) {
  const { root } = ctx;
  root.append(topbar({ title: 'Number tables', back: '/numbers' }), h('p.hint', 'Tap any reading to hear it. Orange = a sound change to remember.'));
  const cell = (k, base) => { const b = h('button.chip' + (base && k !== base ? '.on' : ''), { type: 'button' }, h('span', { lang: 'ja' }, k)); b.addEventListener('click', () => speak(k)); return b; };
  const block = (title, sub, items) => h('section.sec', h('div.sec-head', h('h2', title)), sub ? h('p.hint', sub) : null, h('div.chips.wrap.gpad', items));
  root.append(block('Plain numbers', null, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 100, 300, 600, 800, 1000, 3000, 8000, 10000].map(n => h('span', { style: { display: 'inline-flex', gap: '4px', alignItems: 'center' } }, h('small.mini', fmt(n)), cell(num(n))))));
  for (const [key, c] of Object.entries(COUNTERS)) {
    const regular = (n) => num(n) + (c.c || '');
    root.append(block(`${c.k}: ${c.en}`, `Ask: ${c.q}`, Array.from({ length: c.max || 10 }, (_, i) => i + 1).map(n => h('span', { style: { display: 'inline-flex', gap: '4px', alignItems: 'center' } }, h('small.mini', String(n)), cell(count(n, key), c.c ? regular(n) : count(n, key))))));
  }
  root.append(block('Days of the month', 'From 1 to 10, plus 14, 20 and 24, the reading is special.', Array.from({ length: 31 }, (_, i) => i + 1).map(d => h('span', { style: { display: 'inline-flex', gap: '4px', alignItems: 'center' } }, h('small.mini', String(d)), cell(day(d), num(d) + 'にち')))));
  root.append(block('Months', 'Careful: 4 = し, 7 = しち, 9 = く.', Array.from({ length: 12 }, (_, i) => i + 1).map(m => h('span', { style: { display: 'inline-flex', gap: '4px', alignItems: 'center' } }, h('small.mini', String(m)), cell(month(m), num(m) + 'がつ')))));
  root.append(block('Hours', 'Careful: 4 = よじ, 7 = しちじ, 9 = くじ.', Array.from({ length: 24 }, (_, i) => i + 1).map(x => h('span', { style: { display: 'inline-flex', gap: '4px', alignItems: 'center' } }, h('small.mini', x + ':00'), cell(time(x), num(x) + 'じ')))));
  root.append(block('Days of the week', null, WEEKDAYS.map(([k, r, e]) => h('span', { style: { display: 'inline-flex', gap: '4px', alignItems: 'center' } }, h('small.mini', e.slice(0, 3) + ' ' + k), cell(r)))));
  void nav;
}
