// Run with: node --test genshin/tests/today.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as day from '../js/today/day.js';
import * as gifts from '../server/codes.mjs';
import * as board from '../server/news.mjs';

const read = (file) => JSON.parse(fs.readFileSync(new URL(file, import.meta.url), 'utf8'));
const CODES = read('./fixtures/today-codes.json'), NEWS = read('./fixtures/today-news.json');
const utc = (text) => Date.parse(`${text}Z`), iso = (ms) => (ms === null ? null : new Date(ms).toISOString().slice(0, 16));
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, near = (a, b, by) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

test('the game day starts at 04:00 on each server', () => {
  for (const [server, reset] of [['asia', '2026-12-24T20:00'], ['tw', '2026-12-24T20:00'], ['europe', '2026-12-25T03:00'], ['america', '2026-12-25T09:00']]) {
    const t = utc(reset);
    assert.deepEqual([day.clock(t - 1, server).day, day.clock(t - 1, server).weekday, day.clock(t, server).day, day.clock(t, server).weekday], [24, 4, 25, 5], server);
    assert.equal(day.resets(t - 1, server).day.until, t); assert.equal(day.resets(t, server).day.from, t);
  }
  assert.equal(day.clock(utc('2026-12-24T18:30'), 'asia').hour, 2);
});

test('week, month and Abyss, also at the ends of months and years', () => {
  const at = (text) => Object.fromEntries(Object.entries(day.resets(utc(text), 'asia')).map(([k, p]) => [k, `${iso(p.from)} ${iso(p.until)}`]));
  // Monday 03:59 still belongs to the week before
  assert.equal(at('2026-12-27T19:59').week, '2026-12-20T20:00 2026-12-27T20:00'); assert.equal(at('2026-12-27T20:00').week, '2026-12-27T20:00 2027-01-03T20:00');
  assert.equal(at('2026-12-31T19:59').month, '2026-11-30T20:00 2026-12-31T20:00'); assert.equal(at('2026-12-31T20:00').month, '2026-12-31T20:00 2027-01-31T20:00');
  assert.equal(at('2026-12-15T19:59').abyss, '2026-11-15T20:00 2026-12-15T20:00'); assert.equal(at('2026-12-15T20:00').abyss, '2026-12-15T20:00 2027-01-15T20:00');
  assert.equal(at('2027-01-15T19:59').abyss, '2026-12-15T20:00 2027-01-15T20:00');
  assert.equal(at('2028-02-28T21:00').day, '2028-02-28T20:00 2028-02-29T20:00'); // 29 February
});

test('the time zone of the phone and its summer time change nothing', () => {
  const before = process.env.TZ, times = ['2026-03-08T06:59', '2026-03-08T07:01', '2026-03-29T00:59', '2026-03-29T01:01', '2026-10-25T01:30', '2026-11-01T06:30', '2026-12-31T20:00'].map(utc);
  const all = () => JSON.stringify(times.map((t) => Object.keys(day.SERVERS).map((s) => [day.clock(t, s), day.resets(t, s), day.endgame(t, s), day.tasks(t, s)])));
  const seen = new Set(['Asia/Manila', 'America/New_York', 'Europe/Berlin', 'Australia/Lord_Howe', 'UTC'].map((zone) => { process.env.TZ = zone; return all(); }));
  if (before === undefined) delete process.env.TZ; else process.env.TZ = before;
  assert.equal(seen.size, 1);
});

test('versions take 42 days and fit all updates since 6.0', () => {
  for (const d of ['2025-09-10', '2025-12-03', '2026-02-25', '2026-07-01', '2026-08-12', '2026-11-04', '2026-12-16', '2027-01-27']) {
    const start = utc(`${d}T06:00`) - 8 * HOUR; assert.equal(day.version(start).from, start, d); assert.equal(day.version(start - 1).until, start, d);
  }
});

