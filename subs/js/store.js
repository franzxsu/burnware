// What is kept, all of it on this device. There is no account, and no server knows any of it.
import { DEFAULTS } from './cuts.js';
const mem = {};
export const keep = {
  get(k, other) { try { const v = localStorage.getItem(`subs.${k}`); return v == null ? mem[k] ?? other : JSON.parse(v); } catch { return mem[k] ?? other; } },
  set(k, v) { mem[k] = v; try { localStorage.setItem(`subs.${k}`, JSON.stringify(v)); return true; } catch { return false; } },
};
const set = keep.get('set', {});
export const S = {
  channels: keep.get('channels', []), // { id, name }
  feeds: keep.get('feeds', {}),       // channel: { at, videos: [{ v, t, p }], bad }
  extra: keep.get('extra', {}),       // video: what the crowd knows, and when it was asked
  len: keep.get('len', {}),           // video: seconds
  seen: keep.get('seen', {}),         // video: { at, pos, len, done }
  later: keep.get('later', []),       // { v, t, p, c, by }
  saved: keep.get('saved', {}),       // day: seconds skipped
  set: { days: 0, titles: true, stills: true, rate: 1, ...set, cut: { ...DEFAULTS, ...set.cut } },
};
export const save = (...names) => { for (const n of names) keep.set(n, S[n]); };

/** Forgets what no list needs any more. */
export function tidy(now = Date.now()) {
  const used = new Set([...Object.values(S.feeds).flatMap((f) => f.videos.map((v) => v.v)), ...S.later.map((v) => v.v)]), mine = new Set(S.channels.map((c) => c.id));
  for (const id of Object.keys(S.feeds)) if (!mine.has(id)) delete S.feeds[id];
  for (const v of Object.keys(S.seen)) if (!used.has(v) && now - S.seen[v].at > 60 * 864e5) delete S.seen[v];
  for (const v of Object.keys(S.extra)) if (!used.has(v) && !(now - S.extra[v].at < 3 * 864e5)) delete S.extra[v];
  for (const v of Object.keys(S.len)) if (!used.has(v) && !S.seen[v]) delete S.len[v];
  const days = Object.keys(S.saved).sort(); for (const d of days.slice(0, -400)) delete S.saved[d];
  save('feeds', 'seen', 'extra', 'len', 'saved');
}
