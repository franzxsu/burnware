// The plane lookup, how planes are moved along, and which routes are believed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { km, setGrid, bearing } from '../js/geo.js';
import { airport, doing, fits, left, loadNames, planes, route, spotAt, take } from '../js/planes.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url)));
setGrid(read('data/earth.json')); await loadNames(async (f) => read(f));

// one record as adsb.fi and adsb.lol send it (readsb's format)
const PAL = { hex: '758507', type: 'adsb_icao', flight: 'PAL730  ', r: 'RP-C7777', t: 'B77W', desc: 'BOEING 777-300ER', alt_baro: 5300, alt_geom: 5550, gs: 269.2, track: 251.3, track_rate: 0.03, geom_rate: 1984, baro_rate: 2048, squawk: '4521', category: 'A5', lat: 14.4721, lon: 120.8912, seen_pos: 0.8, seen: 0.2 };
let calls = [], answer;
globalThis.fetch = async (u, o) => { calls.push([String(u), o]); return answer(String(u)); };
const ok = (d, h) => new Response(JSON.stringify(d), { headers: { 'content-type': 'application/json', ...h } });
const ask = async (mod, q = 'lat=14.4512&lon=120.9876', h = {}) => { const r = await mod.GET(new Request(`https://x/api/planes?${q}`, { headers: h })); return [r.status, await r.json(), r.headers]; };
let n = 0; const fresh = () => import(`../../api/planes.mjs?${n++}`);

test('lookup: rounds the place, keeps only what is needed', async () => {
  const m = await fresh(); calls = []; answer = () => ok({ ac: [PAL, { hex: 'abc' }, { ...PAL, hex: '~aa1122', seen_pos: 99 }], msg: 'No error', now: 1772178678001, total: 2 });
  const [s, d, h] = await ask(m);
  assert.equal(s, 200); assert.match(calls[0][0], /adsb\.fi\/api\/v3\/lat\/14\.5\/lon\/121\.0\/dist\/60$/); assert.match(calls[0][1].headers['user-agent'], /Sky/);
  assert.equal(d.from, 'adsb.fi'); assert.equal(d.planes.length, 1); assert.equal(d.now, 1772178678001);
  assert.deepEqual(d.planes[0], { h: '758507', f: 'PAL730', r: 'RP-C7777', t: 'B77W', d: 'BOEING 777-300ER', la: 14.4721, lo: 120.8912, s: 0.8, ab: 5300, ag: 5550, v: 269, k: 251.3, w: 0.03, c: 1984, y: 'A5' });
  assert.match(h.get('cache-control'), /s-maxage=3/);
});
test('a crew that typed no flight number', async () => {
  const m = await fresh(); answer = () => ok({ ac: [{ ...PAL, flight: '@@@@@@@@', r: 'JA463A' }], now: 1e12 }); const [, d] = await ask(m); assert.equal(d.planes[0].f, undefined);
  planes.clear(); take({ now: 1000e3, planes: [small({ f: '@@@@@@@@', r: 'JA463A' })] }, 1000e3); assert.equal(planes.get('aa0001').title, 'JA463A');
});
test('lookup: understands the other shape and seconds', async () => { const m = await fresh(); answer = () => ok({ now: 1788718684.5, aircraft: [PAL], ptime: 1 }); const [, d] = await ask(m); assert.equal(d.now, 1788718684500); assert.equal(d.planes.length, 1); });
test('lookup: asks the second network when the first is busy, and gives the first a rest', async () => {
  const m = await fresh(); calls = []; answer = (u) => (u.includes('adsb.fi') ? new Response('', { status: 429, headers: { 'retry-after': '60' } }) : ok({ ac: [PAL], now: Date.now() }));
  assert.equal((await ask(m))[1].from, 'adsb.lol'); assert.equal(calls.length, 2); assert.match(calls[1][0], /adsb\.lol\/v2\/point\/14\.5\/121\.0\/60$/);
  await ask(m); assert.equal(calls.length, 3, 'adsb.fi was left alone');
});
test('lookup: nobody answers', async () => {
  const m = await fresh(); answer = () => ok({ ac: [PAL], now: Date.now() }); await ask(m);
  answer = () => { throw new Error('down'); }; const [s, d] = await ask(m); assert.equal(s, 200); assert.equal(d.old, 1);
  const [s2, , h2] = await ask(m, 'lat=35.7&lon=139.7'); assert.equal(s2, 503); assert.equal(h2.get('cache-control'), 'no-store');
});
test('lookup: bad questions', async () => { const m = await fresh(); for (const q of ['', 'lat=1', 'lat=x&lon=2', 'lat=91&lon=0', 'lat=&lon=']) { const [s] = await ask(m, q); assert.ok(s === 400 || q === 'lat=&lon=', q); } assert.equal((await ask(m, 'lat=1&lon=1', { 'sec-fetch-site': 'cross-site' }))[0], 403); });
test('lookup: junk instead of JSON', async () => { const m = await fresh(); answer = () => new Response('<html>'); assert.equal((await ask(m))[0], 503); const m2 = await fresh(); answer = () => ok({ error: 'x' }); assert.equal((await ask(m2))[0], 503); });