test('the big fights run as in the official calendar', () => {
  const { fights } = board.fromCalendar(NEWS.calendar, 'asia'), mine = day.endgame(utc('2026-10-15T06:00'), 'asia');
  for (const id of ['abyss', 'theater', 'onslaught']) {
    const real = fights.find((f) => f.id === id), own = mine.find((f) => f.id === id);
    assert.equal(iso(own.from), iso(real.from), id); near(own.until, real.until, 1000); assert.equal(own.primos, real.primos, id); assert.equal(own.open, true);
  }
  const on = (text, server = 'asia') => { const { from, until, outbreak, open } = day.endgame(utc(text), server)[2]; return [iso(from), iso(until), iso(outbreak), open]; };
  assert.deepEqual(on('2026-11-20T00:00'), ['2026-11-11T02:00', '2026-12-14T20:00', '2026-11-20T20:00', true]); // the notice for 7.2
  assert.deepEqual(on('2026-12-24T18:00'), ['2026-12-23T02:00', '2027-01-25T20:00', '2027-01-01T20:00', true]);
  assert.deepEqual(on('2026-12-14T20:00').slice(0, 1).concat(on('2026-12-14T20:00')[3]), ['2026-12-23T02:00', false]); // closed: the next one
  assert.equal(on('2026-12-24T18:00', 'america')[0], '2026-12-23T15:00');
});

test('a tick counts until the thing starts again', () => {
  const now = utc('2026-12-24T19:00'), get = (t, done) => Object.fromEntries(day.tasks(t, 'asia', done).map((x) => [x.id, x.done]));
  const done = { commissions: now, bosses: now, shop: now, abyss: now, transformer: now };
  assert.deepEqual(['commissions', 'bosses', 'shop', 'abyss', 'transformer', 'pass'].map((k) => get(now, done)[k]), [true, true, true, true, true, false]);
  assert.deepEqual(['commissions', 'bosses', 'shop', 'abyss'].map((k) => get(now + HOUR, done)[k]), [false, true, true, true]);
  assert.deepEqual(['bosses', 'shop', 'abyss'].map((k) => get(utc('2026-12-31T20:00'), done)[k]), [false, false, true]);
  assert.equal(get(now + 166 * HOUR - 1, done).transformer, true); assert.equal(get(now + 166 * HOUR, done).transformer, false);
  assert.equal(day.tasks(utc('2026-12-20T00:00')).some((t) => t.id === 'onslaught'), false); // not open yet
});

test('resin', () => {
  const at = utc('2026-12-24T10:00'), r = (value, minutes) => day.resin({ value, at }, at + minutes * MIN);
  assert.deepEqual(r(120, 0), { value: 120, fullAt: at + 640 * MIN, wasted: 0, minutesToNext: 8 });
  assert.deepEqual([r(120, 7.5).value, r(120, 7.5).minutesToNext, r(120, 8).value, r(120, 639.9).value], [120, 1, 121, 199]);
  assert.deepEqual([r(120, 640).value, r(120, 640).minutesToNext, r(120, 640 + 80).wasted, r(120, 640 + 79).wasted], [200, null, 10, 9]);
  assert.deepEqual([r(260, 100).value, r(260, 100).minutesToNext, r(260, 100).fullAt], [260, null, at]); // refilled above the cap: nothing grows
  assert.equal(day.resin({ value: 50, at }, at - HOUR).value, 50); // the clock of the phone was put back
  assert.deepEqual([40, 60, 160, 200].map((n) => (day.when({ value: 50, at }, n) - at) / MIN), [0, 80, 880, 1200]); assert.equal(day.when({ value: 50, at }, 220), null);
  const used = day.change({ value: 100, at }, -40, at + 13 * MIN); // 101, five minutes into the next one
  assert.deepEqual([used.value, day.resin(used, at + 16 * MIN).value], [61, 62]);
  assert.deepEqual(day.change({ value: 200, at }, -20, at + HOUR), { value: 180, at: at + HOUR });
  assert.deepEqual([day.condensed(200), day.condensed(200, 4), day.condensed(59), day.condensed(400)], [3, 1, 0, 5]);
});

test('reminders are short sentences, the most urgent first', () => {
  assert.deepEqual([30 * MIN, 130 * MIN, 2 * HOUR, 27 * HOUR, 72 * HOUR, 0].map(day.left), ['30 min', '2 h 10 min', '2 h', '1 day 3 h', '3 days', '0 min']);
  const now = utc('2026-12-31T18:00'), text = (o) => day.reminders(now, 'asia', o).map((x) => x.text);
  const done = { commissions: now, checkin: now, theater: now };
  assert.deepEqual(text({ resin: { value: 190, at: now }, done }), ["Resin is full in 1 h 20 min.", "Paimon's Bargains: 2 h left."]);
  assert.deepEqual(text({ resin: { value: 200, at: now - HOUR }, done: { ...done, shop: now } }), ['Resin is full, 7 lost so far.']);
  assert.ok(text({}).includes('Imaginarium Theater: 2 h left.')); assert.ok(text({}).includes('Daily commissions: 2 h left.'));
  assert.deepEqual(text({ done: { ...done, shop: now, transformer: now - 8 * DAY } }), ['The Parametric Transformer is ready.']);
});

