// Finds when bright satellites cross your sky in the dark while the Sun still lights them. Runs beside the page, because it takes a while.
import { azOf, elOf, ecef, place } from './geo.js';
import { lit, magnitude, read, sun, sunHeight, track, upAt } from './orbit.js';

const LOW = 10; // degrees: below this it's usually behind something
const STARS = new Set([25544, 48274]); // the two space stations: worth knowing about even when it takes two weeks

export function find({ text, brightness, lat, lon, h = 0, from, hours = 48, faint = 3.2 }) {
  const spot = place(lat, lon, h), here = ecef(lat, lon, h).map((v) => v / 1000), up = upAt(lat, lon), out = [];
  // only the dark hours matter
  const nights = [], end = from + 16 * 86400e3; let start = null;
  for (let t = from; t <= end; t += 120e3) { const dark = sunHeight(up, t) < -5; if (dark && start == null) start = t; if (!dark && start != null) { nights.push([start, t]); start = null; } }
  if (start != null) nights.push([start, end]);
  const once = new Set();
  for (const s of read(text)) {
    if (once.has(s.id)) continue; once.add(s.id);
    const std = brightness[s.id] ?? 5;
    if (Math.abs(from - s.epoch) > 21 * 86400e3) continue; // too old to say anything about minutes
    const see = (t) => { const p = track(s.rec, t); if (!p) return null; const l = spot.look([p[0] * 1000, p[1] * 1000, p[2] * 1000]); return { t, p, el: elOf(l.v), az: azOf(l.v), v: l.v }; };
    let found = 0;
    for (const [a, b] of nights) {
      if (a > from + hours * 3600e3 && (found || !STARS.has(s.id))) break;
      let was = null;
      for (let t = a - 60e3; t < b; t += 60e3) {
        const q = see(t); if (!q) break;
        if (!(q.el > LOW && !(was?.el > LOW))) { was = q; continue; }
        // it came up: walk through the crossing in small steps
        const steps = []; let u = t - 60e3, w;
        while ((w = see(u)) && (w.el > LOW || u < t) && u < t + 30 * 60e3) { if (w.el > LOW) steps.push(w); u += 10e3; }
        was = w; t = u;
        const shown = steps.filter((x) => lit(x.p, sun(x.t)));
        if (shown.length < 4) continue;
        for (const x of shown) x.mag = magnitude(std, x.p, here, sun(x.t));
        const top = shown.reduce((m, x) => (x.el > m.el ? x : m)), best = shown.reduce((m, x) => (x.mag < m.mag ? x : m));
        if (best.mag > faint || top.el < 18) continue;
        const slim = (x) => ({ t: x.t, az: Math.round(x.az), el: Math.round(x.el) });
        found++;
        out.push({ id: s.id, raw: s.raw, year: s.year, start: slim(shown[0]), top: slim(top), end: slim(shown.at(-1)), mag: +best.mag.toFixed(1), fades: shown.at(-1).el > 14, path: shown.filter((_, i) => i % 2 === 0 || i === shown.length - 1).map((x) => [x.t, ...x.v.map((n) => +n.toFixed(4))]) });
      }
    }
  }
  return out.sort((a, b) => a.start.t - b.start.t);
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = (e) => { try { postMessage({ n: e.data.n, passes: find(e.data) }); } catch (x) { postMessage({ n: e.data.n, error: String(x) }); } };
