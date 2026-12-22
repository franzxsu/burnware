// Boils the big public map files down to the little that's needed here. One piece of Tokyo's building map is megabytes, what is
// left of it is a tenth. This normally runs on the server (api/land.mjs is made from this file), and on the phone when the server
// doesn't answer.
import { Archive, mvt } from './files.js';
import { latOf, lonOf, pieces } from './geo.js';

const MAP = 'https://tiles.openfreemap.org/planet', OVERTURE = 'https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com', WIKI = 'https://en.wikipedia.org/w/api.php', DATA = 'https://www.wikidata.org/w/api.php', PLACES = 'https://photon.komoot.io/api/';
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(+v) ? +v : null);
const HAN = /\p{Script=Han}/u; // names in these signs are spelled out the Chinese way by the map, which is wrong in Japan, so they stay as they are
const LATIN = /^[\u0000-\u024f\u1e00-\u1eff\u2000-\u206f\u20a0-\u20cf\s]+$/;

export class Maps {
  /** `get(url, { range, ms, type })` answers with a Response. `was` is the last known Overture version, in case the list can't be read. */
  constructor(get, was = '2026-12-16.0') { this.get = get; this.was = was; this.base = null; this.rel = null; this.files = new Map(); }

  // ---------- OpenFreeMap: mountains, islands, towns, lakes, airports ----------
  async map(z, x, y) {
    this.base ??= this.get(MAP).then((r) => { if (!r.ok) throw new Error(`map ${r.status}`); return r.json(); }).then((d) => d.tiles[0]); const url = await this.base.catch((e) => { this.base = null; throw e; });
    const r = await this.get(url.replace('{z}', z).replace('{x}', x).replace('{y}', y)); if (r.status === 404 || r.status === 204) return null; if (!r.ok) throw new Error(`map ${r.status}`); const b = new Uint8Array(await r.arrayBuffer()); return b.length ? b : null;
  }
  /** Everything with a name in the wide surroundings. Close by even small hills, far away only the big ones. */
  async around(lat, lon) {
    const jobs = NAMED.flatMap(([z, a, b]) => pieces(lat, lon, z, a, b).map((t) => ({ ...t, a, b }))), out = [], had = new Set(); let miss = 0;
    await each(jobs, 8, async (t) => { try { const b = await this.map(t.z, t.x, t.y); if (b) for (const p of named(b, t.z, t.x, t.y)) { const k = `${p[0]}${p[1]}${p[3].toFixed(2)}${p[4].toFixed(2)}`; if (!had.has(k)) { had.add(k); out.push(p); } } } catch { miss++; } });
    if (miss > jobs.length / 2) throw new Error('map'); return { list: out, miss };
  }

  // ---------- Overture: buildings, and what's inside them ----------
  release() {
    return this.rel ??= this.get(`${OVERTURE}/?list-type=2&delimiter=%2F&prefix=tiles%2F`).then((r) => { if (!r.ok) throw new Error(); return r.text(); }).then((t) => { const all = [...t.matchAll(/<Prefix>tiles\/(\d{4}-\d\d-\d\d\.\d+)\/<\/Prefix>/g)].map((m) => m[1]).sort((a, b) => (a.slice(0, 10) === b.slice(0, 10) ? a.slice(11) - b.slice(11) : a < b ? -1 : 1)); if (!all.length) throw new Error(); return all.at(-1); }).catch(() => { setTimeout(() => { this.rel = null; }, 60e3).unref?.(); return this.was; });
  }
  async file(theme) {
    const rel = await this.release(), key = `${rel}/${theme}`; let f = this.files.get(key);
    if (!f) { const url = `${OVERTURE}/tiles/${key}.pmtiles`; f = new Archive(async (from, len) => { const r = await this.get(url, { range: `bytes=${from}-${from + len - 1}` }); if (r.status !== 206 && r.status !== 200) throw new Error(`overture ${r.status}`); const b = new Uint8Array(await r.arrayBuffer()); return r.status === 200 ? b.slice(from, from + len) : b; }); this.files.set(key, f); if (this.files.size > 4) this.files.delete(this.files.keys().next().value); }
    return f;
  }
  /** The buildings of one piece (always level 14). `min` leaves out the ones that are lower and have no name. */
  async buildings(x, y, min = 0) { const b = await (await this.file('buildings')).piece(14, x, y); return b ? houses(b, min) : { b: [] }; }
  /** Shops, offices and restaurants of one piece. */
  async inside(x, y) { const b = await (await this.file('places')).piece(14, x, y); return b ? shops(b) : { p: [] }; }