const book = (family, days, domain, stars, name) => [name + family, { kind: 'book', family, days, domain, stars }];
const three = (family, days, domain) => [[2, 'TeachingsOf'], [3, 'GuideTo'], [4, 'PhilosophiesOf']].map(([s, n]) => book(family, days, domain, s, n));
const DATA = {
  characters: { version: '7.3', list: { Furina: { mats: { book: 'TeachingsOfJustice' } }, Charlotte: { mats: { book: 'TeachingsOfJustice' } }, Fischl: { mats: { book: 'TeachingsOfBallad' } }, Varesa: { mats: { book: 'TeachingsOfConflict' } }, TravelerAnemo: { mats: { book: ['TeachingsOfFreedom', 'TeachingsOfBallad'] } } } },
  weapons: { version: '7.3', list: { FavoniusSword: { stars: 4, mats: { weaponDomain: 'TileOfDecarabiansTower' } } } },
  materials: { version: '7.3', list: Object.fromEntries([...three('Justice', [2, 5, 0], 'Pale Forgotten Glory'), ...three('Order', [3, 6, 0], 'Pale Forgotten Glory'), ...three('Ballad', [3, 6, 0], 'Forsaken Rift'), ...three('Freedom', [1, 4, 0], 'Forsaken Rift'), ...three('Conflict', [3, 6, 0], 'Blazing Ruins'),
    ...[['TileOfDecarabiansTower', 2], ['DebrisOfDecarabiansCity', 3], ['FragmentOfDecarabiansEpic', 4], ['ScatteredPieceOfDecarabiansDream', 5]].map(([k, stars]) => [k, { kind: 'weaponDomain', family: 'Decarabian', days: [1, 4, 0], domain: 'Cecilia Garden', stars }]), ['MysticFlower', { kind: 'local', stars: 1 }]]) },
};
test('what is open today, for his characters first', () => {
  const team = [{ key: 'Fischl', talents: { auto: 1, skill: 9, burst: 9 } }, { key: 'Furina', talents: { auto: 1, skill: 8, burst: 6 }, weapon: { key: 'FavoniusSword', ascension: 4 } }, { key: 'Charlotte', talents: { auto: 1, skill: 9, burst: 9 } }, { key: 'TravelerAnemo', talents: { auto: 6, skill: 9, burst: 9 } }];
  const tuesday = day.open(2, DATA, team); assert.equal(tuesday.length, 1);
  assert.deepEqual({ ...tuesday[0] }, { domain: 'Pale Forgotten Glory', region: null, kind: 'book', family: 'Justice', materials: ['TeachingsOfJustice', 'GuideToJustice', 'PhilosophiesOfJustice'], for: ['Furina', 'Charlotte'], need: [{ key: 'Furina', what: 'talents', pieces: { PhilosophiesOfJustice: 12 + 4 + 6 + 12 } }] });
  const thursday = day.open(4, DATA, team).find((g) => g.kind === 'weaponDomain');
  assert.deepEqual(thursday.need, [{ key: 'Furina', what: 'weapon', pieces: { FragmentOfDecarabiansEpic: 6, ScatteredPieceOfDecarabiansDream: 4 } }]);
  const wednesday = day.open(3, DATA, team); assert.deepEqual(wednesday.map((g) => g.family), ['Ballad', 'Order', 'Conflict']);
  assert.deepEqual([wednesday[0].for, wednesday[0].need.map((n) => n.key)], [['Fischl', 'TravelerAnemo'], ['TravelerAnemo']]);
  assert.equal(day.open(0, DATA, team).length, 6); assert.equal(day.open(0, DATA)[0].for.length, 0);
  // His own goal for a character goes first
  assert.deepEqual(day.open(2, DATA, [{ key: 'Furina', talents: { auto: 1, skill: 6, burst: 6 }, goal: { auto: 1, skill: 8, burst: 6 } }])[0].need[0].pieces, { PhilosophiesOfJustice: 10 });
  assert.deepEqual([day.opensIn([2, 5, 0], 2), day.opensIn([2, 5, 0], 3), day.opensIn([1, 4, 0], 6)], [0, 2, 1]);
});

