// What is worth doing in the game today: the server's clock and resets, resin, what is open, how many wishes he can save and what they
// are worth. Pure functions without a screen; the time always comes in as `now` (milliseconds, like Date.now()).
// Everything is worked out from the server's own clock, so the phone's time zone and summer time never matter.
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;

/** The four servers. `offset`: hours from UTC, the same all year. `region`: the game's own word for it. */
export const SERVERS = {
  asia: { name: 'Asia', offset: 8, region: 'os_asia' },
  europe: { name: 'Europe', offset: 1, region: 'os_euro' },
  america: { name: 'America', offset: -5, region: 'os_usa' },
  tw: { name: 'Taiwan, Hong Kong, Macau', offset: 8, region: 'os_cht' },
};
const off = (server) => (SERVERS[server] ?? SERVERS.asia).offset * HOUR;

/** The moment of a date and time on a server's clock. Months count from 1 and may run over (13 = next January), days too. */
export const moment = (server, year, month, day, hour = 0, minute = 0) => Date.UTC(year, month - 1, day, hour, minute) - off(server);

/** What the server's clock shows. Year, month, day and weekday (0 = Sunday) are the game's day, which starts at 04:00. */
export function clock(now, server = 'asia') {
  const wall = new Date(+now + off(server)), game = new Date(+wall - 4 * HOUR);
  return { year: game.getUTCFullYear(), month: game.getUTCMonth() + 1, day: game.getUTCDate(), weekday: game.getUTCDay(), hour: wall.getUTCHours(), minute: wall.getUTCMinutes() };
}

/** The running day, week, month and Abyss period, each { from, until }. The Abyss changes on the 16th, shop and Theater on the 1st. */
export function resets(now, server = 'asia') {
  const { year, month, day, weekday } = clock(now, server), at = (m, d) => moment(server, year, m, d, 4);
  const monday = day - ((weekday + 6) % 7), abyss = day >= 16 ? month : month - 1;
  return {
    day: { from: at(month, day), until: at(month, day + 1) },
    week: { from: at(month, monday), until: at(month, monday + 7) },
    month: { from: at(month, 1), until: at(month + 1, 1) },
    abyss: { from: at(abyss, 16), until: at(abyss + 1, 16) },
  };
}

// Version 7.3 began on 16 December 2026 with the maintenance at 06:00 UTC+8, the same moment for every server. From 6.0 to 7.3 every
// version took exactly 42 days, so later ones are expected dates, not announced ones.
const V73 = Date.UTC(2026, 11, 15, 22), VERSION = 42 * DAY;
/** The version that runs at a moment: { from, until }. */
export function version(now) {
  const from = V73 + Math.floor((now - V73) / VERSION) * VERSION;
  return { from, until: from + VERSION };
}

/** Stygian Onslaught, this one or the next: opens a week after the update at 10:00, closes at 04:00 on the day before the next update.
 *  Until `outbreak` (ten days) resin can be spent there. The same in 7.1, 7.2 and 7.3 (HoYoLAB's calendar, the game's notice for 7.2). */
function onslaught(now, server) {
  for (let v = version(now); ; v = version(v.until)) {
    const s = new Date(v.from + 8 * HOUR), at = (days, hour) => moment(server, s.getUTCFullYear(), s.getUTCMonth() + 1, s.getUTCDate() + days, hour);
    if (at(41, 4) > now) return { from: at(7, 10), until: at(41, 4), outbreak: at(17, 4) };
  }
}

/** The three big fights: when they run, if they are open now, and the most Primogems they give (HoYoLAB's calendar, 7.1 to 7.3). */
export function endgame(now, server = 'asia') {
  const r = resets(now, server);
  return [
    { id: 'abyss', name: 'Spiral Abyss', ...r.abyss, primos: 800 },
    { id: 'theater', name: 'Imaginarium Theater', ...r.month, primos: 1000 },
    { id: 'onslaught', name: 'Stygian Onslaught', ...onslaught(now, server), primos: 450 },
  ].map((e) => ({ ...e, open: e.from <= now }));
}