  // ---------- Wikipedia: what's famous around here ----------
  async ask(base, q) { const r = await this.get(`${base}?${new URLSearchParams({ format: 'json', formatversion: 2, origin: '*', ...q })}`); if (!r.ok) throw new Error(`wiki ${r.status}`); const d = await r.json(); if (d.error) throw new Error(`wiki ${d.error.code}`); return d; }
  async search(lat, lon, km, kinds) {
    const d = await this.ask(WIKI, { action: 'query', generator: 'search', gsrsearch: `nearcoord:${km}km,${lat},${lon} hastemplate:"${kinds.join('|')}"`, gsrsort: 'incoming_links_desc', gsrlimit: 50, gsrnamespace: 0, prop: 'coordinates|pageprops|description|pageimages', colimit: 'max', ppprop: 'wikibase_item', piprop: 'thumbnail', pithumbsize: 400, pilimit: 50 });
    return (d.query?.pages ?? []).filter((p) => p.coordinates?.[0]).sort((a, b) => a.index - b.index);
  }
  async known(lat, lon) {
    const [near, far] = await Promise.all([this.search(lat, lon, 25, BUILT), this.search(lat, lon, 170, NATURE).catch(() => [])]), facts = {}, ids = near.map((p) => p.pageprops?.wikibase_item).filter(Boolean).slice(0, 50);
    if (ids.length) try { const d = await this.ask(DATA, { action: 'wbgetentities', ids: ids.join('|'), props: 'claims' }); for (const [q, e] of Object.entries(d.entities ?? {})) facts[q] = claims(e.claims ?? {}); } catch { /* names without heights are still worth something */ }
    const one = (p, kind, i) => { const q = p.pageprops?.wikibase_item, f = facts[q] ?? {}; return { t: p.title, k: kind(p), la: +p.coordinates[0].lat.toFixed(5), lo: +p.coordinates[0].lon.toFixed(5), d: p.description, h: f.h, f: f.f, y: f.y, i: p.thumbnail?.source, r: i }; };
    return { list: [...near.map((p, i) => one(p, (o) => kindOf(o.description, 'building'), i)), ...far.map((p, i) => one(p, (o) => kindOf(o.description, 'peak'), i))] };
  }

  // ---------- looking for a place by name ----------
  async find(text, lat, lon) {
    const r = await this.get(`${PLACES}?${new URLSearchParams({ q: text, limit: 12, lang: 'en', ...(Number.isFinite(lat) && { lat: lat.toFixed(1), lon: lon.toFixed(1), zoom: 5 }) })}`); if (!r.ok) throw new Error(`places ${r.status}`); const d = await r.json(), had = new Set();
    return { list: (d.features ?? []).filter((f) => f.geometry?.coordinates && f.properties?.name).map(({ geometry: g, properties: p }) => ({ n: p.name, w: [...new Set([p.city ?? p.county, p.state, p.country].filter((s) => s && s !== p.name))].join(', '), la: +g.coordinates[1].toFixed(5), lo: +g.coordinates[0].toFixed(5), k: p.osm_value })).filter((p) => { const k = `${p.n}|${p.w}`; return had.has(k) ? false : had.add(k); }).slice(0, 8) };
  }
}

/** Runs a job for every item, a few at a time. */
export async function each(items, n, job) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await job(items[i++]); })); }

// ---------- names on the map ----------
/** Which level is read from where to where (metres). */
export const NAMED = [[12, 0, 9e3], [10, 9e3, 42e3], [8, 42e3, 205e3]];
const PLACE = { city: 'city', town: 'town', village: 'town', island: 'island' };
/** [kind, name, English name or 0, lat, lon, height or size] for everything worth a label on a map piece. */
export function named(bytes, z, x, y) {
  const m = mvt(bytes, ['mountain_peak', 'place', 'water_name', 'aerodrome_label']), out = [], n = 2 ** z;
  for (const [layer, { extent, list }] of Object.entries(m)) for (const f of list) {
    const t = f.tags, name = t.name; if (!name || f.kind !== 1) continue;
    const kind = layer === 'mountain_peak' ? { peak: 'peak', volcano: 'volcano' }[t.class] : layer === 'place' ? PLACE[t.class] : layer === 'aerodrome_label' ? (t.class === 'international' || t.iata ? 'airport' : null) : /^(lake|bay|strait|sea)$/.test(t.class ?? '') ? 'water' : null; if (!kind) continue;
    const [px, py] = f.shape()[0] ?? []; if (px == null || px < 0 || py < 0 || px >= extent || py >= extent) continue;
    const en = t['name:en'] ?? (t.name_en !== name ? t.name_en : null) ?? (LATIN.test(name) || HAN.test(name) ? null : t['name:latin']), size = kind === 'peak' || kind === 'volcano' ? num(t.ele) ?? 0 : num(t.rank) ?? 0;
    out.push([kind, name, en && en !== name ? en : 0, +latOf((y + py / extent) / n).toFixed(5), +lonOf((x + px / extent) / n).toFixed(5), size]);
  }
  return out;
}