const REAL = ['characters', 'weapons', 'materials'].map((n) => new URL(`../data/${n}.json`, import.meta.url));
test('the real game data has every family on its day', { skip: !REAL.every((u) => fs.existsSync(u)) }, () => {
  const [characters, weapons, materials] = REAL.map((u) => JSON.parse(fs.readFileSync(u))), data = { characters, weapons, materials };
  const roster = Object.keys(characters.list).map((key) => ({ key, talents: { auto: 1, skill: 1, burst: 1 } }));
  for (const d of [1, 2, 3, 4, 5, 6]) {
    const all = day.open(d, data, roster), sunday = day.open(0, data, roster).length;
    for (const kind of ['book', 'weaponDomain']) { const of = all.filter((g) => g.kind === kind); assert.equal(of.length, new Set(of.map((g) => g.domain)).size, 'one family per domain'); }
    assert.equal(all.length * 3, sunday); assert.ok(all.every((g) => g.materials.length === (g.kind === 'book' ? 3 : 4)));
  }
  assert.deepEqual(day.open(2, data, [{ key: 'Furina' }])[0].for, ['Furina']);
  assert.equal(new Set(day.open(0, data, roster).flatMap((g) => g.for)).size, roster.length); // nobody is forgotten
});

test('Primogems until a day', () => {
  const now = utc('2026-12-24T18:00'), until = utc('2027-01-05T09:59'), get = (o) => Object.fromEntries(day.primos(now, { until, ...o }).parts.map((p) => [p.id, [p.times, p.low, p.high, p.wishes]]));
  const plain = get({}); // 24 December (still going on) to 5 January: 13 game days; 4 January is a check-in day
  assert.deepEqual([plain.commissions, plain.checkin, plain.welkin, plain.abyss, plain.shop], [[13, 780, 780, 0], [1, 20, 20, 0], undefined, undefined, undefined]);
  assert.deepEqual(get({ done: { commissions: now } }).commissions, [12, 720, 720, 0]); assert.deepEqual(get({ welkin: true }).welkin, [13, 1170, 1170, 0]);
  const fights = get({ abyss: 600, theater: true, onslaught: 9999 }); // Theater: December's and January's; more than everything isn't possible
  assert.deepEqual([fights.abyss, fights.theater, fights.onslaught], [[1, 600, 600, 0], [2, 2000, 2000, 0], [1, 450, 450, 0]]);
  assert.deepEqual(get({ theater: true, done: { theater: now } }).theater, [1, 1000, 1000, 0]);
  assert.deepEqual([get({ stardust: 200 }).shop, get({ stardust: 5000 }).shop], [[2, 0, 0, 2], [2, 0, 0, 10]]);
  // Known events count exactly, others as a range; events without an amount are no help
  const events = [{ primos: 420, from: utc('2026-12-18T02:00'), until: utc('2026-12-27T20:00') }, { primos: 920, from: utc('2026-12-31T02:00'), until: utc('2027-01-17T20:00') }, { primos: 420, from: utc('2027-01-08T02:00'), until: utc('2027-01-17T20:00') }];
  assert.deepEqual(get({ events }).events, [1, 1340, 1340, 0]); assert.ok(plain.events[1] < plain.events[2]); assert.deepEqual(get({ events: [{ primos: null, from: null, until: null }] }).events, plain.events);
  // The next update is on 27 January: 600, new quests as "maybe"; its preview show with 300 in codes is before
  const far = day.primos(now, { until: utc('2027-01-28T00:00'), have: 1000, fates: 7 }), part = (id) => far.parts.find((p) => p.id === id);
  assert.deepEqual([part('update').low, part('codes').low, part('story').low, part('story').high], [600, 300, 0, 1030]);
  assert.equal(far.low, far.parts.reduce((a, p) => a + p.low, 0)); assert.deepEqual(far.pulls, { low: Math.floor((1000 + far.low) / 160) + 7, high: Math.floor((1000 + far.high) / 160) + 7 });
  assert.deepEqual(day.primos(now, { until: now - DAY, have: 330, fates: 2 }).pulls, { low: 4, high: 4 });
});

