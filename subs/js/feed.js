// Gets what's new, and knows what's left to see.
import { S, save } from './store.js';
import { cutTime, plan } from './cuts.js';
import { calm, dayOf } from './titles.js';

const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR, FRESH = 9 * MIN;
let changed = () => {}; export const onChange = (f) => { changed = f; };
export const work = { all: 0, done: 0, offline: false, fill: false }; // fill: the list is new, so it's shown while it grows

export async function ask(q, ms = 25000) {
  let r, j = null; try { r = await fetch(`/api/subs?${q}`, { signal: AbortSignal.timeout(ms) }); j = await r.json(); } catch { throw new Error(navigator.onLine === false ? 'offline' : 'busy'); }
  if (!r.ok) throw new Error(j?.error ?? 'busy'); return j;
}
const lanes = (items, n, f) => { const todo = [...items]; return Promise.all(Array.from({ length: n }, async () => { for (let x; (x = todo.shift()) !== undefined;) await f(x); })); };

let running = null;
/** Asks every channel that wasn't asked in the last few minutes. The list on the screen stays, and fills up as answers come in. */
export function refresh(force = false) { return (running ??= go(force).finally(() => { running = null; changed(); })); }
async function go(force) {
  const due = S.channels.filter((c) => force || !c.name || !(Date.now() - (S.feeds[c.id]?.at ?? 0) < FRESH)); work.all = due.length; work.done = 0; work.offline = false; work.fill = !left().length; changed();
  await lanes(due, 8, async (c) => {
    if (work.offline) return;
    try {
      const f = await ask(`c=${c.id}`); for (const v of f.videos) if (v.len) S.len[v.v] = v.len;
      S.feeds[c.id] = { at: Date.now(), videos: f.videos.map(({ v, t, p }) => ({ v, t, p })) }; if (f.name) c.name = f.name;
    } catch (e) { if (e.message === 'offline') { work.offline = true; return; } const f = (S.feeds[c.id] ??= { at: 0, videos: [] }); f.bad = e.message === 'gone' ? 'gone' : 'busy'; }
    work.done++; if (work.fill) changed();
  });
  work.all = work.done = 0; save('feeds', 'channels', 'len'); changed(); if (!work.offline) await Promise.all([lengths(), extras()]);
}
/** The feed doesn't say how long a video is. The channel's page does, so it's asked once for each new video. */
const tried = new Map();
async function lengths() {
  const need = new Map(); for (const v of recent()) if (!S.len[v.v] && !(Date.now() - (tried.get(v.v) ?? 0) < 3 * HOUR) && !need.has(v.c)) need.set(v.c, v.v);
  await lanes(need, 2, async ([c, v]) => {
    for (const x of S.feeds[c].videos) tried.set(x.v, Date.now());
    try { const l = await ask(`len=${c}&v=${v}`); for (const x of S.feeds[c]?.videos ?? []) if (l[x.v]) S.len[x.v] = l[x.v]; save('len'); changed(); } catch { /* it just isn't shown */ }
  });
}
const old = (v, p) => Date.now() - (S.extra[v]?.at ?? 0) > (Date.now() - p < DAY ? 25 * MIN : 12 * HOUR);
/** Parts to skip, honest titles and better pictures. New videos are asked about more often, because people are still adding to them. */
export async function extras(only) {
  const l = only ? [only] : [...new Set([...left(), ...S.later].filter((v) => old(v.v, v.p)).map((v) => v.v))], packs = []; for (let i = 0; i < l.length; i += 12) packs.push(l.slice(i, i + 12));
  await lanes(packs, 2, async (p) => { try { const x = await ask(`x=${p.join(',')}`); for (const [v, e] of Object.entries(x)) { S.extra[v] = { ...e, at: Date.now() }; if (!S.len[v] && e.len) S.len[v] = e.len; } save('extra', 'len'); changed(); } catch { /* the video still works without */ } });
}