const TASKS = [
  { id: 'commissions', every: 'day', name: 'Daily commissions', note: 'Do the four small jobs, then talk to Katheryne', primos: 60 },
  { id: 'checkin', every: 'day', name: 'HoYoLAB check-in', note: 'One tap a day on their website, 60 Primogems a month' },
  { id: 'bosses', every: 'week', name: 'Weekly bosses', note: 'The first three each week cost 30 resin, after that 60' },
  { id: 'pass', every: 'week', name: 'Battle Pass', note: 'Finish the tasks of the week' },
  { id: 'shop', every: 'month', name: "Paimon's Bargains", note: 'Five Intertwined Fates for 75 Masterless Stardust each' },
];
// The game writes "7 days", but it can be used again after 6 days and 22 hours, counted from taking the rewards.
const TRANSFORMER = 166 * HOUR;

/** Things to tick off. `done`: { id: when he ticked it }. A tick counts until the thing starts again. */
export function tasks(now, server = 'asia', done = {}) {
  const r = resets(now, server), ready = done.transformer ? done.transformer + TRANSFORMER : null;
  return [
    ...TASKS.map((t) => ({ ...t, ...r[t.every] })),
    ...endgame(now, server).filter((e) => e.open).map((e) => ({ ...e, every: e.id, note: `Up to ${e.primos.toLocaleString('en')} Primogems` })),
  ].map(({ from, open: _, outbreak: __, ...t }) => ({ ...t, done: (done[t.id] ?? 0) >= from }))
    .concat({ id: 'transformer', every: 'transformer', name: 'Parametric Transformer', note: 'Turns 150 spare materials into others, once a week', until: ready, done: ready !== null && now < ready });
}

/** Resin: the most that refills by itself, the time for one, what a Condensed Resin costs and how many he can carry (checked for 7.3). */
export const RESIN = { cap: 200, every: 8 * MIN, condensed: 60, carry: 5 };

/** Resin now, from what he typed in at the time `at`. `fullAt`: when it is or was full, `wasted`: lost since then, `minutesToNext`: null when full. */
export function resin({ value = 0, at } = {}, now) {
  const since = at ?? now, got = Math.max(0, Math.floor((now - since) / RESIN.every)), fullAt = since + Math.max(0, RESIN.cap - value) * RESIN.every;
  const have = value >= RESIN.cap ? value : Math.min(RESIN.cap, value + got);
  const next = have >= RESIN.cap ? null : Math.min(8, Math.ceil((since + (got + 1) * RESIN.every - now) / MIN));
  return { value: have, fullAt, wasted: Math.max(0, Math.floor((now - fullAt) / RESIN.every)), minutesToNext: next };
}
/** When the resin reaches a number such as 40, 60 or 160. A time that is over means: he has it. null: it never gets there by itself. */
export const when = ({ value = 0, at }, target) => (target > RESIN.cap && value < target ? null : at + Math.max(0, target - value) * RESIN.every);
/** What to keep after using (-60) or refilling (+60) resin. The eight minutes that are running go on. */
export function change(state, by, now) {
  const r = resin(state, now), full = r.minutesToNext === null;
  return { value: Math.max(0, r.value + by), at: full ? now : now - (now - (state.at ?? now)) % RESIN.every };
}
/** How many Condensed Resin he can make now. */
export const condensed = (value, carried = 0) => Math.max(0, Math.min(RESIN.carry - carried, Math.floor(value / RESIN.condensed)));

/** '2 days 3 h', '3 h 10 min', '12 min' */
export function left(ms) {
  const m = Math.max(0, Math.ceil(ms / MIN)), d = Math.floor(m / 1440), h = Math.floor(m / 60) % 24;
  if (d) return `${d} ${d === 1 ? 'day' : 'days'}${h ? ` ${h} h` : ''}`;
  return h ? `${h} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`;
}

// How long before the end something is worth a sentence.
const SOON = { day: 4 * HOUR, week: DAY, month: 3 * DAY, abyss: 3 * DAY, theater: 3 * DAY, onslaught: 3 * DAY };
/** Short sentences for what would be lost soon, the most urgent first: [{ id, text, at }]. */
export function reminders(now, server = 'asia', { resin: state, done = {} } = {}) {
  const out = [];
  if (state) {
    const r = resin(state, now);
    if (r.minutesToNext === null) out.push({ id: 'resin', at: r.fullAt, text: r.wasted ? `Resin is full, ${r.wasted} lost so far.` : 'Resin is full.' });
    else if (r.fullAt - now <= 3 * HOUR) out.push({ id: 'resin', at: r.fullAt, text: `Resin is full in ${left(r.fullAt - now)}.` });
  }
  for (const t of tasks(now, server, done)) {
    if (t.id === 'transformer') { if (t.until && !t.done) out.push({ id: t.id, at: t.until, text: 'The Parametric Transformer is ready.' }); }
    else if (!t.done && t.until - now <= SOON[t.every]) out.push({ id: t.id, at: t.until, text: `${t.name}: ${left(t.until - now)} left.` });
  }
  return out.sort((a, b) => a.at - b.at);
}