test('the chances agree with the published numbers', () => {
  // GGanalysis: 62.30 wishes for a 5-star, 93.45 for the featured character, 636.04 for seven copies. 1 / 62.30 is the published 1.6 %.
  near(day.average({ guaranteed: true }), 62.30, 0.005); near(day.average({}), 93.45, 0.005); near(day.average({ target: 7 }), 636.04, 0.005);
  assert.deepEqual([day.wishesFor(1, {}), day.wishesFor(1, { guaranteed: true }), day.wishesFor(1, { pity: 40 }), day.wishesFor(1, { radiance: 9 })], [180, 90, 140, 90]);
  near(day.chance(1, {}), 0.003, 1e-12); near(day.chance(1, { guaranteed: true }), 0.006, 1e-12); near(day.chance(73, { guaranteed: true }), 1 - 0.994 ** 73, 1e-12);
  near(day.chance(1, { pity: 73, guaranteed: true }), 0.066, 1e-12); near(day.chance(1, { pity: 89 }), 0.5, 1e-12); near(day.chance(90, {}), 0.5939, 1e-4);
  assert.deepEqual([day.chance(0, {}), day.chance(-5, {}), day.chance(180, {}), day.chance(9999, {})], [0, 0, 1, 1]);
  const c = day.curve({ target: 2 }); assert.ok(c.every((x, i) => !i || x >= c[i - 1])); assert.equal(day.wishesFor(0.5, {}), 80);
  // Capturing Radiance: long run 55.27 % of the 50:50s are won (published: 55 %). Seven copies need fewer wishes than without it: 93.45 * 7.
  assert.ok(day.average({ target: 7 }) < 7 * day.average({}) - 15);
});

/** Pretends to be the internet. */
const web = (answers, asked = []) => async (url) => { asked.push(String(url)); const hit = Object.entries(answers).find(([part]) => String(url).includes(part))?.[1]; if (hit === undefined) throw new Error('down'); return hit instanceof Response ? hit.clone() : Response.json(hit); };
const LISTS = { 'hoyo-codes.seria.moe': CODES.checked, 'ennead.cc/mihoyo/genshin/codes': CODES.listed, 'fandom.com': CODES.wiki, 'promocodes.json': CODES.copy };
const only = (...keys) => Object.fromEntries(Object.entries(LISTS).filter(([k]) => keys.some((x) => k.includes(x)))), NOW = utc('2026-12-24T18:00');
const askCodes = (answers, q = '') => gifts.codes(new URLSearchParams(q), web(answers), NOW);

test('codes: four lists become one', async () => {
  const { status, body, cache } = await askCodes(LISTS), by = Object.fromEntries(body.codes.map((c) => [c.code, c]));
  assert.equal(status, 200); assert.match(cache, /s-maxage=1800/); assert.deepEqual(body.from, ['checked', 'listed', 'wiki', 'copy']);
  assert.deepEqual(by.TSARITSASCALLTOARMS, { code: 'TSARITSASCALLTOARMS', rewards: [{ name: 'Primogem', n: 40 }, { name: 'Mora', n: 20000 }, { name: "Hero's Wit", n: 3 }], added: '2026-12-16', until: null, only: null, group: null, primos: 40, sure: true });
  assert.deepEqual([by.GENSHINGIFT.primos, by.GENSHINGIFT.added], [50, '2020-09-28']);
  assert.deepEqual([by.GS73XOQOTQ.group, by.GS73XIABBB.group, by.GS73XOQOTQ.sure], ['GS73XIABBB', 'GS73XIABBB', false]); // only one of them can be used
  for (const gone of ['PJ2KEBRAYSRM', 'HOUROFRUIN', 'YUANSHEN', 'CODE']) assert.equal(by[gone], undefined, gone); // ended, ended, only in China, the wiki's instructions
  assert.ok(body.codes.findIndex((c) => !c.sure) > body.codes.findLastIndex((c) => c.sure)); // sure ones first
  const known = JSON.stringify(CODES).toUpperCase(); assert.ok(body.codes.every((c) => known.includes(c.code))); assert.equal(body.link + 'X', 'https://genshin.hoyoverse.com/en/gift?code=X');
});

