/* Hanasou's lessons are JSON files in data/, saved on the phone by the service worker
   when the app is installed, so everything opens without signal. */
const mem = new Map();
export function load(path) {
  if (mem.has(path)) return mem.get(path);
  const p = fetch('data/' + path).then(r => { if (!r.ok) throw new Error(`Could not load ${path} (${r.status})`); return r.json(); });
  mem.set(path, p); p.catch(() => mem.delete(path));
  return p;
}
export const trip = { index: () => load('trip/index.json'), get: (id) => load(`trip/${id}.json`) };
/* every trip line in one list (for My phrases, the daily phrase and shadowing everything) */
export async function allTrip() {
  const idx = await trip.index(); const out = [];
  for (const s of await Promise.all(idx.map(i => trip.get(i.id)))) {
    for (const x of s.say) out.push({ ...x, sit: s.id, kind: 'say' });
    for (const x of s.hear) out.push({ ...x, sit: s.id, kind: 'hear' });
  }
  return out;
}
/* a seeded shuffle, so "today's" picks stay the same all day */
export function seeded(seed) { let s = 0; for (const c of String(seed)) s = (s * 31 + c.charCodeAt(0)) >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
export function shuffle(a, rnd = Math.random) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
