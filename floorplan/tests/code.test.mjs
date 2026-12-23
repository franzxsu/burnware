// The five letters: what the server keeps, what it refuses, and that a plan comes out the way it went in.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { GET, POST } from '../../api/plan.mjs';
import { plan as read } from '../js/known.js';

const at = (id, more = '') => `https://example.com/api/plan?id=${id}${more}`, ID = (c) => c.repeat(32), data = (n, v = 7) => new Uint8Array(n).fill(v);
const post = (id, body, headers = {}) => POST(new Request(at(id), { method: 'POST', body, headers })), get = (id, more, headers = {}) => GET(new Request(at(id, more), { headers }));

test('what is left can be picked up, as often as needed, and the headset hears about it', async () => {
  const id = ID('a'), body = crypto.getRandomValues(new Uint8Array(5000)); assert.deepEqual(await (await get(id, '&look=1')).json(), { there: false, taken: false });
  assert.equal((await post(id, body)).status, 200); assert.deepEqual(await (await get(id, '&look=1')).json(), { there: true, taken: false });
  const r = await get(id); assert.equal(r.status, 200); assert.deepEqual(new Uint8Array(await r.arrayBuffer()), body); assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await (await get(id, '&look=1')).json(), { there: true, taken: true }); assert.equal((await get(id)).status, 200);
});
test('nobody can put something else under a name that is taken', async () => { const id = ID('b'); await post(id, data(100)); assert.equal((await post(id, data(100, 9))).status, 409); assert.deepEqual(new Uint8Array(await (await get(id)).arrayBuffer()), data(100)); });
test('names, sizes and other websites', async () => {
  for (const id of ['', 'abc', ID('g'), `${ID('a')}0`, '../secret']) { assert.equal((await post(id, data(100))).status, 400, id); assert.equal((await get(id)).status, 400, id); }
  assert.equal((await post(ID('c'), data(3))).status, 400); assert.equal((await post(ID('c'), data(65 * 1024))).status, 413); assert.equal((await post(ID('c'), data(64 * 1024))).status, 200); assert.equal((await get(ID('d'))).status, 404);
  for (const from of ['cross-site', 'same-site']) { assert.equal((await post(ID('e'), data(100), { 'sec-fetch-site': from })).status, 403); assert.equal((await get(ID('c'), '', { 'sec-fetch-site': from })).status, 403); } assert.equal((await get(ID('c'), '', { 'sec-fetch-site': 'same-origin' })).status, 200);
});
test('gone after a quarter of an hour, and never more than a few hundred at a time', async () => {
  const real = Date.now; try { const id = ID('f'); await post(id, data(100)); Date.now = () => real() + 14 * 6e4; assert.equal((await get(id)).status, 200); Date.now = () => real() + 16 * 6e4; assert.equal((await get(id)).status, 404); } finally { Date.now = real; }
  const hex = (n) => n.toString(16).padStart(32, '0'); for (let i = 0; i < 500; i++) await post(hex(i), data(40)); let there = 0; for (let i = 0; i < 500; i++) there += (await (await get(hex(i), '&look=1')).json()).there; assert.ok(there <= 400 && there > 300, `${there}`);
});
test('the shared cache of the host is used where there is one, and its trouble is nobody’s trouble', async () => {
  const key = Symbol.for('@vercel/request-context'), kept = new Map(), calls = []; try {
    globalThis[key] = { get: () => ({ cache: { get: async (k) => kept.get(k) ?? null, set: async (k, v, o) => { calls.push(o.ttl); kept.set(k, v); } } }) }; const id = ID('1'); await post(id, data(100)); assert.equal(kept.size, 1); assert.deepEqual(calls, [900]); assert.equal(typeof [...kept.values()][0], 'string');
    globalThis[key] = { get: () => ({ cache: { get: async () => { throw new Error('down'); }, set: async () => { throw new Error('down'); } } }) }; const two = ID('2'); assert.equal((await post(two, data(100))).status, 200); assert.equal((await get(two)).status, 200);
  } finally { delete globalThis[key]; }
});
test('a scanned plan stays small enough, even a whole house', async () => {
  const S = JSON.parse(readFileSync(new URL('./scans.json', import.meta.url))), all = Object.values(S).map((s) => read(s.flats, s.boxes)), json = JSON.stringify(all.flatMap((r) => [...r.rooms, ...r.things])); assert.ok(json.length * 4 < 64 * 1024 * 3, 'twenty rooms, before squeezing');
});
