// His characters on the screen: who he has, what to do next for one of them, and what that takes. The sums are in plan.js, reading and writing in import.js.
import { el, icon, sheet, toast, count, onBack } from '../ui.js';
import { kept, keep, set, change } from '../store.js';
import { SERVERS, clock } from '../today/day.js';
import { NAMES, SLOTS, mainValue } from '../artifacts/stats.js';
import { fromGOOD, fromShowcase, merge, toGOOD } from './import.js';
import { RESIN_A_DAY, advise, aim, days, goal, needs, onMap, resin } from './plan.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const TALENTS = [['auto', 'Normal Attack'], ['skill', 'Elemental Skill'], ['burst', 'Elemental Burst']];
const PIECES = { flower: 'Flower', plume: 'Feather', sands: 'Sands', goblet: 'Goblet', circlet: 'Circlet' };
const cap = (t) => t[0].toUpperCase() + t.slice(1), many = (n, one, more = `${one}s`) => `${count(n)} ${n === 1 ? one : more}`;
const pin = () => { const t = document.createElement('template'); t.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3.500h6M10 3.500v6.200L6.500 14h11L14 9.700V3.500M12 14v6.500"/></svg>'; return t.content.firstChild; };

/* Pictures come from Enka and the game's own servers. They may be slow or never come: the first letters stand there until then. */
const HOSTS = { face: ['https://enka.network/ui/', 'https://upload-os-bbs.mihoyo.com/game_record/genshin/character_icon/'], gear: ['https://enka.network/ui/', 'https://upload-os-bbs.mihoyo.com/game_record/genshin/equip/'], item: ['https://enka.network/ui/'] };
const misses = {}, letters = (name) => { const w = name.replace(/[^\p{L}\p{N} ]/gu, '').split(' ').filter((x) => /^\p{Lu}/u.test(x)); return w.length > 1 ? w[0][0] + w.at(-1)[0] : name.slice(0, 2); };
function pic(kind, name, file, stars = 0) {
  const box = el(`span.pic.${kind}`, { 'aria-hidden': 'true', 'data-stars': stars }, el('i', letters(name))), left = file ? HOSTS[kind].filter((h) => (misses[h] ?? 0) < 8) : []; // a server that never answers isn't asked forever
  const img = el('img', { alt: '', decoding: 'async', loading: 'lazy', referrerPolicy: 'no-referrer', onload: () => { misses[left[0]] = -1e9; box.classList.add('ok'); }, onerror: () => { misses[left[0]] = (misses[left[0]] ?? 0) + 1; left.shift(); next(); } });
  const next = () => { if (left.length) img.src = `${left[0]}${file}.png`; else img.remove(); };
  if (left.length) { box.append(img); next(); } return box;
}

/** One step the way the game counts: after 80/80 comes 80/90, then 81/90. */
function climb(o, d, caps) {
  const top = caps[o.ascension];
  if (d > 0) { if (o.level < top) o.level++; else if (o.ascension < caps.length - 1) o.ascension++; else return false; } else if (o.ascension && o.level === caps[o.ascension - 1]) o.ascension--; else if (o.level > 1) o.level--; else return false;
  return true;
}
/** A line with − and +. Holding a button down runs. move(1 or -1) says false at the end. */
function stepper(label, text, move, more) {
  const out = el('output.num', { 'aria-live': 'polite' }, text());
  const button = (d, sign) => {
    let t = 0, ran = false; const go = () => { const ok = move(d) !== false; out.textContent = text(); return ok; }, stop = () => clearTimeout(t);
    const run = (ms, n = 0) => { t = setTimeout(() => { ran = true; if (go()) run(n > 12 ? 26 : 80, n + 1); }, ms); };
    return el('button.round.dim', { 'aria-label': `${label} ${d > 0 ? 'up' : 'down'}`, onpointerdown: (e) => { if (e.button) return; ran = false; stop(); run(450); }, onpointerup: stop, onpointerleave: stop, onpointercancel: stop, oncontextmenu: (e) => e.preventDefault(), onclick: () => { if (!ran) go(); ran = false; } }, sign);
  };
  return el('div.step', { role: 'group', 'aria-label': label }, el('span.grow', label, more && el('small', more)), button(-1, '−'), out, button(1, '+'));
}

export async function open(root, app) {
  root.classList.add('characters'); root.replaceChildren(el('p.soft.wait', 'Loading'));
  const data = Object.fromEntries(await Promise.all(['characters', 'weapons', 'sets', 'materials', 'costs', 'builds'].map(async (f) => { const r = await fetch(new URL(`../../data/${f}.json`, import.meta.url)); if (!r.ok) throw new Error(f); return [f, await r.json()]; })));
  const people = data.characters.list, weapons = data.weapons.list, sets = data.sets.list, caps = data.costs.caps;
  let me, play, goals, now = null, whole = false;
  const load = () => { me = { player: {}, characters: [], artifacts: [], weapons: [], ...kept('roster', {}) }; me.characters = me.characters.filter((c) => people[c.key]); play = kept('play', []); goals = kept('goals', {}); };
  const save = () => { if (!keep('roster', me) | !keep('play', play) | !keep('goals', goals)) toast('This device has no room left, so the last change is gone after a reload.'); };
  /** Changes something with a way back. */
  const doIt = (text, run) => { const before = structuredClone([me, play, goals]); run(); save(); draw(); toast(text, { text: 'Undo', run: () => { [me, play, goals] = before; save(); draw(); } }); };

  const find = (key) => me.characters.find((c) => c.key === key), buildOf = (key) => data.builds.list[key]?.[0] ?? null, wl = () => me.player.wl || 8;
  const today = () => clock(Date.now(), set.server).weekday, goalOf = (c) => goals[c.key] ?? aim(c, buildOf(c.key), data);
  const steps = (c) => advise(c, buildOf(c.key), data, wl()), next = (c) => steps(c).filter((s) => s.id !== 'auto').slice(0, 3);
  const elementOf = (key) => cap(people[key].element);
  const levelOf = (o, top = caps) => (o.level > 90 ? String(o.level) : `${o.level}/${top[o.ascension]}`), order = (a, b) => b.level - a.level || people[b.key].stars - people[a.key].stars || people[a.key].name.localeCompare(people[b.key].name);

  // ---------- the list ----------
  const side = el('div.side'), main = el('div.main'), wide = matchMedia('(min-width: 900px)');
  function line(c) {
    const who = people[c.key], on = play.includes(c.key), first = on && next(c)[0], w = weapons[c.weapon?.key];
    return el('li.who', { 'aria-current': c.key === now ? 'true' : null },
      el('button.opens', { onclick: () => pick(c.key) }, pic('face', who.name, who.icon, who.stars), el('span.grow', el('b', who.name), el('small', `Level ${c.level}, ${elementOf(c.key)}${w ? `, ${w.name}` : ''}`), first && el('small.next', first.title))),
      el('button.round.quiet.pins', { 'aria-pressed': String(on), 'aria-label': on ? `${who.name}: no longer at the top` : `${who.name}: keep at the top`, onclick: () => { play = on ? play.filter((k) => k !== c.key) : [...play, c.key]; save(); drawList(); if (now === c.key) drawOne(); } }, pin()));
  }
  function drawList() {
    const mine = play.map(find).filter(Boolean), others = me.characters.filter((c) => !play.includes(c.key)).sort(order), at = me.player.at && new Date(me.player.at), y = side.scrollTop;
    side.replaceChildren(
      el('header.head', el('div.grow', el('h1', many(me.characters.length, 'character')), at && el('p.soft.small', `Updated ${at.toDateString() === new Date().toDateString() ? 'today' : at.toLocaleDateString('en', { day: 'numeric', month: 'long' })}`)), el('button.btn', { onclick: () => update() }, 'Update'), el('button.round.dim', { onclick: more, 'aria-label': 'Add or share characters' }, icon('plus'))),
      ...(mine.length ? [el('h2', 'You play these'), el('ul.list.mine', mine.map(line))] : [el('p.hint', pin(), 'Tap the pin on the characters you play. They move to the top and show what to do next.')]),
      ...(others.length ? [mine.length && el('h2', 'The others'), el('ul.list', others.map(line))].filter(Boolean) : []));
    side.scrollTop = y;
  }

  // ---------- one character ----------
  let free = null; const over = () => { free ??= wide.matches ? null : onBack(() => back()); }; // on the phone a character covers the list
  const pick = (key) => { now = key; whole = false; over(); draw(); main.scrollTop = 0; if (!wide.matches) main.querySelector('h1')?.focus(); };
  const back = () => { const key = now; free?.(); free = null; now = null; draw(); [...side.querySelectorAll('.opens')].find((b) => b.textContent.includes(people[key].name))?.focus(); };
  const mainPart = el('section.do'), needPart = el('section.need'), haveBar = el('div.way');
  function drawOne() {
    const c = find(now); if (!c) { main.replaceChildren(); return; }
    const who = people[c.key], b = buildOf(c.key), on = play.includes(c.key), pinned = el('button.round.dim.pins', { 'aria-pressed': String(on), 'aria-label': on ? 'No longer at the top' : 'Keep at the top', onclick: () => { play = on ? play.filter((k) => k !== c.key) : [...play, c.key]; save(); drawList(); drawOne(); } }, pin());
    main.replaceChildren(
      el('header.top', el('button.round.dim.back', { onclick: back, 'aria-label': 'Back to all characters' }, icon('back')), pic('face', who.name, who.icon, who.stars), el('div.grow', el('h1', { tabIndex: -1 }, who.name), el('p.soft', `${elementOf(c.key)}${b ? `, ${b.role.toLowerCase()}` : ''}`)), pinned),
      el('div.cols', el('div', mainPart, needPart), el('div', haveBar, about(b), has(c), wears(c), el('button.link.gone', { onclick: () => doIt(`${who.name} is off the list.`, () => { me.characters = me.characters.filter((x) => x !== c); me.artifacts = me.artifacts.map((a) => (a.on === c.key ? { ...a, on: '' } : a)); play = play.filter((k) => k !== c.key); now = null; }) }, `Take ${who.name} off the list`))));
    refresh();
  }
  /** Only what depends on the numbers, so that a finger on + keeps its button. */
  function refresh() { const c = find(now); if (!c) return; drawNext(c); drawNeeds(c); drawWay(c); }
  let soon = 0; const changed = () => { clearTimeout(soon); soon = setTimeout(() => { soon = 0; save(); refresh(); drawList(); }, 160); };

  function drawNext(c) {
    const l = next(c), name = people[c.key].name; mainPart.replaceChildren(el('h2', l.length ? 'Do this next' : `${name} is done`), l.length ? el('ol.post', l.map((s) => {
      const far = Math.ceil(s.resin / RESIN_A_DAY);
      return el('li.arm', s.target && el('span.far.num', far > 1 ? [far, el('small', 'days')] : el('em', 'Today')), el('span.grow', el('b', s.title), el('small', s.why)),
        s.target && el('button.round.dim', { 'aria-label': `Done: ${s.title}`, onclick: () => doIt(`${s.title}: done.`, () => { const g = goal(c, s.target, data); Object.assign(c, { level: g.level, ascension: g.ascension, talents: g.talents, weapon: g.weapon ? { key: g.weapon.key, level: g.weapon.level, ascension: g.weapon.ascension, refine: g.weapon.refine } : c.weapon }); }) }, icon('check')));
    })) : el('p.soft', 'Everything that is worth resin is raised. Better artifacts are what is left.'));
    if (l.some((s) => s.target)) mainPart.append(el('p.soft.small', `The days are how long your resin takes, at ${RESIN_A_DAY} a day. Tap the check when a step is done.`));
  }
  function drawWay(c) {
    const g = goalOf(c), w = c.weapon && { ...c.weapon, level: 1, ascension: 0 }, all = resin(needs({ ...c, level: 1, ascension: 0, talents: { auto: 1, skill: 1, burst: 1 }, weapon: w }, g, data), wl()).resin, rest = resin(needs(c, g, data), wl()).resin, part = all ? Math.floor(100 * (1 - rest / all)) : 100;
    haveBar.replaceChildren(el('div.waytext', el('h2', part >= 100 ? 'Goal reached' : `${part}% of the way`), el('button.link', { onclick: () => aimSheet(c) }, 'Change the goal')), el('div.bar', { style: { '--part': `${part}%` } }), el('p.soft', `Goal: level ${g.level}, talents ${g.talents.auto}, ${g.talents.skill} and ${g.talents.burst}${g.weapon ? `, weapon ${g.weapon.level}` : ''}`));
  }

  /** Items of one family on one line, the runs next to them. */
  function drawNeeds(c) {
    const first = next(c).find((s) => s.target), g = goalOf(c), list = needs(c, whole || !first ? g : first.target, data);
    if (!list.length) { needPart.replaceChildren(); return; }
    const r = resin(list, wl()), day = today(), split = days(list, day), runs = new Map(r.runs.map((x) => [x.kind + x.name, x.runs])), ids = onMap(list), name = people[c.key].name;
    const tab = (text, on) => el('button', { 'aria-pressed': String(whole === on), onclick: () => { whole = on; drawNeeds(c); } }, text);
    const row = (items) => {
      const n = items.at(-1), k = n.kind, times = runs.get(k + (k === 'exp' ? 'EXP books' : k === 'mora' ? 'Mora' : ['book', 'weaponDomain'].includes(k) ? n.family : n.name)), place = n.domain ?? n.from ?? '';
      const where = { mora: `Ley line Blossom of Wealth, ${many(times ?? 0, 'time')}`, exp: `Ley line Blossom of Revelation, ${many(times ?? 0, 'time')}`, gem: 'Drops along with the bosses', boss: `${place}, about ${many(times, 'fight')}`, local: n.region ? `Grows in ${n.region}` : '', common: `From ${place}`, elite: `From ${place}`, weekly: `${place}, about ${many(times, 'week')}`, crown: 'From events', weaponExp: 'Forge it, or use other weapons' }[k] ?? `${place}, about ${many(times, 'run')}`;
      return el('li', pic('item', n.name, n.icon ?? data.materials.list[n.key]?.icon, n.stars), el('span.grow', el('b', k === 'book' ? `${n.family} books` : items.length > 1 ? n.family : n.name), el('small', n.next != null ? `${place}, opens ${DAYS[n.next]}` : where)),
        el('span.tiers.num', items.map((x) => el('span', { 'data-stars': items.length > 1 ? x.stars : 0, 'aria-label': items.length > 1 ? `${x.count} with ${many(x.stars, 'star')}` : null }, count(x.count)))));
    };
    const group = (title, l) => { const f = new Map(); for (const n of l) { const k = n.kind + (n.family ?? n.key); f.set(k, [...(f.get(k) ?? []), n]); } return l.length ? [title && el('h3', title), el('ul.items', [...f.values()].map(row))] : []; };
    const dated = split.today.length + split.later.length > 0;
    needPart.replaceChildren(...[el('h2', 'What it takes'), first && el('div.pair', { role: 'group', 'aria-label': 'What to count' }, tab('Next step', false), tab('Whole goal', true)),
      el('p', !whole && first ? `${first.title}: ` : '', r.resin ? `${!whole && first ? 'about' : 'About'} ${count(r.resin)} resin, ${r.days > 1 ? `that is ${r.days} days` : 'less than a day'}.` : `${!whole && first ? 'no' : 'No'} resin needed.`, r.weeks > 1 && ` The weekly boss takes about ${r.weeks} weeks, one fight a week.`),
      ids.length > 0 && el('button.btn.go.wide', { onclick: async () => { (await app.go('map')).look(ids, `what ${name} needs`); } }, 'Show it on the map'),
      group(`Open today, ${DAYS[day]}`, split.today), group(dated ? 'Any day' : '', split.always), group('Closed today', split.later)].flat().filter(Boolean));
  }

  const about = (b) => b && el('section.about', el('p', b.note), b.sets?.[0] && el('p.soft.small', `Artifacts to look for: ${b.sets[0][1]} pieces of ${sets[b.sets[0][0]]?.name ?? b.sets[0][0]}.`));
  function has(c) {
    const w = weapons[c.weapon?.key], top = w?.stars < 3 ? caps.slice(0, 5) : caps, over = [...caps.slice(0, 6), c.level > 90 ? 100 : 90], box = el('section.has'), move = (o, k, a, b) => (d) => { const v = o[k] + d; if (v < a || v > b) return false; o[k] = v; changed(); };
    box.append(el('h2', 'What you have'), el('p.soft.small', 'Tap to change, hold to go faster.'),
      stepper('Level', () => levelOf(c), (d) => climb(c, d, over) && (changed(), true)), ...TALENTS.map(([k, name]) => stepper(name, () => c.talents[k], move(c.talents, k, 1, 10))),
      stepper('Constellation', () => c.cons, move(c, 'cons', 0, 6), 'One for every extra copy from wishes'),
      el('button.gun', { onclick: () => gunSheet(c) }, w ? pic('gear', w.name, w.icon, w.stars) : null, el('span.grow', el('b', w?.name ?? 'No weapon yet'), el('small', w ? [`${NAMES[w.sub?.key] ?? 'No second stat'}, ${w.stars} stars`] : 'Tap to choose one')), el('span.link', w ? 'Change' : 'Choose')),
      ...(w ? [stepper('Weapon level', () => levelOf(c.weapon, top), (d) => climb(c.weapon, d, top) && (changed(), true)), stepper('Refinement', () => c.weapon.refine, move(c.weapon, 'refine', 1, 5), 'One for every extra copy you put in')] : []));
    return box;
  }
  function wears(c) {
    const on = me.artifacts.filter((a) => a.on === c.key).sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot)), other = document.querySelector('#tabs [data-id="artifacts"]'), n = {}; for (const a of on) n[a.set] = (n[a.set] ?? 0) + 1;
    const full = Object.entries(n).filter(([, x]) => x > 1).sort((a, b) => b[1] - a[1]).map(([k, x]) => `${x} pieces of ${sets[k]?.name ?? k}`), value = (key, v) => `${NAMES[key]?.replace(/^flat | %$/g, '') ?? key}\u00a0${key.endsWith('_') ? `${Math.round(v * 10) / 10}\u00a0%` : count(Math.round(v))}`;
    return el('section.wears', el('h2', 'Artifacts'), on.length ? [el('p.soft', full.length ? `Wears ${full.join(' and ')}.` : 'No set yet.'), el('ul.items', on.map((a) => el('li', pic('gear', sets[a.set]?.name ?? a.set, sets[a.set]?.icon?.[a.slot], a.stars), el('span.grow', el('b', `${PIECES[a.slot]}, ${value(a.main, mainValue(a.main, a.stars, a.level))}`), el('small', a.subs.map((s) => value(s.key, s.value)).join(', '))), el('span.num.soft', { 'aria-label': `Level ${a.level}` }, `+${a.level}`))))] : el('p.soft', 'None yet. They come along when you update from the game.'),
      other && el('button.btn.wide', { onclick: () => app.go('artifacts') }, 'Find better artifacts'));
  }

  // ---------- sheets ----------
  const show = (title, ...kids) => { const s = sheet(title, ...kids); s.root.classList.add('characters'); return s; };
  const search = (what, run) => el('label.search', icon('search'), el('input', { type: 'search', placeholder: what, 'aria-label': what, autocomplete: 'off', oninput: (e) => run(e.target.value.trim().toLowerCase()) }));
  function gunSheet(c) {
    const b = buildOf(c.key), good = [...new Set([...(b?.free ?? []), ...(b?.weapons ?? [])])], all = Object.keys(weapons).filter((k) => weapons[k].type === people[c.key].weapon && weapons[k].mats).sort((x, y) => weapons[y].stars - weapons[x].stars || weapons[x].name.localeCompare(weapons[y].name)), box = el('div');
    const row = (k) => el('li', el('button.gun', { 'aria-pressed': String(c.weapon?.key === k), onclick: () => { c.weapon = { level: 1, ascension: 0, ...c.weapon, key: k, refine: 1 }; if (weapons[k].stars < 3 && c.weapon.level > 70) Object.assign(c.weapon, { level: 70, ascension: 4 }); save(); s.close(); drawOne(); drawList(); } }, pic('gear', weapons[k].name, weapons[k].icon, weapons[k].stars), el('span.grow', el('b', weapons[k].name), el('small', `${weapons[k].stars} stars${b?.free?.includes(k) ? ', free to get' : ''}${weapons[k].sub?.key ? `, ${NAMES[weapons[k].sub.key]}` : ''}`))));
    const list = (q = '') => { const hit = (k) => weapons[k].name.toLowerCase().includes(q), a = good.filter((k) => weapons[k] && hit(k)), o = all.filter((k) => !good.includes(k) && hit(k)); box.replaceChildren(...(a.length ? [el('h3', 'Work well for this role'), el('ul.items', a.map(row))] : []), ...(o.length ? [el('h3', a.length ? 'All others' : 'All'), el('ul.items', o.map(row))] : []), ...(a.length + o.length ? [] : [el('p.soft', 'No weapon with that name.')])); };
    list(); const s = show('Choose the weapon', search('Weapon', list), box);
  }
  function aimSheet(c) {
    const g = structuredClone(goalOf(c)), box = el('div'), store = () => { goals[c.key] = g; save(); drawWay(c); drawNeeds(c); }, move = (k) => (d) => { const v = g.talents[k] + d; if (v < c.talents[k] || v > 10) return false; g.talents[k] = v; store(); };
    const up = (o, from) => (d) => { const t = { ...o }; if (!climb(t, d, caps) || t.level < from.level || t.ascension < from.ascension) return false; Object.assign(o, t); store(); };
    const fill = () => box.replaceChildren(stepper('Level', () => levelOf(g), up(g, c)), ...TALENTS.map(([k, name]) => stepper(name, () => g.talents[k], move(k))), ...(g.weapon ? [stepper('Weapon level', () => levelOf(g.weapon), up(g.weapon, c.weapon))] : []));
    fill(); show(`Goal for ${people[c.key].name}`, el('p.soft', 'Level 10 of a talent takes a Crown of Insight, and those only come from events. 9 is almost as good.'), box, el('button.btn.wide', { onclick: () => { delete goals[c.key]; save(); Object.assign(g, structuredClone(goalOf(c))); fill(); drawWay(c); drawNeeds(c); } }, 'Use the suggested goal'));
  }

  const SHOWCASE = () => el('ol.steps', el('li', el('span', 'In the game, open the Paimon menu, choose Edit Profile, then Edit Showcase.')), el('li', el('span', 'Add your characters, turn on "Show Character Details" and save.')));
  /** Asks for the UID and brings the showcase in. done: what happens after that. */
  function uidForm(done) {
    const field = el('input', { id: `uid${Math.random()}`, inputMode: 'numeric', autocomplete: 'off', maxLength: 14, enterKeyHint: 'go', value: me.player.uid ?? '' }), send = el('button.btn.go', { type: 'submit' }, 'Bring them in'), trouble = el('p.trouble', { role: 'alert' });
    const stop = (text) => { trouble.textContent = text; send.disabled = false; send.textContent = 'Try again'; };
    return el('form.uid', { onsubmit: async (e) => {
      e.preventDefault(); const uid = field.value.replace(/\s/g, ''); trouble.textContent = ''; if (!/^\d{9,10}$/.test(uid)) { trouble.textContent = 'A UID has 9 or 10 digits. It is in the bottom right corner of the game.'; field.focus(); return; }
      send.disabled = true; send.textContent = 'Looking'; let r, j; try { r = await fetch(`/api/genshin?do=uid&uid=${uid}`); j = await r.json(); } catch { return stop(navigator.onLine === false ? 'There is no internet right now. Connect and try again.' : 'The server did not answer. Try again in a minute.'); }
      if (!r.ok || !j.avatarInfoList?.length) return stop(j.error ?? j.hint ?? 'That did not work. Try again in a minute.');
      const at = { 6: 'america', 7: 'europe', 8: 'asia', 9: 'tw' }[uid.at(-9)]; if (SERVERS[at] && at !== set.server) change({ server: at }); // the UID says which server he plays on
      done(); take(fromShowcase(j, data), true);
    } }, el('label', { for: field.id }, 'Your UID'), el('div.ask', field, send), el('p.soft.small', 'The number in the bottom right corner of the game.'), trouble);
  }
  function take(news, live) {
    const n = news.characters.length, later = news.unknown?.length ? ` ${many(news.unknown.length, 'thing is', 'things are')} too new for this app.` : '';
    doIt(n ? `${many(n, 'character is', 'characters are')} up to date.${later}` : `${many(news.artifacts.length, 'artifact is', 'artifacts are')} in.`, () => { me = merge(me, news); me.characters = me.characters.filter((c) => people[c.key]); if (live) me.player.at = Date.now(); });
  }
  const update = () => { const s = show('Update from the game', el('p.soft', 'The app reads the characters in your public showcase. No password needed.'), uidForm(() => s.close()), el('h3', 'Someone is missing?'), SHOWCASE()); };
  function byHand() {
    const all = Object.keys(people).filter((k) => !k.startsWith('Traveler') || k === 'TravelerAnemo' || find(k)).concat(Object.keys(people).filter((k) => k.startsWith('Traveler') && k !== 'TravelerAnemo' && !find(k))).sort((a, b) => people[a].name.localeCompare(people[b].name)), had = new Set(me.characters.map((c) => c.key)), added = new Set(), box = el('ul.faces'), done = el('button.btn.wide', { onclick: () => s.close() }, 'Done');
    const face = (k) => { const b = el('button', { 'aria-pressed': String(had.has(k) || added.has(k)), disabled: had.has(k), onclick: () => { if (added.has(k)) { added.delete(k); me.characters = me.characters.filter((c) => c.key !== k); } else { added.add(k); me.characters.push({ key: k, level: 1, ascension: 0, cons: 0, talents: { auto: 1, skill: 1, burst: 1 }, weapon: null }); } b.setAttribute('aria-pressed', String(added.has(k))); done.textContent = added.size ? `Done, ${added.size} added` : 'Done'; save(); } }, pic('face', people[k].name, people[k].icon, people[k].stars), people[k].name); return el('li', b); };
    const list = (q = '') => { const l = all.filter((k) => people[k].name.toLowerCase().includes(q)); box.replaceChildren(...(l.length ? l.map(face) : [el('li.none.soft', 'Nobody with that name.')])); };
    list(); const s = show('Who do you have?', search('Name', list), box, el('div.foot', done)); s.root.addEventListener('gone', () => { draw(); if (added.size) toast('Now open each one and set level, talents and weapon.', null, 6000); });
  }
  function files() {
    const trouble = el('p.trouble', { role: 'alert' }), input = el('input', { type: 'file', accept: '.json,application/json', onchange: async () => {
      const f = input.files[0]; if (!f) return; trouble.textContent = ''; let g; try { g = fromGOOD(JSON.parse(await f.text())); } catch (e) { trouble.textContent = e instanceof SyntaxError ? 'This file can not be read. Export it again as a GOOD file (JSON).' : e.message; input.value = ''; return; }
      s.close(); take(g);
    } });
    const out = async () => {
      const f = new File([JSON.stringify(toGOOD(me), null, 1)], 'genshin-good.json', { type: 'application/json' });
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch { /* closed again */ } return; }
      const a = el('a', { href: URL.createObjectURL(f), download: f.name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); toast('Saved as genshin-good.json in your downloads.');
    };
    const s = show('Other tools', el('p.soft', 'Genshin Optimizer and scanner apps write their lists as a GOOD file. This app reads and writes the same.'), el('label.btn.wide', 'Read a file', input), el('p.soft.small', 'It adds to what you have. Nothing gets deleted.'), trouble, el('button.btn.wide', { onclick: out, disabled: !me.characters.length && !me.artifacts.length }, 'Save a file'));
  }
  function more() {
    const s = show('Add or share', el('div.choices', [['Pick characters by hand', 'Those that are not in your showcase', byHand], ['Read or save a file', 'From Genshin Optimizer and other tools', files]].map(([a, b, run]) => el('button', { onclick: () => { s.close(); run(); } }, el('b', a), el('small', b)))));
  }

  // ---------- together ----------
  const first = () => el('div.first', el('div', el('h1', 'Bring in your characters'), el('p.soft', 'Then the app says what to raise first, what that takes and where to find it. It reads your public showcase, no password needed.'), uidForm(() => {})), el('div', el('h2', 'Put them in your showcase first'), SHOWCASE(), el('p.soft', 'Up to 12 characters fit. Swap them and update again to bring in more.'), el('button.btn.wide', { onclick: byHand }, 'Pick them by hand instead'), el('button.link', { onclick: files }, 'I have a file from another tool')));
  function draw() {
    if (!me.characters.length) { now = null; root.dataset.state = 'first'; root.replaceChildren(first()); return; }
    if (wide.matches && !find(now)) now = (play.map(find).find(Boolean) ?? [...me.characters].sort(order)[0]).key;
    root.dataset.state = find(now) ? 'one' : 'list'; if (side.parentNode !== root) root.replaceChildren(side, main); drawList(); drawOne();
  }
  wide.addEventListener('change', () => draw()); root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && now && !wide.matches) back(); });
  addEventListener('storage', (e) => { if (e.key?.startsWith('genshin.') && !root.hidden) { load(); draw(); } });
  load(); draw(); let fresh = true;
  return {
    /** key: opens that character. */
    show(key) { if (!fresh) { load(); draw(); } fresh = false; if (typeof key === 'string' && find(key)) pick(key); else if (now) over(); },
    hide() { free?.(); free = null; if (soon) { clearTimeout(soon); soon = 0; save(); } },
  };
}