// Books for one talent from level n to n + 1, as [2-star, 3-star, 4-star], and weapon pieces for each ascension by the weapon's stars.
// The first weapon step takes 2-star pieces, then two steps each of 3 and 4 stars, the last one 5 stars. Checked with genshin-db for 7.3.
const BOOKS = { 1: [3, 0, 0], 2: [0, 2, 0], 3: [0, 4, 0], 4: [0, 6, 0], 5: [0, 9, 0], 6: [0, 0, 4], 7: [0, 0, 6], 8: [0, 0, 12], 9: [0, 0, 16] };
const PIECES = { 5: [5, 5, 9, 5, 9, 6], 4: [3, 3, 6, 3, 6, 4], 3: [2, 2, 4, 2, 4, 3] }, STEP = [0, 1, 1, 2, 2, 3];
const entries = (file) => file?.list ?? file ?? {};
const uses = (want, group) => [want].flat().some((k) => k && (k === group.family || group.materials.includes(k)));
const pieces = (group, count) => Object.fromEntries(group.materials.map((k, i) => [k, count[i] ?? 0]).filter(([, n]) => n > 0));

function books(talents = {}, goal) {
  const sum = [0, 0, 0], which = goal?.auto || (talents.auto ?? 1) > 1 ? ['auto', 'skill', 'burst'] : ['skill', 'burst']; // who never raised the Normal Attack doesn't use it
  for (const t of which) for (let l = talents[t] ?? 1; l < Math.min(10, typeof goal === 'object' ? goal[t] ?? 0 : goal); l++) BOOKS[l].forEach((n, i) => { sum[i] += n; });
  return sum;
}
function weaponPieces(stars, ascension = 0) {
  const sum = [0, 0, 0, 0];
  (PIECES[stars] ?? []).forEach((n, i) => { if (i >= ascension) sum[STEP[i]] += n; });
  return sum;
}

/** Talent books and weapon materials of a game weekday (0 = Sunday), what his characters still need first.
 *  `data`: the files { characters, weapons, materials }. `goal`: talent level to reach, or { auto, skill, burst }; a character's own `goal` goes first.
 *  `for`: his characters that use it. `need`: who still needs it, with the number of pieces of each material. */
export function open(day, data, roster = [], goal = 9) {
  const characters = entries(data.characters), weapons = entries(data.weapons), all = entries(data.materials), groups = new Map();
  for (const [key, m] of Object.entries(all)) {
    if ((m.kind !== 'book' && m.kind !== 'weaponDomain') || !m.days?.includes(day)) continue;
    const id = [m.kind, m.domain, m.family ?? m.days.join('')].join('|'); // a domain gives one family on each pair of days
    if (!groups.has(id)) groups.set(id, { domain: m.domain, region: m.region ?? null, kind: m.kind, family: m.family ?? null, materials: [], for: [], need: [] });
    groups.get(id).materials.push(key);
  }
  for (const g of groups.values()) {
    g.materials.sort((a, b) => all[a].stars - all[b].stars);
    for (const c of roster) {
      const weapon = weapons[c.weapon?.key], book = g.kind === 'book';
      if (!uses(book ? characters[c.key]?.mats?.book : Object.values(weapon?.mats ?? {}).flat(), g)) continue;
      const missing = pieces(g, book ? books(c.talents, c.goal ?? goal) : weaponPieces(weapon.stars, c.weapon.ascension));
      g.for.push(c.key);
      if (Object.keys(missing).length) g.need.push({ key: c.key, what: book ? 'talents' : 'weapon', pieces: missing });
    }
  }
  return [...groups.values()].sort((a, b) => b.need.length - a.need.length || b.for.length - a.for.length);
}
/** In how many days something can be farmed (0 = today), from its `days`. */
export const opensIn = (days, day) => Math.min(...days.map((d) => (d - day + 7) % 7));

