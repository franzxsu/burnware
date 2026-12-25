// The Artifacts screen: reads his artifacts from pictures or the shared game window and says for each who should wear it,
// shows the best set for a character, and keeps the list. The sums are in best.js, the reading in work.js, the storage in bag.js.
import { el, icon, sheet, toast, toggle, count } from '../ui.js';
import { kept, keep, set, change } from '../store.js';
import { phone, canShare } from '../map/source.js';
import { canFloat, float } from '../map/float.js';
import { fromGOOD, merge } from '../characters/import.js';
import { setData, buildOf, rate, whoWants, verdict, bestSet, nextUp, SLOT_WORD } from './best.js';
import { SLOTS, TOP_LEVEL, MAIN_ODDS, ROLL, ROLL_SIZE, NAMES, mainValue } from './stats.js';
import { bag, put, wear } from './bag.js';
import { reader } from './reader.js';

const load = async (n) => { const r = await fetch(new URL(`../../data/${n}.json`, import.meta.url)); if (!r.ok) throw new Error(n); return r.json(); };
const many = (n, one, more = `${one}s`) => `${count(n)} ${n === 1 ? one : more}`, cap = (t) => t[0].toUpperCase() + t.slice(1), either = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} or ${l.at(-1)}`);
const STAT = { ...NAMES, hp: 'Flat HP', atk: 'Flat ATK', def: 'Flat DEF', hp_: 'HP', atk_: 'ATK', def_: 'DEF' }, inText = (k) => (/^(hp|atk|def)_$/.test(k) ? `${STAT[k]}%` : STAT[k]);
const val = (k, v) => (k.endsWith('_') ? `${v.toFixed(1)}%` : count(Math.round(v)));
const TODO = { wear: 'Wear', level: 'Level up', keep: 'Keep', feed: 'Feed' };

/* Pictures come from Enka at run time. Until then, or for good, a drawn sign of the slot or the first letters stand there. */
const SIGN = {
  flower: `<circle cx="12" cy="12" r="2.300"/>${[0, 72, 144, 216, 288].map((a) => `<path d="M12 9.700c-2.700-1.500-2.700-5 0-6.700 2.700 1.700 2.700 5.200 0 6.700z" transform="rotate(${a} 12 12)"/>`).join('')}`,
  plume: '<path d="M4.500 20C6 12 10.500 5.500 19.500 3.500c0 8.500-4.500 13.500-12 14M4.500 20 13 10.500"/>', sands: '<path d="M7 3.500h10M7 20.500h10M8 3.500c0 4.700 2.700 5.800 4 8.500 1.300-2.700 4-3.800 4-8.500M8 20.500c0-4.700 2.700-5.800 4-8.500 1.300 2.700 4 3.800 4 8.500"/>',
  goblet: '<path d="M6.500 4h11c0 6-1.700 9.800-5.500 9.800S6.500 10 6.500 4zM12 13.800v6M8.500 20h7"/>', circlet: '<path d="M4.500 18 3.500 8l4.800 4L12 5.500l3.700 6.500 4.800-4-1 10z"/>',
};
const sign = (slot) => { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${SIGN[slot]}</svg>`; return t.content.firstChild; };
let misses = 0;
function picture(box, file) {
  if (!file || misses > 8) return box; // a server that never answers isn't asked forever
  box.append(el('img', { alt: '', decoding: 'async', loading: 'lazy', referrerPolicy: 'no-referrer', src: `https://enka.network/ui/${file}.png`, onload: () => { misses = -1e9; box.classList.add('ok'); }, onerror: (e) => { misses++; e.target.remove(); } })); return box;
}