test('codes: when lists are down or strange', async () => {
  for (const one of Object.keys(LISTS)) { const { status, body, cache } = await askCodes(only(one)); assert.equal(status, 200, one); assert.ok(body.codes.length > 0, one); assert.match(cache, /s-maxage=300/); }
  const alone = (await askCodes(only('promocodes'))).body.codes.find((c) => c.code === 'TSARITSASCALLTOARMS'); // its typo, 20000 Hero's Wit, is not passed on
  assert.deepEqual(alone.rewards.map((r) => r.n), [40, 20000, null]);
  const two = (await askCodes(only('ennead', 'fandom'))).body.codes; // nobody tried them in the game: sure if both lists have it
  assert.equal(two.find((c) => c.code === 'QYJWFB784MFL').sure, true); assert.equal(two.find((c) => c.code === 'THEWORLDSHELOVES').sure, false);
  const odd = await askCodes({ ...LISTS, 'hoyo-codes.seria.moe': { detail: 'changed' }, 'fandom.com': new Response('<html>', { status: 403 }) }); assert.deepEqual(odd.body.from, ['listed', 'copy']);
  const none = await askCodes({}); assert.deepEqual([none.status, none.cache, typeof none.body.error], [503, 'no-store', 'string']);
});

test('codes: ends, regions and amounts', () => {
  const wiki = (rows) => gifts.fromWiki({ parse: { wikitext: { '*': rows } } });
  const got = { wiki: wiki('{{Code Row|OLDCODE1|G|Primogem*60|2026-12-01|2026-12-24 17:00}}{{Code Row|TILLNEWYEAR|A|Primogem*60|2026-12-20|2026-12-31}}{{Code Row|ASIAONLY|SEA|Mora*10000|2026-12-20|unknown}}{{Code Row|ENDED123|G|Mora*1|2026-12-01|expired}}') };
  assert.deepEqual(gifts.merge(got, NOW).map((c) => [c.code, iso(c.until), c.only]), [['ASIAONLY', null, ['asia']], ['TILLNEWYEAR', '2026-12-31T23:59', null]]);
  assert.deepEqual(gifts.merge(got, NOW, 'europe').map((c) => c.code), ['TILLNEWYEAR']); assert.equal(gifts.merge(got, NOW, 'asia').length, 2);
  const same = [{ name: 'Primogem', n: 60 }, { name: 'Mora', n: 50000 }, { name: "Adventurer's Experience", n: 5 }];
  for (const s of ["60 Primogems, 50,000 Mora, 5 Adventurer's Exp", "Primogem*60;Mora*50000;Adventurer's Experience*5", "x60 Primogems, x50 000 Mora and x5 Adventurer's Exp.", ['Primogem ×60', 'Mora ×50000', "Adventurer's EXP ×5"], "Primogems x60, Mora x50,000 & Adventurer's Experience x5"]) assert.deepEqual(gifts.rewardsOf(s), same, String(s));
  assert.deepEqual([gifts.rewardsOf(''), gifts.rewardsOf('Mystery gift')], [[], [{ name: 'Mystery gift', n: null }]]);
});

const BOARD = { getAnnList: NEWS.list, getAnnContent: NEWS.contents }, ROBOT = { 'banner-data.json': NEWS.robot }, CALENDAR = { 'genshin/calendar': NEWS.calendar };
const askNews = (answers, now = NOW, q = '', asked) => board.news(new URLSearchParams(q), web(answers, asked), now);

