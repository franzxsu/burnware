// Gets the data, and keeps it on the phone. What was loaded once is there again without internet.
import { heights } from './files.js';
import { Maps } from './boil.js';

const BOX = 'landmarks-data-1', MOST = 700, DAY = 864e5;
const LAND = ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/', 'https://elevation-tiles-prod-eu.s3.eu-central-1.amazonaws.com/terrarium/', '/api/land?land='];
const box = () => (globalThis.caches ? caches.open(BOX).catch(() => null) : Promise.resolve(null));
export const talk = { bytes: 0, asked: 0, failed: {}, from: {} }; // for "Copy readings" in the settings
const note = (k, e) => { talk.failed[k] = String(e?.message ?? e).slice(0, 90); };

/** `fetch` with a limit on how long it may take. */
export const ask = (url, { range, ms = 15e3, signal } = {}) => { talk.asked++; const stop = AbortSignal.timeout(ms); return fetch(url, { ...(range && { headers: { range } }), signal: signal && AbortSignal.any ? AbortSignal.any([signal, stop]) : stop }); };
const maps = new Maps(ask);

/** The heights of one square. They never change, so a copy on the phone is always good. null = there really is nothing. */
let first = 0; // the address that worked last time is tried first
export async function land(z, x, y) {
  const key = `${LAND[0]}${z}/${x}/${y}.png`, c = await box(), had = await c?.match(key); if (had) try { return await open(await had.arrayBuffer()); } catch { c.delete(key); }
  let last = null;
  for (let i = 0; i < LAND.length; i++) {
    const n = (first + i) % LAND.length, base = LAND[n], url = `${base}${z}/${x}/${y}${base.endsWith('=') ? '' : '.png'}`;
    try { const r = await ask(url, { ms: 12e3 }); if (r.status === 403 || r.status === 404) return null; if (!r.ok) throw new Error(`heights ${r.status}`); const b = await r.arrayBuffer(), t = await open(b); first = n; talk.bytes += b.byteLength; talk.from.land = n; c?.put(key, new Response(b, { headers: { 'content-type': 'image/png' } })).catch(() => {}); return t; } catch (e) { last = e; note(`land${n}`, e); if (navigator.onLine === false) break; }
  }
  throw last;
}
const open = async (b) => { const t = await heights(new Uint8Array(b)); return { w: t.w, data: t.data }; };

/** An answer from the server's function. When it fails, the phone works it out itself from the big public files (`self`). */
async function answer(kind, q, days, self) {
  const key = `https://landmarks.local/${kind}?${q}`, c = await box(), had = await c?.match(key), age = had ? Date.now() - Number(had.headers.get('x-at')) : Infinity; if (had && age < days * DAY) return had.json();
  let d = null, why = null;
  try { const r = await ask(`/api/land?${kind}=${q}`, { ms: 20e3 }); if (!r.ok) throw new Error(`${kind} ${r.status}`); const t = await r.text(); talk.bytes += t.length; d = JSON.parse(t); talk.from[kind] = 'server'; } catch (e) { why = e; note(kind, e); }
  if (!d && navigator.onLine !== false && self) try { d = await self(); talk.from[kind] = 'phone'; } catch (e) { why = e; note(`${kind}2`, e); }
  if (!d) { if (had) return had.json(); throw why; } // old is better than nothing
  if (!d.miss) c?.put(key, new Response(JSON.stringify(d), { headers: { 'content-type': 'application/json', 'x-at': String(Date.now()) } })).catch(() => {});
  return d;
}
const near = (la, lo) => [+la.toFixed(1), +lo.toFixed(1)]; // the server only hears where you are to about 10 km
export const names = (la, lo) => { const p = near(la, lo); return answer('names', p.join(), 40, () => maps.around(...p)); };
export const known = (la, lo) => { const p = near(la, lo); return answer('known', p.join(), 40, () => maps.known(...p)); };
export const houses = (x, y, min) => answer('houses', `${x}/${y}${min ? `&min=${min}` : ''}`, 60, () => maps.buildings(x, y, min));
export const inside = (x, y) => answer('inside', `${x}/${y}`, 40, () => maps.inside(x, y));

/** Keeps the store from growing forever: the ones that were put in first go first. */
export async function tidy() { const c = await box(); if (!c) return; const all = await c.keys(); for (const k of all.slice(0, Math.max(0, all.length - MOST))) await c.delete(k); }