export async function open(root, app) {
  root.classList.add('artifacts');
  const [characters, weapons, sets, builds] = await Promise.all(['characters', 'weapons', 'sets', 'builds'].map(load)); setData({ characters, weapons, sets, builds });
  const people = characters.list, setList = sets.list, B = await bag();
  const called = (key) => people[key]?.name ?? key, face = (key) => picture(el('span.face', { 'aria-hidden': 'true' }, el('i', called(key).replace(/[^\p{L} ]/gu, '').split(' ').map((w) => w[0]).slice(0, 2).join(''))), people[key]?.icon);
  const thing = (a) => picture(el('span.thing', { 'aria-hidden': 'true', 'data-stars': a.stars }, sign(a.slot)), setList[a.set]?.icon?.[a.slot]);
  const title = (a) => `${setList[a.set]?.name ?? a.set} ${SLOT_WORD[a.slot]}`, mainText = (a) => `${inText(a.main).replace('%', '').replace(/^Flat /, '')} ${val(a.main, mainValue(a.main, a.stars, a.level))}, level ${a.level}`;

  /* ---- who he plays, and what a piece is worth to them ---- */
  let team = [], lost = [], loose = false, epoch = 0; const cache = new Map();
  function crew() {
    const own = (kept('roster')?.characters ?? []).filter((c) => people[c.key] && buildOf(c.key)), play = kept('play', []).filter((k) => people[k] && buildOf(k)), levels = [...own].sort((a, b) => b.level - a.level); lost = kept('play', []).filter((k) => people[k] && !buildOf(k)); // too new: nobody has checked yet what they need
    team = [...play.map((k) => own.find((c) => c.key === k) ?? { key: k, level: 90, ascension: 6 }), ...levels.filter((c) => !play.includes(c.key))]; epoch++; cache.clear(); loose = !team.length;
    if (loose) { const n = new Map(); for (const a of B.list) if (a.on && people[a.on] && buildOf(a.on)) n.set(a.on, (n.get(a.on) ?? 0) + 1); team = [...n].sort((a, b) => b[1] - a[1]).map(([key]) => ({ key, level: 90, ascension: 6 })); } // nobody picked: whoever wears something is his
  }
  const changed = () => { if (loose) crew(); else { epoch++; cache.clear(); } };
  /** What to do with a piece, for whom, and how good it is for them. */
  function judge(a) {
    const old = cache.get(a.id); if (old?.a === a && old.level === a.level) return old;
    if (!team.length) { const fans = whoWants(a, Object.keys(people).map((key) => ({ key, level: 90 }))).slice(0, 3); return { a, level: a.level, guess: true, what: 'keep', who: fans[0].key, fans, r: rate(a, buildOf(fans[0].key)), why: 'Say who you play for a better answer.' }; }
    const v = verdict(a, team, worn()), fans = whoWants(a, team), who = [v.who, a.on, fans[0].key].find((k) => k && buildOf(k)), j = { a, level: a.level, what: v.verdict, who, fans, gain: v.gain, why: v.reason, r: rate(a, buildOf(who)) }; cache.set(a.id, j);
    if (a.on && !buildOf(a.on)) j.why = `There is no checked build for ${called(a.on)} yet. The number is for ${called(who)}.`; else if (a.on && v.verdict === 'keep') { const g = j.r.score; j.why = g >= 65 ? 'Its stats fit well.' : g >= 40 ? 'Its stats fit partly. A better one would help.' : 'Its stats hardly help. Look for a better one.'; } return j;
  }
  let wornAt = -1, wornList = []; const worn = () => { if (wornAt !== epoch) { wornAt = epoch; wornList = B.list.filter((a) => a.on); } return wornList; };

  /* ---- the answer for one piece ---- */
  const goodness = (n) => (n >= 65 ? 'good' : n >= 40 ? 'fair' : 'bad');
  function ring(n) { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="0 0 80 80" class="ring ${goodness(n)}" role="img" aria-label="${n} of 100"><circle cx="40" cy="40" r="34"/><circle cx="40" cy="40" r="34" pathLength="100" stroke-dasharray="${n} 100" transform="rotate(-90 40 40)"/><text x="40" y="49">${n}</text></svg>`; return t.content.firstChild; }
  const bars = (s) => el('span.bars', { role: 'img', 'aria-label': `${many(s.rolls, 'upgrade')}, ${s.use === 'useful' ? 'helps' : s.use === 'little' ? 'helps a little' : 'wasted'}` }, Array.from({ length: s.rolls }, () => el(`i.${s.use}`)));
  function headline(j) {
    const n = called(j.who); if (j.guess) return `Good for ${n}`; if (j.what === 'wear') return `${n} should wear this`; if (j.what === 'level') return `Level it up for ${n}`; if (j.what === 'feed') return 'Feed it to a better one';
    return j.a.on ? `${called(j.a.on)} wears it` : j.fans[0] && /rare/.test(j.why) ? 'Keep it for later' : `Keep it for ${n}`;
  }
  function answer(a, { again = () => draw(), after = () => {} } = {}) {
    const j = judge(a), { r } = j, top = TOP_LEVEL[a.stars] ?? 20, doubt = new Set(a.check ?? []), fix = () => edit(a, again), n = Math.round(j.gain ?? 0), show = j.what === 'feed' || a.level >= top ? r.score : r.later.expected;
    const odd = ['set', 'slot', 'stars', 'level', 'main'].filter((k) => doubt.has(k)), word = { set: 'the set', slot: 'the kind', stars: 'the stars', level: 'the level', main: 'the main stat' };
    const stronger = !j.guess && ['wear', 'level'].includes(j.what) && n >= 2 ? ` About ${n}% stronger${j.what === 'level' ? ' then' : ''}.` : '', later = a.level < top && j.what !== 'feed' && r.later.expected > r.score + 4 ? `${r.score} now, about ${r.later.expected} at level ${top}.` : '';
    return el('article.answer',
      el('header.strip', { 'data-stars': a.stars }, el('h2', doubt.has('set') ? `${cap(SLOT_WORD[a.slot])}, which set?` : title(a)), el('p', mainText(a), a.on ? `, on ${called(a.on)}` : '')),
      odd.length > 0 && el('button.odd', { onclick: fix }, el('span.grow', `Please check ${either(odd.map((k) => word[k])).replace(' or ', ' and ')}.`), el('b', 'Check')),
      el('div.stats', r.subs.map((s, i) => { const bad = doubt.has(`sub${i}`); return el(bad ? 'button.stat.doubt' : 'div.stat', bad ? { onclick: fix, 'aria-label': `Check ${STAT[s.key]} ${val(s.key, s.value)}` } : {}, el('span.grow', STAT[s.key], bad && el('small', 'Is this right?')), bars(s), el('b.num', val(s.key, s.value))); }),
        a.pending && el('div.stat.later', el('span.grow', STAT[a.pending.key], el('small', 'from level 4')), el('b.num', val(a.pending.key, a.pending.value))),
        r.subs.length > 0 && el('p.key', `Each bar is one upgrade. Green ones help ${called(j.who)}, the others are wasted.`)),
      el('div.verdict', { 'data-what': j.what }, ring(show), el('div', el('h3', headline(j)), el('p', j.why, stronger), later && el('p', later))),
      el('div.acts', j.guess ? el('button.btn', { onclick: () => pick(again) }, 'Say who you play') : j.what === 'wear' ? el('button.btn', { onclick: () => { undoable(`${called(j.who)} wears it now.`, () => wear(B.list, a, j.who)); after('worn'); } }, `${called(j.who)} wears it now`) : j.what === 'feed' ? el('button.btn', { onclick: () => { undoable('Gone from your list.', () => { B.list = B.list.filter((o) => o !== a); }); after('gone', a); } }, 'I fed it') : null,
        el('button.link', { onclick: fix }, 'Correct it')));
  }
  /** Does something to the list that can be taken back. */
  function undoable(text, run) { const before = structuredClone(B.list), ids = trip?.list.map((a) => a.id); run(); store(); toast(text, { text: 'Undo', run: () => { B.set(before); if (trip) trip.list = ids.map((id) => B.list.find((a) => a.id === id)).filter(Boolean); changed(); draw(); } }); changed(); draw(); }
  const store = () => { if (!B.save()) toast('This device has no room left, so new artifacts are gone after a reload.'); };

  /* ---- correcting and typing in ---- */
  const cards = new Map(); // the picture a doubtful piece was read from, only until the page is closed
  function edit(a, done = () => draw(), fresh = false) {
    const x = structuredClone(a ?? { set: Object.keys(setList)[0], slot: 'flower', stars: 5, level: 0, main: 'hp', subs: [], lock: false, on: '' }), lines = [...x.subs, ...(x.pending ? [x.pending] : [])].map((s) => ({ ...s })); while (lines.length < 4) lines.push({ key: '', value: '' }); let gray = !!x.pending;
    const shot = a && cards.get(a.id), url = shot && URL.createObjectURL(shot), says = el('p.wrong', { role: 'alert' }), doubt = new Set(x.check ?? []);
    const pickOne = (label, value, options, put, mark) => el(`label.entry${mark ? '.doubt' : ''}`, el('span', label), el('select', { onchange: (e) => put(e.target.value) }, options.map(([v, t]) => el('option', { value: v, selected: String(v) === String(value) }, t))));
    const body = el('div.form'), draft = () => body.replaceChildren(...[
      url && el('img.shot', { src: url, alt: 'The artifact as it was read' }),
      pickOne('Set', x.set, Object.entries(setList).sort((p, q) => p[1].name.localeCompare(q[1].name)).map(([k, s]) => [k, s.name]), (v) => { x.set = v; }, doubt.has('set')),
      el('div.choice.slots', { role: 'group', 'aria-label': 'Kind' }, SLOTS.map((s) => el('button.btn', { type: 'button', 'aria-pressed': String(x.slot === s), 'aria-label': SLOT_WORD[s], title: cap(SLOT_WORD[s]), onclick: () => { x.slot = s; if (!MAIN_ODDS[s][x.main]) x.main = Object.keys(MAIN_ODDS[s])[0]; draft(); } }, sign(s)))),
      el('div.pair', pickOne('Stars', x.stars, [5, 4, 3].map((n) => [n, `${n} stars`]), (v) => { x.stars = +v; x.level = Math.min(x.level, TOP_LEVEL[v]); draft(); }, doubt.has('stars')),
        pickOne('Level', x.level, Array.from({ length: TOP_LEVEL[x.stars] + 1 }, (_, n) => [n, String(n)]), (v) => { x.level = +v; draft(); }, doubt.has('level'))),
      pickOne('Main stat', x.main, Object.keys(MAIN_ODDS[x.slot]).map((k) => [k, `${inText(k).replace('%', '').replace(/^Flat /, '')} ${val(k, mainValue(k, x.stars, x.level))}`]), (v) => { x.main = v; }, doubt.has('main')),
      el('fieldset', el('legend', 'Small stats'), lines.map((s, i) => el(`div.line2${doubt.has(`sub${i}`) ? '.doubt' : ''}`, el('select', { 'aria-label': `Small stat ${i + 1}`, onchange: (e) => { s.key = e.target.value; draft(); } }, [['', 'None'], ...Object.keys(ROLL).filter((k) => k !== x.main).map((k) => [k, inText(k)])].map(([v, t]) => el('option', { value: v, selected: v === s.key }, t))),
        el('input', { inputMode: 'decimal', autocomplete: 'off', value: s.value === '' ? '' : String(s.value), placeholder: '0', 'aria-label': `Value ${i + 1}`, oninput: (e) => { s.value = e.target.value.replace(',', '.'); } })))),
      x.level < 4 && lines[3].key && toggle('The last line is gray in the game', gray, (v) => { gray = v; }, 'It starts to work at level 4'),
      pickOne('Worn by', x.on, [['', 'Nobody'], ...team.map((c) => [c.key, called(c.key)]), ...(x.on && !team.some((c) => c.key === x.on) ? [[x.on, called(x.on)]] : [])], (v) => { x.on = v; }),
      says,
      el('button.btn.go.wide', { onclick: save }, fresh ? 'Add it' : 'Save'), a && !fresh && el('button.link.gone', { onclick: () => { s.close(); undoable('Gone from your list.', () => { B.list = B.list.filter((o) => o.id !== a.id); if (trip) trip.list = trip.list.filter((o) => o.id !== a.id); }); } }, 'Take it off the list'),
    ].filter(Boolean));
    function save() {
      const used = lines.filter((l) => l.key), size = ROLL_SIZE[x.stars]; for (const l of used) l.value = Number(l.value);
      const wrong = used.find((l) => !(l.value >= ROLL[l.key] * size * .6)) ?? used.find((l) => l.value > ROLL[l.key] * size * 6.1);
      if (wrong) { says.textContent = wrong.value > 0 ? `${STAT[wrong.key]} ${wrong.value} is too ${wrong.value > ROLL[wrong.key] * size * 6.1 ? 'high' : 'low'}. Is the dot in the right place?` : `The number for ${STAT[wrong.key]} is missing.`; return; }
      const few = Math.max(0, x.stars - 2); if (used.length < few) { says.textContent = `A ${x.stars}-star artifact has at least ${many(few, 'small stat')}.`; return; }
      if (new Set(used.map((l) => l.key)).size < used.length) { says.textContent = 'The same small stat is there twice.'; return; }
      delete x.pending; delete x.check; if (gray && x.level < 4 && used.length === 4) x.pending = used.pop(); x.subs = used;
      if (a && !fresh) { const at = B.list.findIndex((o) => o.id === a.id); if (at >= 0) B.list[at] = x; else B.list.unshift(x); if (trip) trip.list = trip.list.map((o) => (o.id === a.id ? x : o)); if (x.on) wear(B.list, x, x.on); } else { const { piece } = put(B.list, x); if (x.on) wear(B.list, piece, x.on); trip = { from: 'typed', list: [...(trip?.from === 'typed' ? trip.list : []), piece], at: trip?.from === 'typed' ? trip.list.length : 0, total: 0, done: 0, missed: [] }; tab = 'check'; }
      cards.delete(x.id); store(); changed(); s.close(); done(x);
    }
    draft(); const s = sheet(fresh ? 'Type one in' : 'Correct it', body); s.root.classList.add('artifacts'); s.root.addEventListener('gone', () => url && URL.revokeObjectURL(url));
  }

  /* ---- who does he play ---- */
  function pick(done = () => draw()) {
    const chosen = new Set(kept('play', [])), have = new Set(team.map((c) => c.key)), go = el('button.btn.go.wide', { onclick: () => { keep('play', [...chosen]); crew(); s.close(); done(); } }), say = () => { go.textContent = chosen.size ? `Done, ${many(chosen.size, 'character')}` : 'Done'; }; say();
    const tiles = Object.keys(people).sort((a, b) => chosen.has(b) - chosen.has(a) || have.has(b) - have.has(a) || called(a).localeCompare(called(b))).map((key) => { const b = el('button.who', { 'aria-pressed': String(chosen.has(key)), onclick: () => { if (!chosen.delete(key)) chosen.add(key); b.setAttribute('aria-pressed', String(chosen.has(key))); say(); } }, face(key), el('span', called(key))); b.word = called(key).toLowerCase(); return b; });
    const q = el('input', { type: 'search', placeholder: 'Find a name', 'aria-label': 'Find a name', autocomplete: 'off', oninput: () => { const t = q.value.trim().toLowerCase(); for (const b of tiles) b.hidden = !b.word.includes(t); } }), s = sheet('Who do you play?', el('div.search', icon('search'), q), el('div.crowd', tiles), el('div.foot', go)); s.root.classList.add('artifacts');
  }

  /* ---- getting artifacts in ---- */
  let trip = null, tab = 'best', who = kept('artifacts.who'), ear = null, trouble = '';
  const beep = (f = 880) => { if (!set.sound) return; try { ear ??= new AudioContext(); const t = ear.currentTime, o = ear.createOscillator(), g = ear.createGain(); o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.14, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + .17); o.connect(g).connect(ear.destination); o.start(t); o.stop(t + .18); } catch { /* no sound then */ } };
  function take(got) {
    const a = { ...got.artifact }; if (got.check.length) a.check = got.check; if (a.on && !people[a.on]) a.on = '';
    const { piece, how } = put(B.list, a); if (a.on) wear(B.list, piece, a.on); if (got.card) cards.set(piece.id, got.card); if (!trip.list.includes(piece)) trip.list.push(piece); else trip.twice = (trip.twice ?? 0) + 1; trip.how = how; store(); changed(); return piece;
  }
  const R = reader({ sets: setList, characters: people }, (e) => {
    if (e.do === 'loading' && trip) { trip.loading = e.part ?? 0; if (!trip.list.length) drawCheck(); } else if (e.do === 'ready' && trip) { trip.loading = null; if (!trip.list.length) drawCheck(); }
    else if (e.do === 'card' && trip) { trip.card = e.on; status(); } else if (e.do === 'read' && trip) { const p = take(e.got); trip.at = trip.list.indexOf(p); beep(trip.how === 'new' ? 880 : 620); if (p.check) setTimeout(beep, 170, 520); draw(); }
    else if (e.do === 'ended' && trip?.on) { trip.on = false; R.rest(); draw(); } else if (e.do === 'broken') { trouble = 'The part that reads pictures did not load. Check the internet and try again.'; if (trip) trip.on = false; if (!trip?.list.length) trip = null; draw(); }
  });
  async function live() {
    trouble = ''; try { ear ??= new AudioContext(); ear.resume(); } catch { /* no sound then */ } const r = await R.live(); if (!r.ok) { trouble = r.why === 'denied' ? '' : 'The window could not be shared. Try again, or choose screenshots.'; draw(); return; }
    trip = trip?.from === 'live' ? { ...trip, on: true, paused: false } : { from: 'live', on: true, list: [], at: 0, total: 0, done: 0, missed: [] }; tab = 'check'; draw();
  }
  function rest() { R.rest(); if (trip) { trip.on = false; trip.paused = true; } draw(); }
  async function photos(files) {
    files = [...files]; if (!files.length) return; if (trip?.on) R.rest(); trouble = ''; const t = trip = { from: 'photos', list: [], at: 0, total: files.length, done: 0, missed: [] }; tab = 'check'; draw();
    for (const f of files) {
      const { got, why } = await R.picture(f); if (trip !== t) return; t.done++; if (got) take(got); else if (why && why !== 'open') { if (trouble) return; } else t.missed.push(f);
      if (t.list.length < 2 || t.done === t.total) draw(); else drawCheck(true);
    }
  }
  const chooser = (cls, text) => { const i = el('input', { type: 'file', multiple: true, accept: 'image/*', onchange: () => { photos(i.files); i.value = ''; } }); return el(`label.btn${cls}`, i, text); };
  async function good(file) {
    try { const news = fromGOOD(JSON.parse(await file.text())), old = kept('roster', {}), next = merge({ ...old, artifacts: B.list }, news); if (!keep('roster', next)) keep('roster', { ...next, artifacts: next.artifacts.filter((a) => a.on) }); B.set(next.artifacts); crew(); tab = 'all'; draw(); toast(`${many(news.artifacts.length, 'artifact is', 'artifacts are')} in.`); } catch (e) { toast(/GOOD/.test(e?.message) ? e.message : 'This file could not be read. It has to be a GOOD file (.json).', null, 6000); }
  }
  function ways() {
    const uid = document.querySelector('#tabs [data-id="characters"]'), file = el('input', { type: 'file', accept: '.json,application/json', onchange: () => { s.close(); if (file.files[0]) good(file.files[0]); } }), shots = chooser('.row', [el('b', 'Screenshots'), el('small', 'Choose as many as you like, all at once')]); shots.addEventListener('change', () => s.close());
    const s = sheet('Add artifacts', el('ul.rows', canShare && el('li', el('button.row', { onclick: () => { s.close(); live(); } }, el('b', 'The game window'), el('small', 'Click through your artifacts, each one is read by itself'))), el('li', shots),
      uid && el('li', el('button.row', { onclick: () => { s.close(); app.go('characters'); } }, el('b', 'Your UID'), el('small', 'Brings what the characters in your in-game showcase wear'))), el('li', el('label.row', file, el('b', 'A GOOD file'), el('small', 'The list that scanner apps and Genshin Optimizer write'))), el('li', el('button.row', { onclick: () => { s.close(); edit(null, () => draw(), true); } }, el('b', 'Type one in'), el('small', 'For a single artifact'))))); s.root.classList.add('artifacts');
  }

  /* ---- the three parts of the screen ---- */
  const check = el('section.pane.check', { 'aria-label': 'Check an artifact' }), stage = el('div.stage', { 'aria-live': 'polite' }), best = el('section.pane.best', { 'aria-label': 'Best set' }), all = el('section.pane.all', { 'aria-label': 'All artifacts' }), bar = el('div.choice.parts'), head = el('header.head', el('h1', 'Artifacts'), el('button.round', { onclick: ways, 'aria-label': 'Add artifacts', title: 'Add artifacts' }, icon('plus')));
  root.replaceChildren(el('div.page', head, bar, el('div.panes', check, best, all))); let afloat = null;

  function intro(first) {
    const main = canShare ? el('button.btn.go.big', { onclick: live }, 'Share the game window') : chooser('.go.big', 'Choose screenshots');
    return el('div.intro', el('h2', 'Is this artifact any good?'), el('p', canShare ? 'Share the game window, then click through your artifacts in the game. Each one is read by itself, and you see who should wear it.' : 'Choose screenshots of your artifacts, as many as you like. You see for each one who should wear it.'),
      trouble && el('p.wrong', { role: 'alert' }, trouble), main, !canShare && el('p.small.soft', 'On an Xbox: open an artifact and press the Share button on the controller. Then save the pictures from the Xbox app to this phone.'), el('button.link', { onclick: ways }, first ? 'Other ways to add artifacts' : 'Other ways'));
  }
  const line = el('p.status', { role: 'status' });
  function status() { if (!trip) return; const n = trip.list.length; line.textContent = trip.loading != null && !n ? `Loading the reader, ${Math.round(100 * trip.loading)}%. Only the first time.` : trip.paused ? 'Stopped. The list keeps what is read.' : !trip.on ? 'The game window is not shared any more.' : trip.card === false || !n ? 'Click an artifact in the game.' : trip.how === 'known' ? 'You had this one already. Click the next one.' : 'Got it. Click the next one.'; }
  function drawCheck(quiet) {
    if (!trip) { stage.replaceChildren(intro(!B.list.length)); if (!afloat) check.replaceChildren(stage); return; }
    const n = trip.list.length, a = trip.list[trip.at], busy = trip.from === 'photos' && trip.done < trip.total, end = trip.from === 'photos' && !busy && trip.at >= n;
    if (quiet) { const p = stage.querySelector('progress'); if (p) { p.value = trip.done; stage.querySelector('.reading b').textContent = `Reading ${Math.min(trip.done + 1, trip.total)} of ${trip.total}`; const nx = stage.querySelector('.next .btn.go'); if (nx) nx.disabled = trip.at >= n - 1; return; } }
    const focus = document.activeElement?.dataset?.step, next = () => { trip.at++; drawCheck(); check.scrollTo?.(0, 0); root.querySelector('.page').scrollTo(0, 0); };
    const top = trip.from === 'live' ? el('div.livebar', el('div.grow', el('b', many(n, 'artifact'), ' read'), line), el('button.round.dim', { 'aria-label': set.sound ? 'Sound off' : 'Sound on', 'aria-pressed': 'false', onclick: () => { change({ sound: !set.sound }); drawCheck(); beep(); } }, icon(set.sound ? 'sound' : 'mute')), canFloat && !afloat && trip.on && el('button.round.dim', { 'aria-label': 'Keep the answer on top of the game', title: 'Keep the answer on top of the game', onclick: lift }, icon('float')), trip.on ? el('button.btn', { onclick: rest }, 'Stop') : el('button.btn', { onclick: live }, 'Go on'))
      : busy ? el('div.reading', el('b', trip.loading != null && !trip.done ? `Loading the reader, ${Math.round(100 * trip.loading)}%` : `Reading ${Math.min(trip.done + 1, trip.total)} of ${trip.total}`), el('progress', { max: trip.total, value: trip.done, 'aria-label': 'Pictures read' })) : null; status();
    stage.replaceChildren(...[top,
      a && answer(a, { again: () => draw(), after: (what, gone) => { if (what === 'gone') { trip.list = trip.list.filter((o) => o !== gone); trip.at = Math.min(trip.at, trip.list.length); draw(); } } }),
      !a && trip.from === 'live' && el('p.soft.wait', n || !trip.on ? '' : 'Open your bag in the game and go to the artifacts. The first one you click shows up here.'),
      a && trip.from !== 'live' && el('div.next', trip.at > 0 && el('button.btn', { 'data-step': 'back', onclick: () => { trip.at--; drawCheck(); } }, 'Back'), (trip.at < n - 1 || busy || trip.total > 0) && el('button.btn.go.big', { 'data-step': 'next', disabled: busy && trip.at >= n - 1, onclick: next }, trip.at < n - 1 || busy ? 'Next' : 'Done')),
      (end || (trip.from === 'live' && n > 1)) && tally(end), end && trip.missed.length > 0 && el('button.link', { onclick: missed }, `${many(trip.missed.length, 'picture')} without an artifact`),
      (end || trip.from === 'typed') && el('div.acts', end ? chooser('', 'Choose more') : el('button.btn', { onclick: () => edit(null, () => draw(), true) }, 'Type in another'), el('button.link', { onclick: () => { trip = null; draw(); } }, 'Finish')),
    ].filter(Boolean));
    if (!afloat) check.replaceChildren(stage); if (focus) stage.querySelector(`[data-step="${focus}"]`)?.focus({ preventScroll: true });
  }
  /** What came out of this round, each line leads to those pieces. */
  function tally(end) {
    const n = {}; for (const a of trip.list) (n[judge(a).what] ??= []).push(a); const doubtful = trip.list.filter((a) => a.check).length, go = (f) => { filter = { ...none, new: new Set(trip.list.map((a) => a.id)), ...f }; tab = 'all'; draw(); };
    return el('div.tally', el('h2', end ? `${many(trip.list.length, 'artifact')} read` : 'This time'), end && trip.twice > 0 && el('p.soft', `${many(trip.twice, 'picture')} showed one of them again.`), el('ul.rows', Object.keys(TODO).filter((k) => n[k]).map((k) => el('li', el('button.row.flat', { onclick: () => go({ what: k }) }, el('b', { wear: 'Better than what someone wears', level: 'Worth levelling up', keep: 'Keep for later', feed: 'Fine to feed' }[k]), el('span.num', count(n[k].length))))), doubtful > 0 && el('li', el('button.row.flat', { onclick: () => go({ what: 'check' }) }, el('b', 'With a value to check'), el('span.num', count(doubtful))))));
  }
  function missed() { const s = sheet('No artifact found', el('p', 'These pictures need the whole artifact card with all numbers on them.'), el('div.missed', trip.missed.map((f) => { const u = URL.createObjectURL(f); return el('img', { src: u, alt: f.name, onload: () => URL.revokeObjectURL(u) }); }))); s.root.classList.add('artifacts'); }
  /** PC: the answer in a small window that stays on top of the game. */
  async function lift() { stage.classList.add('artifacts', 'afloat'); check.replaceChildren(el('p.soft.wait', 'The answer floats on top of your game.')); try { afloat = await float(stage, () => { afloat = null; stage.classList.remove('artifacts', 'afloat'); draw(); }); } catch { stage.classList.remove('artifacts', 'afloat'); } draw(); }

  /* ---- the best set for one character ---- */
  let taken = false, job = 0; const found = new Map();
  const tooNew = () => lost.length > 0 && el('p.soft', `There is no checked build for ${either(lost.map(called)).replace(' or ', ' and ')} yet, so ${lost.length > 1 ? 'they are' : 'this character is'} left out here.`);
  function drawBest() {
    if (!team.length) { best.replaceChildren(el('div.intro', tooNew(), el('h2', 'Who do you play?'), el('p', 'Choose your characters. Then you see the best five artifacts you own for each of them.'), el('button.btn.go.big', { onclick: () => pick() }, 'Choose characters'))); return; }
    if (!team.some((c) => c.key === who)) who = team[0].key; const c = team.find((x) => x.key === who), name = called(who), first = team.slice(0, 7), row = first.some((x) => x.key === who) ? first : [c, ...first.slice(0, 6)];
    const choose = (key) => { who = key; keep('artifacts.who', key); drawBest(); best.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true }); }, person = (x, after) => el('button.who', { 'aria-pressed': String(x.key === who), onclick: () => { after?.(); choose(x.key); } }, face(x.key), el('span', called(x.key)));
    const crowd = el('div.people', { role: 'group', 'aria-label': 'Character' }, row.map((x) => person(x)), el('button.who', { onclick: () => { const s = sheet('Best set for', el('div.crowd', team.map((x) => person(x, () => s.close()))), el('button.link', { onclick: () => { s.close(); pick(); } }, 'Someone else')); s.root.classList.add('artifacts'); } }, el('span.face.more', icon('search')), el('span', 'More')));
    const id = `${epoch}|${who}|${taken}`, out = el('div.out'), me = ++job; best.replaceChildren(crowd, out); if (found.has(id)) { fill(found.get(id)); return; }
    out.append(el('p.soft.wait', `Trying out ${many(B.list.length, 'artifact')} for ${name}.`)); setTimeout(() => { if (me !== job) return; const r = bestSet(B.list, who, { character: c, allowTaken: taken }), tips = r ? nextUp([c], B.list, { count: 12 }) : []; found.set(id, { r, tips }); fill({ r, tips }); }, 30);
    function fill({ r, tips }) {
      if (!r || SLOTS.every((s) => !r.pieces[s])) { out.replaceChildren(el('p', `There are no free artifacts in your list yet, so there is nothing to choose from for ${name}.`), el('button.btn', { onclick: ways }, 'Add artifacts')); return; }
      const g = Math.round(r.gain ?? 0), farm = tips.find((t) => t.kind === 'farm'), level = tips.filter((t) => t.kind === 'level'), empty = SLOTS.filter((s) => !r.pieces[s]);
      const text = r.gain == null ? `The best set you own for ${name}` : r.changes.length && g >= 1 ? `${g}% stronger than now` : `${name} wears the best you own`, more = r.gain != null && r.changes.length && g >= 1 ? `${name} gets better with ${many(r.changes.length, 'new piece')}.` : '';
      out.replaceChildren(...[el('h2.big', text), more && el('p', more),
        el('ul.rows.five', SLOTS.map((s) => { const a = r.pieces[s]; if (!a) return el('li', el('div.row.flat', el('span.thing', { 'data-stars': 0 }, sign(s)), el('span.grow', el('b', `No ${SLOT_WORD[s]} yet`)))); const isNew = r.changes.includes(s);
          return el('li', el('button.row.flat', { onclick: () => detail(a) }, thing(a), el('span.grow', el('b', title(a)), el('small', mainText(a))), isNew && el('span.tag', a.on && a.on !== who ? `from ${called(a.on)}` : 'New'))); })),
        el('ul.why', r.why.map((w) => el('li', w))),
        r.changes.length > 0 && (g >= 1 || r.gain == null) && el('button.btn.go.wide', { onclick: () => undoable(`${name} wears them now.`, () => { for (const s of SLOTS) if (r.pieces[s]) wear(B.list, B.list.find((a) => a.id === r.pieces[s].id), who); }) }, `${name} wears these now`),
        (farm || level.length > 0) && el('section.weak', farm && [el('h3', `Weak spot: the ${SLOT_WORD[farm.slot]}`), el('p', `Look for ${['flower', 'plume'].includes(farm.slot) ? 'one with better small stats' : either(farm.wanted.slice(0, 2).map(inText))}${farm.domain ? ` in ${farm.domain}` : ''}. A good one adds about ${Math.round(farm.gain)}%.`)], level.length > 0 && [el('h3', 'Level up first'), el('p', cap(level.slice(0, 3).map((t) => { const a = r.pieces[t.slot]; return `the ${SLOT_WORD[t.slot]} from ${a.level} to ${TOP_LEVEL[a.stars]}`; }).join(', ')) + '.')]),
        !farm && !empty.length && el('p.soft', 'No weak spot: all five pieces are good.'),
        el('div.board.quiet', toggle('Take pieces from others too', taken, (v) => { taken = v; drawBest(); }, 'Now it only uses artifacts that nobody wears')), tooNew()].filter(Boolean));
    }
  }

  /* ---- the whole list ---- */
  const none = { slot: '', set: '', who: '', what: '', new: null }; let filter = { ...none }, turn = 0;
  function detail(a) { const box = el('div'), s = sheet('Artifact', box); s.root.classList.add('artifacts'); const put = () => { const now = B.list.find((o) => o.id === a.id); if (!now) { s.close(); return; } box.replaceChildren(answer(now, { again: () => { put(); draw(); }, after: () => s.close() })); }; put(); }
  /** Judges everything in small bites, so that the screen stays alive with 1,500 pieces. */
  async function judgeAll(me) { let t = performance.now(); for (const a of B.list) { judge(a); if (performance.now() - t > 14) { await new Promise((ok) => setTimeout(ok)); if (me !== turn) return false; t = performance.now(); } } return true; }
  const listBox = el('div.listbox');
  async function drawAll() {
    const me = ++turn, pickOne = (label, value, options, put) => el('select', { 'aria-label': label, onchange: (e) => { put(e.target.value); fillAll(++turn); } }, options.map(([v, t]) => el('option', { value: v, selected: v === value }, t)));
    const used = [...new Set(B.list.map((a) => a.set))].sort((p, q) => (setList[p]?.name ?? p).localeCompare(setList[q]?.name ?? q));
    all.replaceChildren(el('div.filters', el('div.choice.slots', { role: 'group', 'aria-label': 'Kind' }, SLOTS.map((s) => { const b = el('button.btn', { 'aria-pressed': String(filter.slot === s), 'aria-label': `Only ${SLOT_WORD[s]}`, title: cap(SLOT_WORD[s]), onclick: () => { filter.slot = filter.slot === s ? '' : s; for (const x of b.parentNode.children) x.setAttribute('aria-pressed', String(x === b && !!filter.slot)); fillAll(++turn); } }, sign(s)); return b; })),
      el('div.three', pickOne('What to do', filter.what, [['', 'What to do'], ...Object.entries({ wear: 'Wear now', level: 'Level up', keep: 'Keep', feed: 'Feed', check: 'Values to check' })], (v) => { filter.what = v; }), pickOne('For whom', filter.who, [['', 'For everyone'], ...team.map((c) => [c.key, `For ${called(c.key)}`])], (v) => { filter.who = v; }), pickOne('Set', filter.set, [['', 'All sets'], ...used.map((k) => [k, setList[k]?.name ?? k])], (v) => { filter.set = v; }))), listBox); fillAll(me);
  }
  async function fillAll(me) {
    if (!listBox.children.length || B.list.length > 300) listBox.replaceChildren(el('p.soft.wait', `Looking at ${many(B.list.length, 'artifact')}.`)); if (!(await judgeAll(me))) return;
    const f = filter, fan = (a) => judge(a).fans.find((x) => x.key === f.who), worth = (a) => (f.who ? fan(a)?.expected ?? 0 : judge(a).what === 'feed' ? -1 : judge(a).r.later.expected);
    const list = B.list.filter((a) => (!f.slot || a.slot === f.slot) && (!f.set || a.set === f.set) && (!f.new || f.new.has(a.id)) && (!f.what || (f.what === 'check' ? a.check : judge(a).what === f.what)) && (!f.who || a.on === f.who || (fan(a)?.set && fan(a).expected >= 45) || fan(a)?.expected >= 65)).map((a) => [worth(a), a]).sort((p, q) => q[0] - p[0]).map((x) => x[1]);
    const on = Object.values(f).some(Boolean), clear = el('button.link', { onclick: () => { filter = { ...none }; drawAll(); } }, 'Show all'), feed = f.what === 'feed' ? list.filter((a) => !a.lock && !a.on) : [];
    const ul = el('ul.rows'), more = (from) => { ul.append(...list.slice(from, from + 60).map(row)); if (list.length > from + 60) { const end = el('li.end'); ul.append(end); new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); end.remove(); more(from + 60); } }, { rootMargin: '900px' }).observe(end); } };
    listBox.replaceChildren(...[el('div.found', el('p', el('b', many(list.length, 'artifact')), f.new ? ' from this time' : ''), on && clear), feed.length > 0 && el('div.board.feed', el('p', 'Feeding means using them up to level a better artifact.'), el('button.btn', { onclick: () => undoable(`${many(feed.length, 'artifact is', 'artifacts are')} gone from your list.`, () => { const gone = new Set(feed); B.list = B.list.filter((a) => !gone.has(a)); if (trip) trip.list = trip.list.filter((a) => !gone.has(a)); }) }, `I fed ${feed.length === 1 ? 'it' : `all ${count(feed.length)}`}`)), list.length ? ul : el('p.soft.wait', 'Nothing fits this choice.')].filter(Boolean)); more(0);
  }
  const row = (a) => { const j = judge(a); return el('li', el('button.row.flat', { onclick: () => detail(a) }, thing(a), el('span.grow', el('b', title(a)), el('small', mainText(a))), a.check ? el('span.tag.look', 'Check') : null, a.on ? face(a.on) : el(`span.tag.${j.what}`, TODO[j.what]))); };

  /* ---- everything ---- */
  function draw() {
    const first = !B.list.length && !trip; root.toggleAttribute('data-first', first); root.dataset.tab = first ? 'check' : tab; drawCheck(); if (first) return;
    const tabs = [['check', 'Check'], ['best', 'Best set'], ['all', `All ${count(B.list.length)}`]]; bar.replaceChildren(...tabs.map(([id, t]) => el('button.btn', { 'data-id': id, 'aria-pressed': String((tab === 'check' && wide.matches ? 'best' : tab) === id), onclick: () => { tab = id; if (id === 'all') filter = { ...none }; draw(); bar.querySelector(`[data-id="${id}"]`)?.focus({ preventScroll: true }); } }, t)));
    if (tab === 'all') drawAll(); else if (tab === 'best' || wide.matches) drawBest();
  }
  const wide = matchMedia('(min-width: 900px)'); wide.addEventListener('change', draw); crew(); draw(); let slept = false;
  return {
    /** args.who opens the best set for that character. */
    show(args) { const news = B.sync(); crew(); if (args?.who && people[args.who]) { who = args.who; tab = 'best'; } if (slept) { slept = false; R.live().then((r) => { if (trip) trip.on = !!r.ok; draw(); }); } if (args || news || root.childElementCount) draw(); },
    hide() { if (trip?.on && !afloat) { slept = true; R.rest(); trip.on = false; } },
  };
}