// What a free player gets, in Primogems. Where the numbers are from:
// Abyss, Theater, Onslaught: HoYoLAB's calendar (7.1, 7.3). Update: 300 + 300 in the game's notice for 7.2. Stream: three codes of 100 in 7.2 and 7.3.
// Commissions, check-in (20 on days 4, 11 and 18 of a month), events (1,760 in 7.1, 2,330 in 7.2, 1,760 in 7.3), story (620 to 1,030): the lists for
// 7.1, 7.2 and 7.3 on allthings.how. Shop: five a month for 75 Stardust each, GGanalysis (below). The story only counts as "maybe": he may not be that far yet.
const INCOME = { commissions: 60, welkin: 90, checkin: 20, update: 600, stream: 300, events: [1760, 2330], story: [0, 1030], shop: 5, stardust: 75 };
const CHECKIN = [4, 11, 18], WISH = 160;

/** Primogems and wishes he can expect until a moment, as a careful and a hopeful number, with the parts they are made of.
 *  state: { until, server, have (Primogems), fates (Intertwined), welkin (off), commissions, checkin, codes (on, unless false),
 *  abyss, theater, onslaught (what he usually gets there, true = everything, nothing by default),
 *  stardust (Masterless Stardust he has: buys up to five wishes a month; who saves gets no new one, because it comes from wishing),
 *  events: [{ primos, from, until }] the known ones of this version, done: { id: when } as in tasks() } */
export function primos(now, state = {}) {
  const { until, server = 'asia', have = 0, fates = 0, done = {}, events } = state, on = (k) => state[k] ?? true, parts = [];
  const add = (id, name, times, low, high = low, wishes = 0) => { if (times > 0 && (high > 0 || wishes > 0)) parts.push({ id, name, times, low: Math.round(low), high: Math.round(high), wishes }); };
  if (!(until > now)) return { until, low: 0, high: 0, pulls: { low: Math.floor(have / WISH) + fates, high: Math.floor(have / WISH) + fates }, parts };
  const today = resets(now, server).day, days = (id) => Math.max(0, Math.ceil((until - today.from) / DAY) - ((done[id] ?? 0) >= today.from ? 1 : 0));
  // Periods that run now and are not done yet, and all that start before the end
  const periods = (id, of) => { let n = 0; for (let p = of(now); p.from < until; p = of(p.until)) if (!((done[id] ?? 0) >= p.from)) n++; return n; };

  if (on('commissions')) add('commissions', 'Daily commissions', days('commissions'), days('commissions') * INCOME.commissions);
  if (state.welkin) add('welkin', 'Blessing of the Welkin Moon', days('welkin'), days('welkin') * INCOME.welkin);
  if (on('checkin')) {
    let n = 0;
    for (let t = today.from; t < until; t += DAY) if (CHECKIN.includes(clock(t, server).day) && !((done.checkin ?? 0) >= t)) n++;
    add('checkin', 'HoYoLAB check-in', n, n * INCOME.checkin);
  }
  for (const e of endgame(now, server)) {
    const each = state[e.id] === true ? e.primos : Math.min(e.primos, state[e.id] || 0);
    const n = periods(e.id, (t) => endgame(t, server).find((x) => x.id === e.id));
    add(e.id, e.name, n, n * each);
  }
  let updates = 0, streams = 0; const sum = [0, 0], now0 = version(now);
  for (let v = now0; v.from < until; v = version(v.until)) {
    if (v.from > now) updates++;
    const stream = v.until - 11.5 * DAY; // the show with the codes is on the Friday twelve days before the update
    if (stream > now && stream < until) streams++;
    if (v.from === now0.from && events?.some((e) => e.primos)) { for (const e of events) if ((e.until ?? Infinity) > now && (e.from ?? 0) < until) sum.forEach((_, i) => { sum[i] += e.primos || 0; }); }
    else { const part = (Math.min(until, v.until) - Math.max(now, v.from)) / VERSION; sum.forEach((_, i) => { sum[i] += INCOME.events[i] * part; }); }
  }
  add('events', 'Events', 1, ...sum);
  add('update', 'Gift for an update', updates, updates * INCOME.update);
  if (on('codes')) add('codes', 'Codes from the preview show', streams, streams * INCOME.stream);
  add('story', 'New story quests', updates, updates * INCOME.story[0], updates * INCOME.story[1]);
  const months = periods('shop', (t) => resets(t, server).month);
  add('shop', "Paimon's Bargains", months, 0, 0, Math.min(months * INCOME.shop, Math.floor((state.stardust || 0) / INCOME.stardust)));

  const total = (k) => parts.reduce((a, p) => a + p[k], 0), low = total('low'), high = total('high'), wishes = fates + total('wishes');
  return { until, low, high, pulls: { low: Math.floor((have + low) / WISH) + wishes, high: Math.floor((have + high) / WISH) + wishes }, parts };
}