/** How many days the list goes back. With many channels it starts out shorter, until somebody picks. */
export const days = () => S.set.days || (S.channels.length > 15 ? 3 : 7);
export const since = (now = Date.now()) => dayOf(now) - (days() - 1) * DAY;
/** Everything from the last days, newest first. */
export function recent() { const from = since(), out = []; for (const c of S.channels) for (const v of S.feeds[c.id]?.videos ?? []) if (v.p >= from) out.push({ ...v, c: c.id, by: c.name }); return out.sort((a, b) => b.p - a.p); }
/** What's left to see: not watched, not hidden, not put aside for later. */
export function left() { const aside = new Set(S.later.map((v) => v.v)); return recent().filter((v) => !S.seen[v.v]?.done && !aside.has(v.v)); }
export function find(v) { for (const c of S.channels) { const x = S.feeds[c.id]?.videos.find((y) => y.v === v); if (x) return { ...x, c: c.id, by: c.name }; } return S.later.find((x) => x.v === v) ?? null; }

const same = (a, b) => a.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') === b.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
/** How a video is shown: its honest title, its length, and how much of it gets cut. */
export function about(item) {
  const x = S.extra[item.v] ?? {}, len = S.len[item.v] || x.len || 0, p = plan(x, S.set.cut, len), t = S.set.titles ? x.t ?? calm(item.t) : item.t, s = S.seen[item.v];
  return { title: t, was: S.set.titles && x.t && !same(x.t, item.t) ? item.t : '', len, cut: cutTime(p), whole: x.full, hi: x.hi, pos: s && !s.done ? s.pos ?? 0 : 0, done: !!s?.done };
}
/** Addresses to try for a video's picture, best first: the crowd's choice, a still YouTube took itself, the one the channel made. */
export function pictures(v, big) {
  const th = S.extra[v]?.th, at = (n) => `https://i.ytimg.com/vi/${v}/${n}.jpg`;
  return [...(th > 0 && S.set.stills ? [`https://dearrow-thumb.ajay.app/api/v1/getThumbnail?videoID=${v}&time=${th}`] : []), ...(S.set.stills && th !== -1 ? (big ? ['maxres2', 'sd2', 'hq2'] : ['mq2']).map(at) : []), ...(big ? ['maxresdefault', 'sddefault', 'hqdefault'] : ['mqdefault']).map(at)];
}

export function mark(item, o) { S.seen[item.v] = { ...S.seen[item.v], at: Date.now(), ...o }; save('seen'); if (o.done && S.later.some((x) => x.v === item.v)) { S.later = S.later.filter((x) => x.v !== item.v); save('later'); } changed(); }
export function aside(item, on) { S.later = S.later.filter((x) => x.v !== item.v); if (on) { S.later.unshift({ v: item.v, t: item.t, p: item.p, c: item.c, by: item.by }); if (S.seen[item.v]?.done) { S.seen[item.v].done = false; save('seen'); } } save('later'); changed(); }
export function add(list) { const had = new Set(S.channels.map((c) => c.id)), fresh = list.filter((c) => !had.has(c.id)); S.channels.push(...fresh.map((c) => ({ id: c.id, name: c.name || '' }))); save('channels'); changed(); if (running) running.then(() => refresh()); else refresh(); return fresh.length; }
export function drop(id) { S.channels = S.channels.filter((c) => c.id !== id); delete S.feeds[id]; save('channels', 'feeds'); changed(); }
/** Adds to the count of what was skipped. */
export function saved(sec) { const d = new Date().toLocaleDateString('sv'); S.saved[d] = Math.round((S.saved[d] ?? 0) + sec); save('saved'); }
export const savedWeek = () => { const from = new Date(Date.now() - 6 * DAY).toLocaleDateString('sv'); return Object.entries(S.saved).reduce((a, [d, s]) => a + (d >= from ? s : 0), 0); };
