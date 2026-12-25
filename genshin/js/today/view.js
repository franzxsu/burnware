// The Today screen: what to farm for his characters, resin, codes, a checklist, banners and events, and how the saving goes.
// All thinking is in day.js. Kept on the device: play (who he plays), resin, codes and news (last answers), codes.used, ticks, save.
import { el, icon, sheet, toast, toggle, count } from '../ui.js';
import { kept, keep, set, change } from '../store.js';
import { needs } from '../characters/plan.js';
import * as day from './day.js';

const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MIN = 60_000, DAY = 1440 * MIN;
const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }), date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' });
const names = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? ''), some = (l, n) => (l.length > n ? `${l.slice(0, n - 1).join(', ')} and ${l.length - n + 1} others` : names(l));
/** 'at 23:40', 'tomorrow at 06:20', on the clock of the phone */
function at(t, now) {
  const d = (x) => { const y = new Date(x); return Date.UTC(y.getFullYear(), y.getMonth(), y.getDate()) / DAY; }, days = d(t) - d(now);
  return `${days === 1 ? 'tomorrow ' : days ? `on ${WEEK[new Date(t).getDay()]} ` : ''}at ${clock.format(t)}`;
}
/** '11 days', and close to the end '1 day 3 h' or '40 min' */
const rough = (ms) => day.left(ms >= 2 * DAY ? Math.floor(ms / DAY) * DAY : ms);
const icons = (name) => [`https://enka.network/ui/${name}.png`, ...(name.startsWith('UI_AvatarIcon') ? [`https://upload-os-bbs.mihoyo.com/game_record/genshin/character_icon/${name}.png`] : [])];
/** A picture from the game's servers. Until it is there, or if it never comes, the first letters stay. */
function pic(kind, name, urls) {
  const box = el(`span.pic.${kind}`, { 'aria-hidden': 'true' }, name.replace(/[^\p{L} ]/gu, '').slice(0, 2)), left = [urls].flat().filter(Boolean);
  if (left.length) { const img = el('img', { alt: '', loading: 'lazy', decoding: 'async', referrerPolicy: 'no-referrer', onload: () => box.classList.add('ok'), onerror: () => { if (left.length) img.src = left.shift(); else img.remove(); } }); img.src = left.shift(); box.append(img); }
  return box;
}
/** A slider with its name and its value in words. */
function slide(name, { min = 0, max, value, text = String, run, ...more }) {
  const out = el('output', text(value)), bar = el('i'), show = (v) => { out.textContent = text(v); bar.style.setProperty('--at', (v - min) / (max - min)); input.setAttribute('aria-valuetext', text(v)); };
  const input = el('input', { type: 'range', min, max, step: 1, value, 'aria-label': name, oninput: () => { show(+input.value); run(+input.value); } }); show(value);
  return Object.assign(el('div.slide', more, el('div.slidetop', { 'aria-hidden': 'true' }, el('span', name), out), el('div.track', bar, input)), { put: (v) => { input.value = v; show(v); } });
}