// The chances of a character banner. Published by the game: 0.6 % for a 5-star with each wish (1.6 % with the guarantee), one at the latest with
// wish 90, half of them the featured character, 55 % with "Capturing Radiance" (since 5.0), and after a miss the next one is certain.
// Measured by players: from wish 74 on, the chance grows by 6 points a wish; Capturing Radiance follows a hidden count from 0 to 9 that starts
// at 3, goes up 3 with every lost 50:50, down 2 with every won one, back to 3 when it steps in, and stays when the character was certain.
// Source of all this: github.com/OneBST/GGanalysis (MIT), GGanalysis/games/genshin_impact/GACHA_MECHANICS.md, December 2026. The code is our own.
const five = (n) => (n >= 90 ? 1 : n < 74 ? 0.006 : 0.006 + 0.06 * (n - 73));
const RADIANCE = [0, 0, 0, 0, 0, 0, 0.01, 0.05, 0.25, 1];

/** Chance (0 to 1) after 0, 1, 2 ... wishes to have the character `target` times (1 = the character, 2 = with one constellation ...).
 *  `pity`: wishes since the last 5-star. `guaranteed`: he lost the last 50:50. `radiance`: the hidden count, 3 when unknown. */
export function curve({ pity = 0, guaranteed = false, target = 1, radiance = 3 } = {}) {
  const copies = Math.max(1, Math.floor(target) || 1), size = copies * 20, out = [0]; // a state: copies he has, 50:50 or certain, hidden count
  const by = Array.from({ length: 90 }, () => new Float64Array(size)); // by wishes since the last 5-star
  by[Math.min(89, Math.max(0, pity))][(guaranteed ? 10 : 0) + Math.min(9, Math.max(0, radiance))] = 1;
  for (let sure = 0, rest = true; rest;) {
    const fresh = new Float64Array(size);
    const won = (s, count, p) => { const next = (Math.floor(s / 20) + 1) * 20 + count; if (next >= size) sure += p; else fresh[next] += p; };
    by.forEach((row, n) => {
      const p = five(n + 1);
      for (let s = 0; s < size; s++) {
        if (!row[s]) continue;
        const x = row[s] * p, count = s % 10; row[s] -= x;
        if (s % 20 >= 10) { won(s, count, x); continue; }
        const r = RADIANCE[count], half = x * (1 - r) / 2;
        if (r) won(s, 3, x * r);
        won(s, Math.max(0, count - 2), half);
        fresh[Math.floor(s / 20) * 20 + 10 + Math.min(9, count + 3)] += half;
      }
    });
    by.pop(); by.unshift(fresh); out.push(Math.min(1, sure)); rest = by.some((row) => row.some((x) => x > 0));
  }
  out[out.length - 1] = 1;
  return out;
}
let last = { key: '', curve: [] }; // a slider asks for the same curve again and again
const known = (o = {}) => { const key = JSON.stringify([o.pity, o.guaranteed, o.target, o.radiance]); if (key !== last.key) last = { key, curve: curve(o) }; return last.curve; };
/** Chance (0 to 1) to have the character with this many wishes. Options as in curve(). */
export const chance = (pulls, options) => { const c = known(options); return c[Math.min(c.length - 1, Math.max(0, Math.floor(pulls)))]; };
/** Wishes needed for a chance: 0.5 = as likely as not, 1 = certain whatever happens. */
export const wishesFor = (p, options) => { const c = known(options); return p >= 1 ? c.length - 1 : c.findIndex((x) => x >= p); };
/** Wishes needed on average. */
export const average = (options) => known(options).reduce((sum, x) => sum + 1 - x, 0);