test('news: the calendar as it came on 15 October 2026', async () => {
  const { status, body, cache } = await askNews({ ...CALENDAR }, utc('2026-10-15T06:00')); assert.equal(status, 200); assert.match(cache, /s-maxage=3600/);
  assert.equal(body.version, '7.1'); assert.deepEqual(body.banners.map((b) => [b.kind, b.five.map((x) => x.name).join('/'), iso(b.until)]), [['character', 'Skirk', '2026-11-03T06:59'], ['character', 'Escoffier', '2026-11-03T06:59'], ['weapon', 'Azurelight/Symphonist of Scents', '2026-11-03T06:59']]);
  const events = Object.fromEntries(body.events.map((e) => [e.name, e])); assert.deepEqual([events['Predictive Victory Dynamics'].primos, iso(events['Predictive Victory Dynamics'].until)], [420, '2026-10-23T01:59']);
  assert.deepEqual([events['Overflowing Favor'].until, events['Overflowing Favor'].double], [null, true]); assert.equal(events['Stygian Onslaught'], undefined); // that one is a fight
  assert.deepEqual(body.fights.map((f) => [f.id, f.primos]), [['theater', 1000], ['abyss', 800], ['onslaught', 450]]);
  assert.deepEqual((await askNews(CALENDAR, utc('2026-10-24T00:00'))).body.events.some((e) => e.name === 'Predictive Victory Dynamics'), false); // over
});

test('news: other servers have their own clock, a new version comes for all at once', () => {
  const find = (server) => { const c = board.fromCalendar(NEWS.calendar, server); return [c.fights[0].from, c.banners[0].until, c.events.find((e) => e.name.startsWith('The Forge')).from].map(iso); };
  assert.deepEqual(find('asia'), ['2026-09-30T20:00', '2026-11-03T06:59', '2026-09-22T23:00']); assert.deepEqual(find('tw'), find('asia'));
  assert.deepEqual(find('america'), ['2026-10-01T09:00', '2026-11-03T19:59', '2026-09-22T23:00']); assert.deepEqual(find('europe'), ['2026-10-01T03:00', '2026-11-03T13:59', '2026-09-22T23:00']);
  // Should the calendar come from an American account one day, the Theater's start gives it away
  const moved = structuredClone(NEWS.calendar); for (const x of [...moved.challenges, ...moved.banners]) { x.start_time += 13 * 3600; x.end_time += 13 * 3600; }
  assert.equal(iso(board.fromCalendar(moved, 'asia').banners[0].until), '2026-11-03T06:59');
});

test("news: the game's own notices and the robot step in", async () => {
  const asked = [], { body, cache } = await askNews({ ...BOARD, ...ROBOT }, NOW, 'server=america', asked); assert.match(cache, /s-maxage=600/); assert.deepEqual(body.from, ['notices', 'robot']); assert.ok(asked.some((u) => u.includes('region=os_usa')));
  assert.deepEqual(body.banners.map((b) => [b.kind, b.title, b.version, b.five.map((x) => x.name).join('/'), b.four.length, iso(b.from), iso(b.until)]), [
    ['character', 'Darkest Night Turns to Dawn', '7.3', 'Anastasya', 3, '2026-12-15T22:00', '2027-01-05T22:59'], ['weapon', 'Epitome Invocation', '7.3', 'Silverdawn/Torrents of Spring', 5, '2026-12-15T22:00', '2027-01-05T22:59']]);
  assert.deepEqual(body.events.map((e) => [e.name, e.double, iso(e.from)]), [['Ley Line Overflow', true, '2026-12-28T09:00']]); // no shop offers
  assert.deepEqual(body.fights.map((f) => [f.id, iso(f.until)]), [['onslaught', '2027-01-26T08:59']]);
  const alone = (await askNews(ROBOT)).body; assert.deepEqual(alone.banners.map((b) => [b.title, b.five.map((x) => x.id).join(), iso(b.until)]), [['Darkest Night Turns to Dawn', '10000149', '2027-01-05T09:59'], ["In the Pale Star's Service", '10000147', '2027-01-05T09:59'], ['Epitome Invocation', '15517,12517', '2027-01-05T09:59']]);
  assert.deepEqual((await askNews(ROBOT, utc('2027-01-06T00:00'))).body.banners, []); // over, and nothing is made up
  assert.equal((await askNews({})).status, 503); assert.equal((await askNews({ 'genshin/calendar': { status: 'Internal Server Error', error_code: 3001 } })).status, 503);
});

test('news: a notice tells when an event starts that has no times in the calendar yet', () => {
  const calendar = { banners: [], events: [{ name: 'Ley Line Overflow', primos: 0, double: true, from: null, until: null }], fights: [] };
  const { events } = board.merge({ calendar, notices: board.fromNotices(NEWS.list, NEWS.contents, 'asia') }, NOW); assert.deepEqual([iso(events[0].from), iso(events[0].until)], ['2026-12-27T20:00', '2027-01-03T19:59']);
});