function small(o) { return { h: 'aa0001', f: 'PAL730', r: 'RP-C7777', t: 'B77W', la: 14.4721, lo: 120.8912, s: 0, ab: 5300, ag: 5550, v: 269, k: 270, c: 0, y: 'A5', ...o }; }
test('names people know', () => {
  planes.clear(); take({ now: 1000e3, planes: [small(), small({ h: 'b', f: 'CEB5KT', t: 'A20N' }), small({ h: 'c', f: 'RPC1234', r: 'RP-C1234', t: 'C172' }), small({ h: 'd', f: undefined, r: undefined, t: 'ZZZZ', d: 'SOMETHING ODD-3' }), small({ h: 'e', f: 'SRQ0123' })] }, 1000e3);
  const g = (h) => planes.get(h);
  assert.deepEqual([g('aa0001').title, g('aa0001').line, g('aa0001').model, g('aa0001').size], ['PR 730', 'Philippine Airlines', 'Boeing 777-300ER', 'w']);
  assert.deepEqual([g('b').title, g('b').line], ['CEB5KT', 'Cebu Pacific']); assert.equal(g('c').title, 'RPC1234'); assert.equal(g('d').title, 'Unnamed plane'); assert.equal(g('d').model, 'Something Odd-3'); assert.equal(g('e').title, 'DG 123');
});
test('planes that arrive before the names are named later', async () => {
  planes.clear(); await loadNames(async () => ({})); take({ now: 1000e3, planes: [small()] }, 1000e3); assert.equal(planes.get('aa0001').title, 'PAL730');
  await loadNames(async (f) => read(f)); assert.equal(planes.get('aa0001').title, 'PR 730'); assert.equal(planes.get('aa0001').code, 'PAL');
});
test('a plane keeps moving between updates, straight and in a turn', () => {
  planes.clear(); take({ now: 1000e3, planes: [small({ k: 90, v: 480 })] }, 1000e3); const p = planes.get('aa0001'), a = spotAt(p, 1010e3);
  assert.ok(Math.abs(km(p.lat, p.lon, a.lat, a.lon) - 2.469) < 0.01); assert.ok(Math.abs(bearing(p.lat, p.lon, a.lat, a.lon) - 90) < 0.1);
  Object.assign(p, { w: 3 }); const b = spotAt(p, 1010e3); // 30 degrees around in 10 s
  assert.ok(Math.abs(bearing(p.lat, p.lon, b.lat, b.lon) - 105) < 0.3);
});
test('no jump when a new position differs a little', () => {
  planes.clear(); take({ now: 1000e3, planes: [small({ k: 90, v: 480 })] }, 1000e3); const p = planes.get('aa0001'), was = spotAt(p, 1005e3);
  take({ now: 1005e3, planes: [small({ k: 90, v: 480, la: 14.475, lo: 120.905 })] }, 1005e3); const is = spotAt(p, 1005e3), later = spotAt(p, 1008e3);
  assert.ok(km(was.lat, was.lon, is.lat, is.lon) < 0.002, 'still where it was'); assert.ok(km(later.lat, later.lon, 14.475, 120.905 + 3 * 480 * 0.514444 / 111320 / Math.cos(14.475 * Math.PI / 180)) < 0.02, 'then where it should be');
});
test('planes that stopped reporting go away', () => { planes.clear(); take({ now: 1000e3, planes: [small()] }, 1000e3); take({ now: 1050e3, planes: [] }, 1050e3); assert.equal(planes.size, 0); });
test('routes: believed only when the plane is on the way', async () => {
  const mnl = airport('RPLL'), bkk = airport('VTBS'), cgy = airport('RPMD'); assert.equal(mnl.city, 'Manila'); assert.equal(cgy.city, 'Davao');
  assert.equal(fits({ lat: 14.47, lon: 120.89, k: 251 }, [mnl, bkk]).to.city, 'Bangkok');
  assert.equal(fits({ lat: 14.47, lon: 120.89, k: 251 }, [airport('RJTT'), airport('RKSI')]), null);
  assert.equal(fits({ lat: 14, lon: 110, k: 80 }, [mnl, bkk]), null, 'halfway but flying back');
  assert.equal(fits({ lat: 14, lon: 110, k: 80 }, [mnl, bkk, mnl]).to.city, 'Manila', 'the leg home');
});
test('routes: found in the airline’s list, also when it is split', async () => {
  planes.clear(); take({ now: 1000e3, planes: [small(), small({ h: 'fr', f: 'AFR166', la: 13.7, lo: 100.7 }), small({ h: 'no', f: 'PAL9999' })] }, 1000e3);
  answer = (u) => (u.includes('jsdelivr') ? new Response('', { status: 500 }) : u.endsWith('/P/PAL-all.csv') ? new Response('\ufeffCallsign,Code,Number,AirlineCode,AirportCodes\nPAL730,PAL,730,PAL,RPLL-VTBS\n') : u.endsWith('/A/AFR-1.csv') ? new Response('Callsign,Code,Number,AirlineCode,AirportCodes\r\nAFR166,AFR,166,AFR,LFPG-VTBS\r\n') : new Response('', { status: 404 }));
  const p = planes.get('aa0001'); await route(p); assert.equal(`${p.route.from.city} ${p.route.to.city}`, 'Manila Bangkok'); assert.ok(left(p) > 2100 && left(p) < 2300);
  assert.equal((await route(planes.get('fr'))).to.city, 'Bangkok'); assert.equal(await route(planes.get('no')), null);
  p.c = 10; assert.equal(doing(p), 'taking off'); p.c = 0; assert.equal(doing(p), '');
});