// ---------- buildings ----------
/** What a building without a height is taken for, in metres. */
const GUESS = { garage: 3, garages: 3, shed: 3, carport: 3, roof: 5, hut: 3, cabin: 4, kiosk: 3, greenhouse: 4, house: 7, detached: 7, bungalow: 5, terrace: 8, semidetached_house: 7, residential: 9, apartments: 16, dormitory: 12, office: 16, hotel: 18, commercial: 12, retail: 8, supermarket: 7, industrial: 9, warehouse: 9, hospital: 16, university: 14, school: 11, church: 16, cathedral: 32, mosque: 14, temple: 11, shrine: 6, train_station: 11, stadium: 26, parking: 10 };
const inRing = (r, x, y) => { let ok = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > y !== r[j + 1] > y && x < (r[j] - r[i]) * (y - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) ok = !ok; return ok; };
const area = (r) => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return a / 2; };
/** Drops corners that change the outline by less than `tol`. */
export function thin(r, tol) {
  const n = r.length / 2; if (n <= 4) return r; const keep = new Uint8Array(n); let far = 0, best = -1; for (let i = 1; i < n; i++) { const d = (r[i * 2] - r[0]) ** 2 + (r[i * 2 + 1] - r[1]) ** 2; if (d > best) { best = d; far = i; } } keep[0] = keep[far] = 1;
  const cut = (a, b) => { const ax = r[a * 2], ay = r[a * 2 + 1], bi = b % n, dx = r[bi * 2] - ax, dy = r[bi * 2 + 1] - ay, l = Math.hypot(dx, dy) || 1; let top = tol, at = -1; for (let i = a + 1; i < b; i++) { const d = Math.abs((r[i * 2] - ax) * dy - (r[i * 2 + 1] - ay) * dx) / l; if (d > top) { top = d; at = i; } } if (at > 0) { keep[at] = 1; cut(a, at); cut(at, b); } };
  cut(0, far); cut(far, n); const out = []; for (let i = 0; i < n; i++) if (keep[i]) out.push(r[i * 2], r[i * 2 + 1]); return out.length >= 6 ? out : r;
}
/** Names come as a little JSON text: { primary, common: { en: ... } }. */
function names(t) { let en = 0, name = t['@name'] ?? null; try { const n = typeof t.names === 'string' ? JSON.parse(t.names) : null; name ??= n?.primary ?? null; const c = n?.common; en = (Array.isArray(c) ? c.find((p) => (p.key ?? p[0]) === 'en') : null)?.value ?? c?.en ?? 0; } catch { /* the plain name will do */ } return [name, en && en !== name ? en : 0]; }
/** Every building as [height in dm (minus = a guess), floors, class, name, English name, mark, x, y, dx, dy, ...] in 1/4096 of the piece. */
export function houses(bytes, min = 0) {
  const m = mvt(bytes, ['building', 'building_part']), src = m.building, parts = []; if (!src) return { b: [] }; const k = 4096 / src.extent, out = [];
  for (const f of m.building_part?.list ?? []) { const h = num(f.tags.height) ?? (num(f.tags.num_floors) ? num(f.tags.num_floors) * 3.3 + 1.5 : null), s = h && f.kind === 3 && f.shape()[0]; if (s) { let x = 0, y = 0; for (let i = 0; i < s.length; i += 2) { x += s[i]; y += s[i + 1]; } parts.push([x / s.length * 2, y / s.length * 2, h]); } }
  for (const f of src.list) {
    const t = f.tags; if (f.kind !== 3 || t.is_underground) continue; const cls = t.class ?? t.subtype ?? 0, fl = num(t.num_floors); let h = num(t.height), rings = null;
    if (!(h > 0) && t.has_parts && parts.length) { rings = f.shape(); for (const p of parts) if (p[2] > (h ?? 0) && inRing(rings[0], p[0], p[1])) h = p[2]; }
    const sure = h > 0 || fl > 0; if (!(h > 0)) h = fl > 0 ? fl * 3.3 + 1.5 : GUESS[cls] ?? 7; const [name, en] = names(t); if (h > 900 || (h < min && !(name && (sure ? h > min * 0.6 : /tower|stadium|cathedral|temple|mosque|train_station/.test(cls))))) continue;
    for (const r of rings ?? f.shape()) {
      const a = area(r); if (a <= 0 || r.length < 6) continue; // turned the other way around: a courtyard
      const s = thin(r, (h < 15 ? 2.4 : 1.4) / k); let x = Math.round(s[0] * k), y = Math.round(s[1] * k), edge = false; const row = [Math.round(h * 10) * (sure ? 1 : -1), fl ?? 0, cls, name ?? 0, en, 0, x, y];
      for (let i = 0; i < s.length; i += 2) if (s[i] < 0 || s[i + 1] < 0 || s[i] > src.extent || s[i + 1] > src.extent) edge = true;
      for (let i = 2; i < s.length; i += 2) { const nx = Math.round(s[i] * k), ny = Math.round(s[i + 1] * k); row.push(nx - x, ny - y); x = nx; y = ny; }
      if (edge) row[5] = String(t.id ?? '').slice(0, 8) || 0; out.push(row); // it's in the next piece as well, the mark tells that it's the same one
    }
  }
  return { b: out };
}
/** Shops and offices as [name, what it is, x, y]. */
export function shops(bytes) {
  const src = mvt(bytes, ['place']).place, out = []; if (!src) return { p: [] };
  for (const f of src.list) { const t = f.tags, [name, en] = names(t), sure = num(t.confidence) ?? 1; if (!name || sure < 0.55 || /closed/.test(t.operating_status ?? '')) continue; const s = f.shape()[0]; if (!s) continue; let what = t.basic_category; if (!what) try { what = JSON.parse(t.taxonomy ?? t.categories ?? '{}').primary; } catch { what = null; } out.push([en || name, what ? String(what).replaceAll('_', ' ') : 0, Math.round(s[0] * 4096 / src.extent), Math.round(s[1] * 4096 / src.extent), Math.round(sure * 100)]); }
  return { p: out.sort((a, b) => b[4] - a[4]) };
}