export async function open(root, app) {
  const load = async (n) => { const r = await fetch(`data/${n}.json`); if (!r.ok) throw new Error(`${n} ${r.status}`); return r.json(); };
  const [characters, weapons, materials, costs] = await Promise.all(['characters', 'weapons', 'materials', 'costs'].map(load)), data = { characters, weapons, materials, costs };
  const who = characters.list, thing = materials.list, called = (key) => who[key]?.name ?? key, face = (key) => pic('face', called(key), icons(who[key]?.icon ?? ''));
  const item = (key) => { const m = thing[key], p = pic('item', m.family ?? m.name, icons(m.icon)); if (m.stars) p.dataset.stars = m.stars; return p; };

  /** The characters this page is about: the ones he picked, or the eight highest he has. With levels if the Characters part knows them. */
  function team() {
    const roster = kept('roster')?.characters ?? [], play = kept('play'), keys = play ? play : [...roster].sort((a, b) => b.level - a.level).slice(0, 8).map((c) => c.key);
    return keys.filter((k) => who[k]).map((key) => roster.find((c) => c.key === key) ?? { key });
  }
  const S = Object.fromEntries(['head', 'farm', 'resin', 'codes', 'tasks', 'news', 'plan'].map((n) => [n, el(`section.${n}`)])), page = el('div.today');
  const wide = matchMedia('(min-width: 1000px)'), lay = () => page.replaceChildren(S.head, ...(wide.matches ? [el('div.col', S.farm, S.tasks, S.plan), el('div.col', S.resin, S.codes, S.news)] : [S.farm, S.resin, S.codes, S.tasks, S.news, S.plan]));
  wide.addEventListener('change', lay); lay(); root.append(page);

  /* 1. what to farm */
  const what = (g) => (g.kind === 'book' ? `${g.family} books` : `Pieces for ${names(g.need.map((n) => `${called(n.key)}'s ${weapons.list[team().find((c) => c.key === n.key)?.weapon?.key]?.type ?? 'weapon'}`))}`);
  const place = (x) => [x.domain ?? x.from, x.region].filter(Boolean).join(' in ');
  /** Plants and bosses his characters still need to ascend. Without known levels: what they need at all. */
  function world(mine) {
    const sum = new Map();
    for (const c of mine) {
      let list; try { list = c.talents && needs(c, { ascension: 6 }, data); } catch { /* a character with gaps */ }
      list ||= ['local', 'boss'].flatMap((k) => who[c.key].mats?.[k] ?? []).map((key) => ({ ...thing[key], key, count: 0 }));
      for (const n of list) if (n.map?.length && (n.kind === 'local' || n.kind === 'boss')) { const s = sum.get(n.key) ?? { ...n, count: 0, for: [] }; s.count += n.count; s.for.push(c.key); sum.set(n.key, s); }
    }
    return [...sum.values()];
  }
  const show = async (list, name) => { (await app.go('map')).look([...new Set(list.flatMap((x) => x.map))], name); };
  const onMap = (n) => el('li.line', item(n.key), el('span.grow', el('b', n.name), el('small', `${n.count ? `${count(n.count)} for` : 'For'} ${some(n.for.map(called), 3)}`)), el('button.link', { onclick: () => show([n], n.name), 'aria-label': `Show ${n.name} on the map` }, 'Show on map'));
  function family(g) {
    const days = thing[g.materials[0]].days.filter((d) => d).map((d) => WEEK[d]), mine = team(), now = day.resin(kept('resin') ?? { value: 0 }, Date.now()).value;
    const lines = g.need.map((n) => el('li.line', face(n.key), el('span.grow', el('b', called(n.key)), mine.find((c) => c.key === n.key)?.talents ? el('small', Object.entries(n.pieces).map(([k, c]) => `${count(c)} ${thing[k].name}`).join(', ')) : el('small', 'Bring in your characters to see how many are missing'))));
    sheet(what(g), el('p', g.kind === 'book' ? 'Books raise the talents: Normal Attack, Elemental Skill and Elemental Burst.' : 'With these the weapon can go above its level limit.'), el('ul.lines', lines),
      el('h3', `${g.domain} in ${g.region}`), el('p', `Open on ${names([...days, WEEK[0]])}. One run costs 20 resin${now >= 20 ? `, you have enough for ${Math.floor(now / 20)}` : ''}.`), el('p.soft', 'In the game: open the Adventurer Handbook, choose Domains, then Navigate.'));
  }
  const untilNew = () => day.left(day.resets(Date.now(), set.server).day.until - Date.now()), urgent = () => day.reminders(Date.now(), set.server, { done: kept('ticks', {}) })[0]?.text ?? '';
  function farm() {
    const now = Date.now(), { weekday } = day.clock(now, set.server), mine = team(), fits = (d) => day.open(d, data, mine).filter((g) => g.need.length), place0 = day.SERVERS[set.server]?.name ?? 'Asia';
    const line = el('p.when', `${WEEK[weekday]} on the `, el('button.link', { onclick: servers }, `${place0} server`), ', new day in ', el('span.time', untilNew()));
    if (!mine.length) {
      S.head.replaceChildren(line, el('h1', 'Who do you play?'));
      const tab = document.querySelector('#tabs [data-id="characters"]');
      S.farm.replaceChildren(el('p', 'Pick your characters. Then this page tells you every day what to farm for them.'), el('button.btn.go.big.wide', { onclick: pick }, 'Pick characters'),
        tab && el('p.soft', 'Or ', el('button.link', { onclick: () => app.go('characters') }, 'bring them in with your UID'), ', then their levels count too.'));
      return;
    }
    const today = fits(weekday), later = [], seen = new Set(today.map((g) => g.kind + g.family)), all = world(mine), rows = all.slice(0, 3);
    for (let n = 1; n < 7; n++) { const l = fits((weekday + n) % 7).filter((g) => !seen.has(g.kind + g.family)); l.forEach((g) => seen.add(g.kind + g.family)); if (l.length) later.push([n, l]); }
    const people = [...new Set(today.flatMap((g) => g.need.map((n) => n.key)))].map(called);
    S.head.replaceChildren(...[line, el('h1', today.length ? `Farm for ${some(people, 3)} today` : 'Nothing opens for your team today'), el('p.soon', { hidden: !urgent() }, urgent())]);
    const row = (g) => el('li', el('button.line', { onclick: () => family(g) }, item(g.materials.at(-1)), el('span.grow', el('b', what(g)), el('small', place(g))), el('span.faces', { 'aria-label': `For ${names(g.need.map((n) => called(n.key)))}`, role: 'img' }, g.need.slice(0, 4).map((n) => face(n.key)))));
    const name = (n) => (n === 1 ? 'Tomorrow' : WEEK[(weekday + n) % 7]), next = later[0];
    const others = () => sheet('On other days', later.map(([n, l]) => [el('h3', name(n)), el('ul.lines', l.map(row))]));
    const wild = () => { const s = sheet('Plants and bosses for your team', el('p.soft', 'They are there every day. Plants grow back after two days.'), el('button.btn.wide', { onclick: () => { s.close(); show(all, 'Everything for your team'); } }, 'Show all on the map'), el('ul.lines', all.map(onMap))); s.root.addEventListener('click', (e) => { if (e.target.closest('.line .link')) s.close(); }); };
    S.farm.replaceChildren(...[
      today.length || all.length ? el('ul.lines', today.slice(0, 4).map(row), all.length > 0 && el('li.line', el('button.line.grow', { onclick: wild }, item(all[0].key), el('span.grow', el('b', 'Plants and bosses'), el('small', `${all.length} ${all.length === 1 ? 'kind' : 'kinds'}, there every day`))), el('button.link', { onclick: () => show(all, 'Everything for your team'), 'aria-label': 'Show plants and bosses on the map' }, 'Show on map'))) : null,
      !today.length && el('p', next ? `Keep your resin for ${next[0] === 1 ? 'tomorrow' : name(next[0])}, or use it on a boss.` : 'They have all the books and weapon pieces they need.'),
      next && el('p.later', el('b', name(next[0])), ` for ${some([...new Set(next[1].flatMap((g) => g.need.map((n) => called(n.key))))], 3)}`),
      el('div.links', today.length > 4 && el('button.link', { onclick: () => sheet('Open today for your team', el('ul.lines', today.map(row))) }, `All ${today.length} for today`), next && el('button.link', { onclick: others }, 'Other days'), el('button.link', { onclick: pick }, 'Change your team')),
    ].filter(Boolean));
  }
  function servers() {
    const s = sheet('Your server', el('p', 'Each server starts its day at 4 in the morning on its own clock.'), el('ul.lines', Object.entries(day.SERVERS).map(([id, x]) => el('li', el('button.line', { 'aria-pressed': String(set.server === id), onclick: () => { change({ server: id }); s.close(); all(); refresh(true); } }, el('b.grow', x.name), set.server === id && icon('check'))))));
  }
  function pick() {
    const chosen = new Set(team().map((c) => c.key)), have = new Set((kept('roster')?.characters ?? []).map((c) => c.key)), done = el('button.btn.go.wide', { onclick: () => { keep('play', [...chosen]); s.close(); all(); } });
    const say = () => { done.textContent = chosen.size ? `Done, ${chosen.size} ${chosen.size === 1 ? 'character' : 'characters'}` : 'Done'; }; say();
    const order = Object.keys(who).sort((a, b) => chosen.has(b) - chosen.has(a) || have.has(b) - have.has(a) || called(a).localeCompare(called(b)));
    const tiles = order.map((key) => { const b = el('button.tile', { 'aria-pressed': String(chosen.has(key)), onclick: () => { if (!chosen.delete(key)) chosen.add(key); b.setAttribute('aria-pressed', String(chosen.has(key))); say(); } }, face(key), el('span', called(key))); b.name = called(key).toLowerCase(); return b; });
    const search = el('input', { type: 'search', placeholder: 'Find a name', 'aria-label': 'Find a name', autocomplete: 'off', oninput: () => { const q = search.value.trim().toLowerCase(); for (const t of tiles) t.hidden = !t.name.includes(q); } });
    const s = sheet('Who do you play?', el('div.search', icon('search'), search), el('div.tiles', tiles), el('div.foot', done)); s.root.classList.add('todaysheet');
  }

  /* 2. resin */
  let editing = !kept('resin'), parts = null;
  const save = (state) => { keep('resin', state); resin(); };
  function used(n, why) { const before = kept('resin'), now = Date.now(); if (day.resin(before, now).value < n) { toast(`That is less than ${n}. Correct the number if it is wrong.`); return; } save(day.change(before, -n, now)); toast(`${n} resin used for ${why}`, { text: 'Undo', run: () => save(before) }); }
  function resin() {
    const now = Date.now(), state = kept('resin'), r = day.resin(state ?? { value: 0, at: now }, now);
    if (editing) {
      const put = (v) => { const value = Math.min(day.RESIN.cap, Math.max(0, v)); keep('resin', { value, at: Date.now() }); big.textContent = value; bar.put(value); }, big = el('span.amount.num', r.value), get = () => kept('resin')?.value ?? r.value;
      const bar = slide('Resin', { max: day.RESIN.cap, value: Math.min(r.value, day.RESIN.cap), run: put });
      S.resin.replaceChildren(el('h2', 'How much resin do you have?'), el('p.soft', 'Resin is the energy that rewards from domains and bosses cost. In the game, open the map: it is the number at the top right. From then on it counts by itself.'),
        el('div.setrow', el('button.round.dim', { onclick: () => put(get() - 1), 'aria-label': 'One less' }, '−'), el('span', big, el('small', ` of ${day.RESIN.cap}`)), el('button.round.dim', { onclick: () => put(get() + 1), 'aria-label': 'One more' }, icon('plus'))), bar,
        el('button.btn.wide', { onclick: () => { put(get()); editing = false; resin(); } }, 'That is my number')); parts = null; return;
    }
    const full = r.minutesToNext === null, runs = Math.floor(r.value / 20), head = full ? (r.wasted ? `Resin is full, ${r.wasted} lost so far` : 'Resin is full') : `Resin full ${at(r.fullAt, now)}`;
    const more = `${runs ? `${runs} ${runs === 1 ? 'domain run' : 'domain runs'} now` : `Enough for a domain in ${day.left(day.when(state, 20) - now)}`}${full ? '' : `. Next resin in ${r.minutesToNext} min`}.`;
    if (parts) { parts.head.textContent = head; parts.big.textContent = r.value; parts.more.textContent = more; parts.bar.style.setProperty('--at', Math.min(1, r.value / day.RESIN.cap)); return; }
    parts = { head: el('h2', head), big: el('span.amount.num', r.value), more: el('p.soft', more), bar: el('i', { style: { '--at': Math.min(1, r.value / day.RESIN.cap) } }) };
    S.resin.replaceChildren(parts.head, el('div.level', el('span', parts.big, el('small', ` of ${day.RESIN.cap}`)), el('button.link', { onclick: () => { editing = true; resin(); } }, 'Correct it')), el('div.meter', { 'aria-hidden': 'true' }, parts.bar), parts.more,
      el('div.uses', { role: 'group', 'aria-label': 'I used resin' }, [[20, 'Domain', 'a domain'], [30, 'Weekly', 'a weekly boss'], [40, 'Boss', 'a boss'], [60, 'Condensed', 'Condensed Resin']].map(([n, name, why]) => el('button.btn', { onclick: () => used(n, why), 'aria-label': `Used ${n} for ${why}` }, el('b.num', `−${n}`), el('small', name)))));
  }

  /* 3. codes */
  let gifts = kept('codes'), trouble = null;
  const gives = (c) => c.rewards.map((r) => (r.n === null ? r.name : `${count(r.n)} ${r.name}${r.name === 'Primogem' && r.n > 1 ? 's' : ''}`)).join(', ');
  const spent = () => kept('codes.used', {}), mark = (c, yes = true) => { const u = spent(); for (const x of gifts.codes) if (x.code === c.code || (yes === true && c.group && x.group === c.group)) { if (yes === null) delete u[x.code]; else u[x.code] = yes ? 1 : -1; } keep('codes.used', u); };
  const go = (c, cls, text, run) => el(`a.btn${cls}`, { href: `https://genshin.hoyoverse.com/en/gift?code=${c.code}`, target: '_blank', rel: 'noopener', onclick: () => { navigator.clipboard?.writeText(c.code).catch(() => {}); keep('codes.asked', c.code); setTimeout(run, 400); } }, text);
  function codes(focus) {
    const now = Date.now(), u = spent(), one = new Set(), left = (gifts?.codes ?? []).filter((c) => !u[c.code] && !(c.until && c.until < now)).filter((c) => !c.group || (!one.has(c.group) && one.add(c.group))).sort((a, b) => b.sure - a.sure || b.primos - a.primos), next = left[0], sure = left.filter((c) => c.sure), sum = sure.reduce((n, c) => n + c.primos, 0);
    const old = trouble && el('p.soft', `${gifts ? 'These are from the last visit. ' : ''}The lists with codes do not answer right now. `, el('button.link', { onclick: () => refresh(true) }, 'Try again')), list = gifts && el('button.link', { onclick: everyCode }, 'All codes');
    const asked = gifts?.codes.find((c) => c.code === kept('codes.asked') && !u[c.code]), answer = (yes) => { mark(asked, yes); keep('codes.asked', null); codes(true); };
    const kids = !gifts ? [el('h2', trouble ? 'No codes to show' : 'Looking for codes'), old]
      : asked ? [el('h2', 'Did the code work?'), el('p.code', asked.code), el('div.pair', el('button.btn', { onclick: () => answer(true) }, 'Yes'), el('button.btn', { onclick: () => answer(false) }, 'No')), el('p.soft', 'It is copied, too, if the page asks for it. ', go(asked, '.link.plainlink', 'Open the page again', () => {}))]
        : !next ? [el('h2', 'You have used all codes'), el('p.soft', 'New ones show up here by themselves. ', list), old]
          : [el('h2', sure.length ? `${sure.length} ${sure.length === 1 ? 'code' : 'codes'} left${sum ? `, ${count(sum)} Primogems` : ''}` : `${left.length} ${left.length === 1 ? 'code' : 'codes'} that may still work`), el('p.code', next.code), el('p.soft', gives(next), next.until && `. Until ${date.format(next.until)}`),
            go(next, team().length ? '.go.wide' : '.wide', 'Copy and open the page', () => codes()), el('p.soft.small', 'Log in there with the account you play with. ', list), old];
    S.codes.replaceChildren(...kids.filter(Boolean)); if (focus) S.codes.querySelector('.btn')?.focus({ preventScroll: true });
  }
  function everyCode() {
    const u = spent(), boxes = [], line = (c) => { const b = el('button.tick', { role: 'checkbox', 'aria-checked': String(!!u[c.code]), 'aria-label': `${c.code} used`, onclick: () => { mark(c, b.getAttribute('aria-checked') !== 'true' || null); const now = spent(); for (const [x, y] of boxes) y.setAttribute('aria-checked', String(!!now[x.code])); codes(); } }, icon('check')); boxes.push([c, b]); return el('li.line', b, el('span.grow', el('b.code', c.code), el('small', [gives(c) || 'Rewards not known', c.group && `Only one of the codes that start with ${c.group.slice(0, 4)} works`].filter(Boolean).join('. '))), go(c, '.link.plainlink', 'Open', () => codes())); };
    const good = gifts.codes.filter((c) => c.sure), rest = gifts.codes.filter((c) => !c.sure);
    sheet('All codes', el('p.soft', 'Tick what you have used.'), good.length > 0 && el('ul.lines', good.map(line)), rest.length > 0 && [el('h3', good.length ? 'May have ended' : 'Nobody has checked these yet'), el('ul.lines', rest.map(line))]);
  }

  /* 4. checklist */
  function tasks() {
    const now = Date.now(), ticks = kept('ticks', {}), l = day.tasks(now, set.server, ticks), open = l.filter((t) => t.every === 'day' && !t.done).length;
    const head = el('h2', open ? `${open} ${open === 1 ? 'thing' : 'things'} left for today` : 'All done for today');
    const row = (t) => {
      const b = el('button.line.task', { role: 'checkbox', 'aria-checked': String(t.done), onclick: () => { const k = kept('ticks', {}); if (t.done) delete k[t.id]; else k[t.id] = Date.now(); keep('ticks', k); tasks(); S.tasks.querySelector(`[data-id="${t.id}"]`)?.focus({ preventScroll: true }); }, 'data-id': t.id }, el('i.box', icon('check')), el('span.grow', el('b', t.name), el('small', t.note)), t.every !== 'day' && t.until && el('span.left', rough(t.until - now)));
      return el('li', b);
    };
    const later = l.filter((t) => t.every !== 'day'); S.tasks.replaceChildren(head, el('ul.lines', l.filter((t) => t.every === 'day').map(row)), el('h3', 'This week and longer'), el('ul.lines', later.map(row)));
  }

  /* 5. banners and events */
  let news = kept('news'), newsTrouble = null;
  function events() {
    const now = Date.now(), on = (x) => !x.until || x.until > now, banners = (news?.banners ?? []).filter(on), title = (x) => x.name ?? Object.values(who).find((c) => c.id === x.id)?.name ?? Object.values(weapons.list).find((w) => w.id === x.id)?.name ?? '?';
    const time = (x) => (x.from > now ? `Starts in ${rough(x.from - now)}` : x.until ? `${rough(x.until - now)} left` : 'Comes later in this version');
    const same = new Set(banners.map((b) => b.until)).size === 1, wish = (b) => el('li.line', pic('face', title(b.five[0]), b.five[0].icon ?? icons(Object.values(who).find((c) => c.name === title(b.five[0]))?.icon ?? '')), el('span.grow', el('b', some(b.five.map(title), 3)), el('small', { character: 'Character banner', weapon: 'Weapon banner', choice: 'Pick one of several' }[b.kind])), same ? null : el('span.left', time(b)));
    const event = (e) => el('li.line', el('span.grow', el('b', e.name), el('small', e.primos ? `${count(e.primos)} Primogems` : e.double ? 'Double rewards for your resin' : 'Smaller rewards')), el('span.left', time(e))), list = (news?.events ?? []).filter(on).sort((a, b) => (a.until ?? 9e15) - (b.until ?? 9e15)), top = [...list].sort((a, b) => (b.primos || b.double * 300) - (a.primos || a.double * 300)).slice(0, 4);
    const end = banners[0]?.until, old = newsTrouble && el('p.soft', 'Banners and events could not be loaded. ', el('button.link', { onclick: () => refresh(true) }, 'Try again'));
    S.news.replaceChildren(...[el('h2', end ? `New banners in ${rough(end - now)}` : banners.length ? 'Banners' : news ? 'Events' : newsTrouble ? 'No news right now' : 'Loading banners and events'), banners.length > 0 && el('ul.lines', banners.map(wish)), list.length > 0 && [el('h3', 'Events worth your time'), el('ul.lines', list.filter((e) => top.includes(e)).map(event))],
      list.length > 4 && el('button.link.more', { onclick: () => sheet('All events', el('ul.lines', list.map(event))) }, `All ${list.length} events`), old].flat().filter(Boolean));
  }

  /* 6. saving */
  const PLAN = { who: 'Sandrone', step: 4, have: 0, fates: 0, stardust: 0, pity: 0, guaranteed: false, welkin: false, abyss: 0, theater: 0, onslaught: 0 }, plan = () => ({ ...PLAN, ...kept('save', {}) });
  /** New banners come with every version and three weeks later. */
  const banner = (n, now) => { const v = day.version(now), half = v.from + 21 * DAY; return (half > now ? half : v.until) + n * 21 * DAY; };
  const known = () => (news?.events ?? []).map((e) => ({ primos: e.primos, from: e.from, until: e.until }));
  const worth = (p, now) => { const until = banner(p.step, now) + 20 * DAY, m = day.primos(now, { ...p, until, server: set.server, events: known(), done: kept('ticks', {}) }), c = (n) => Math.round(day.chance(n, p) * 100); return { until, m, low: c(m.pulls.low), high: c(m.pulls.high) }; };
  let result = null;
  function saving() {
    const now = Date.now(), p = plan(), put = (o) => { keep('save', { ...plan(), ...o }); say(); }, on = (news?.banners ?? []).some((b) => b.until > now && b.five.some((x) => x.name === called(p.who)));
    result = { head: el('h2'), text: el('p') }; const say = () => {
      const q = plan(), r = worth(q, Date.now()), range = r.low === r.high ? `${r.low}%` : `${r.low} to ${r.high}%`;
      result.head.textContent = r.low >= 100 ? `${called(q.who)} is certain by then` : `${range} chance for ${called(q.who)}`; result.text.textContent = `You will have about ${r.m.pulls.low === r.m.pulls.high ? r.m.pulls.low : `${r.m.pulls.low} to ${r.m.pulls.high}`} wishes until that banner ends.`;
    }; say();
    S.plan.replaceChildren(result.head, result.text, slide('The banner that starts around', { max: 9, value: p.step, text: (n) => date.format(banner(n, now)), run: (step) => put({ step }) }), slide('Wishes since your last 5-star', { max: 89, value: p.pity, run: (pity) => put({ pity }) }),
      el('p.soft.small', 'Count them in the wish history in the game. The 90th at the latest is a 5-star.'), toggle('My last 5-star was a miss', p.guaranteed, (guaranteed) => put({ guaranteed }), "It wasn't the character on the banner. Then the next one is certain."), el('button.btn.wide', { onclick: () => details(say) }, 'Change what you have'),
      el('p.soft.small', on ? `${called(p.who)} is on the banner right now.` : `Nobody knows yet when ${called(p.who)} comes back.`));
  }
  function details(say) {
    const p = plan(), sum = el('ul.lines.sums'), put = (o) => { keep('save', { ...plan(), ...o }); say(); parts2(); };
    const field = (name, key, more, max = 999999) => { const i = el('input', { type: 'text', inputMode: 'numeric', value: p[key] ? String(p[key]) : '', placeholder: '0', 'aria-label': name, oninput: () => put({ [key]: Math.min(max, +i.value.replace(/\D/g, '') || 0) }) }); return el('label.field', el('span.grow', name, more && el('small', more)), i); };
    const parts2 = () => { const q = plan(), { m } = worth(q, Date.now()); sum.replaceChildren(...m.parts.map((x) => el('li.line', el('span.grow', x.name), el('span.num', x.wishes ? `${x.wishes} wishes` : x.low === x.high ? count(x.low) : `${count(x.low)} to ${count(x.high)}`)))); };
    const five = Object.keys(who).filter((k) => who[k].stars === 5).sort((a, b) => called(a).localeCompare(called(b))), choose = el('select', { 'aria-label': 'Who do you save for?', onchange: () => { put({ who: choose.value }); saving(); } }, five.map((k) => el('option', { value: k, selected: k === p.who }, called(k)))); parts2();
    sheet('Your savings', el('label.field', el('span.grow', 'Who do you save for?'), choose), field('Primogems you have', 'have', '160 make one wish'), field('Intertwined Fates', 'fates', 'Each is one wish', 9999), field('Masterless Stardust', 'stardust', 'Buys up to five wishes a month'), toggle('Welkin Moon', p.welkin, (welkin) => put({ welkin }), '90 Primogems a day, costs money'),
      el('h3', 'What you usually get each time'), field('Spiral Abyss', 'abyss', 'Up to 800, once a month', 800), field('Imaginarium Theater', 'theater', 'Up to 1,000, once a month', 1000), field('Stygian Onslaught', 'onslaught', 'Up to 450, once each version', 450), el('h3', 'What you will collect until then, in Primogems'), sum);
  }

  /* keeping it fresh */
  const ask = async (what) => { const r = await fetch(`/api/genshin?do=${what}&server=${set.server}`, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(String(r.status)); return r.json(); };
  let asked = 0;
  async function refresh(now) {
    if (!now && Date.now() - asked < 30 * MIN) return; asked = Date.now();
    await Promise.all([ask('codes').then((a) => { gifts = a; trouble = null; keep('codes', a); }, (e) => { trouble = e; asked = 0; }).then(() => codes()), ask('news').then((a) => { news = a; newsTrouble = null; keep('news', a); }, (e) => { newsTrouble = e; asked = 0; }).then(() => { events(); saving(); })]);
  }
  let today = 0, timer = 0;
  function all() { today = day.resets(Date.now(), set.server).day.from; parts = null; farm(); resin(); codes(); tasks(); events(); saving(); }
  function tick() { if (document.hidden) return; if (day.resets(Date.now(), set.server).day.from !== today) all(); else { // only the words change, so that pictures and focus stay where they are
    if (!editing) resin(); const t = S.head.querySelector('.time'), u = S.head.querySelector('.soon'); if (t) t.textContent = untilNew(); if (u) { u.textContent = urgent(); u.hidden = !u.textContent; } } }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && timer) { tick(); refresh(); } });
  return { show() { all(); clearInterval(timer); timer = setInterval(tick, 20000); refresh(); }, hide() { clearInterval(timer); timer = 0; } };
}