// ---------- Wikipedia ----------
const BUILT = ['building', 'bridge', 'venue', 'stadium', 'monument', 'religious building', 'church', 'mosque', 'Hindu temple', 'Shinto shrine', 'historic site', 'military installation', 'castle', 'attraction', 'amusement ride', 'observation wheel', 'lighthouse', 'dam', 'power station', 'shopping mall', 'hotel', 'tower', 'skyscraper', 'museum', 'hospital', 'statue', 'pyramid', 'ancient site'].map((s) => `Infobox ${s}`);
const NATURE = ['mountain', 'islands', 'island', 'volcano', 'glacier', 'mountain range', 'hill'].map((s) => `Infobox ${s}`);
const kindOf = (d, other) => { d = (d ?? '').toLowerCase(); for (const [re, k] of [[/\b(volcano|stratovolcano|caldera)\b/, 'volcano'], [/\bislands?\b(?! (of|in) the city)/, other === 'peak' ? 'island' : other], [/\bbridge\b/, 'bridge'], [/\btower\b/, 'building']]) if (re.test(d)) return k; return other; };
const FOOT = 0.3048;
/** Height in metres, floors and the year it opened, out of Wikidata's statements. */
export function claims(c) {
  const good = (p) => { const l = (c[p] ?? []).filter((s) => s.rank !== 'deprecated' && s.mainsnak?.datavalue); const top = l.filter((s) => s.rank === 'preferred'); return (top.length ? top : l).map((s) => s.mainsnak.datavalue.value); };
  const tall = good('P2048').map((v) => { const n = +v.amount, u = String(v.unit).split('/').pop(); return u === 'Q11573' ? n : u === 'Q3710' ? n * FOOT : u === 'Q174728' ? n / 100 : NaN; }).filter((n) => n > 2 && n < 1100), floors = good('P1101').map((v) => +v.amount).filter((n) => n > 0 && n < 250);
  const years = [...good('P1619'), ...good('P571')].map((v) => +String(v.time).slice(0, 5) * (String(v.time)[0] === '-' ? 1 : 1)).filter((n) => Number.isFinite(n) && n !== 0);
  return { ...(tall.length && { h: Math.round(Math.max(...tall) * 10) / 10 }), ...(floors.length && { f: Math.max(...floors) }), ...(years.length && { y: years[0] }) };
}
