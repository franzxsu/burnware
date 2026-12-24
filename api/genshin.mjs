/* Genshin Companion's helper on the server (a Vercel Function). This file is made by genshin/tools/build-api.mjs, change the parts in
   genshin/server/ instead. What it does is chosen with ?do=...  Nothing about the person is stored. */
const part_map = (() => {
/* The official interactive map, for the live map. Its server doesn't answer other web pages, so this asks for the app and passes on only
   what is needed. Nothing of the map is kept in this project: pictures and places always come from there.
   Three places are tried, one after the other: HoYoLAB (English), the Chinese twin, and a public weekly copy on GitHub. */
const HL = 'https://sg-public-api-static.hoyolab.com/common/map_user/ys_obc', CN = 'https://waf-api-takumi.mihoyo.com/common/map_user/ys_obc', GH = 'https://raw.githubusercontent.com/kxxoling/genshin-map-data/main/data';
/** The maps of the game. `scale`: map units per metre, where it isn't 1 (measured with teleport points, whose place in the game is known). */
const MAPS = [
  { id: 2, slug: 'teyvat', name: 'Teyvat' }, { id: 7, slug: 'enkanomiya', name: 'Enkanomiya' }, { id: 9, slug: 'chasm-underground', name: 'The Chasm, underground' },
  { id: 34, slug: 'sea-of-bygone-eras', name: 'Sea of Bygone Eras' }, { id: 36, slug: 'ancient-sacred-mountain', name: 'Ancient Sacred Mountain' },
  { id: 37, slug: 'temple-of-space', name: 'Temple of Space', scale: 0.944 }, { id: 40, slug: 'frostmoon', name: 'Frostmoon', scale: 0.574 },
];
const UA = 'Mozilla/5.0 (compatible; GenshinCompanion/1.0; +https://github.com/franzxsu/burnware)';
const TILE = { h: (id, v, n) => `https://act-webstatic.hoyoverse.com/map_manage/map/${id}/${v}/${n}.webp`, m: (id, v, n) => `https://act-webstatic.mihoyo.com/ys-map-op/map/${id}/${v}/${n}.webp`, g: (id, v, n) => `${GH}/${MAPS.find((m) => m.id === id)?.slug}/tiles/${n}.webp` };
const HOUR = 3600, DAY = 24 * HOUR;
const keep = (s, stale = 14 * DAY) => `public, max-age=${Math.min(s, HOUR)}, s-maxage=${s}, stale-while-revalidate=${stale}`, FOREVER = 'public, max-age=31536000, s-maxage=31536000, immutable';
const ok = (body, cache) => ({ status: 200, body, cache }), no = (status, error) => ({ status, body: { error }, cache: 'no-store' });
const r1 = (v) => Math.round(Number(v) * 10) / 10;

async function ask(fetch, url, ms = 20000) {
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: '*/*' }, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`);
  return r;
}
async function api(fetch, base, path, id, more = '') {
  const j = await (await ask(fetch, `${base}/${path}?map_id=${id}&app_sn=ys_obc&lang=${base === CN ? 'zh-cn' : 'en-us'}${more}`)).json();
  if (j.retcode !== 0 || !j.data) throw new Error(`${path} says ${j.retcode} ${j.message ?? ''}`);
  return j.data;
}
/** Tries HoYoLAB, then the Chinese site, then the copy. `only`: go straight to the one that worked before. */
async function first(only, ways) {
  let why; const order = only && ways[only] ? [only, ...Object.keys(ways).filter((k) => k !== only)] : Object.keys(ways);
  for (const k of order) try { return { from: k, ...(await ways[k]()) }; } catch (e) { why ??= e; }
  throw why;
}

/** What a map looks like: where its corner is, how big, which version of the pictures is current. */
const infoOf = (m, d) => {
  if (!d?.map_version || !Array.isArray(d.origin) || !Array.isArray(d.total_size)) throw new Error('No map details');
  return { id: m.id, name: m.name, scale: m.scale ?? 1, v: d.map_version, origin: d.origin, total: d.total_size, pad: d.padding ?? [0, 0], size: d.original_map_size ?? d.total_size };
};
async function info(q, fetch) {
  const one = (m) => first(null, {
    h: async () => infoOf(m, (await api(fetch, HL, 'v3/map/info', m.id)).info?.detail_v2), m: async () => infoOf(m, (await api(fetch, CN, 'v3/map/info', m.id)).info?.detail_v2),
    g: async () => { const d = await (await ask(fetch, `${GH}/${m.slug}/meta.json`)).json(); return infoOf(m, { map_version: d.mapVersion, origin: d.origin, total_size: d.totalSize, padding: d.padding, original_map_size: d.originalMapSize }); },
  });
  const all = await Promise.allSettled(MAPS.map(one)), maps = all.filter((r) => r.status === 'fulfilled').map((r) => r.value);
  return maps.some((m) => m.id === 2) ? ok({ maps }, keep(HOUR / 2, DAY)) : no(503, 'The official map does not answer right now');
}

/** All kinds of things on the map, in their groups. */
const kindsOf = (tree) => tree.map((g) => ({ id: g.id, name: g.name, list: (g.children ?? []).map((c) => ({ id: c.id, name: c.name, icon: c.icon })) }));
/** Points as flat lists per kind: id, x, y, more (more = region * 4 + sign, sign: 1 underground, 2 under water, 3 flooded cave). Floors of caves apart. */
function pointsOf(list) {
  const kinds = {}, floors = {};
  for (const p of list) { const f = p.point_group?.floor_id ?? p.floorId; (kinds[p.label_id ?? p.labelId] ??= []).push(p.id, r1(p.x_pos ?? p.x), r1(p.y_pos ?? p.y), (p.area_id ?? p.areaId ?? 0) * 4 + ((p.icon_sign ?? p.iconSign ?? 0) & 3)); if (f) (floors[f] ??= []).push(p.id); }
  return { kinds, floors };
}
const floorsOf = (list) => list.flatMap((g) => (g.floors ?? []).filter((f) => f.overlay?.url).map((f, i) => ({ id: f.id, group: g.id, n: i, name: f.floor_name || f.floor_name_short || '', url: f.overlay.url, box: [f.overlay.l_x, f.overlay.l_y, f.overlay.r_x, f.overlay.r_y].map(r1) })));
const placesOf = (list, area = 0) => list.flatMap((n) => { const a = n.area_id || n.areaId || area, b = n.bounds ?? [n.l_x, n.l_y, n.r_x, n.r_y]; return [...(n.name ? [{ name: n.name, a, box: b.map(Math.round) }] : []), ...placesOf(n.children ?? [], a)]; });
const areasOf = (list) => list.map((a) => ({ id: a.id, name: a.name, map: a.map_id ?? a.mapId, box: (a.bounds ?? [a.l_x, a.l_y, a.r_x, a.r_y]).map(Math.round) }));

const mapFor = (q) => MAPS.find((m) => m.id === Number(q.get('id')));
async function points(q, fetch) {
  const m = mapFor(q); if (!m) return no(400, 'Which map?');
  const site = (base) => async () => { const l = (await api(fetch, base, 'v3/map/point/list', m.id)).point_list; if (!l?.length) throw new Error('No points'); return pointsOf(l); };
  return ok(await first(q.get('s'), { h: site(HL), m: site(CN), g: async () => pointsOf(await (await ask(fetch, `${GH}/${m.slug}/points.json`)).json()) }), keep(6 * HOUR));
}
async function land(q, fetch) {
  const m = mapFor(q); if (!m) return no(400, 'Which map?');
  const site = (base) => async () => {
    const [t, g, p, a] = await Promise.all([api(fetch, base, 'v2/map/label/tree', m.id), api(fetch, base, 'v2/map/point_group', m.id).catch(() => ({})), api(fetch, base, 'v1/map/map_anchor/list', m.id).catch(() => ({})), api(fetch, base, 'v1/map/get_area_pageLabel', 2).catch(() => ({}))]);
    if (!t.tree?.length) throw new Error('No list of things'); return { kinds: kindsOf(t.tree), floors: floorsOf(g.list ?? []), places: placesOf(p.list ?? []), areas: areasOf(a.list ?? []) };
  };
  return ok(await first(q.get('s'), { h: site(HL), m: site(CN), g: async () => {
    const j = async (f) => (await ask(fetch, `${GH}/${f}`)).json(), [t, p, a] = await Promise.all([j(`${m.slug}/labels.json`), j(`${m.slug}/locations.json`).catch(() => []), j('areas.json').catch(() => [])]);
    const kinds = kindsOf(t); for (const g of kinds) for (const c of g.list) c.icon = `${GH}/${m.slug}/${c.icon}`; return { kinds, floors: [], places: placesOf(p), areas: areasOf(a) };
  } }), keep(6 * HOUR));
}
/** The note and the picture that belong to one point: how to get there, what opens it. */
async function point(q, fetch) {
  const id = Number(q.get('id')), p = Number(q.get('p')); if (!mapFor(q) || !Number.isInteger(p) || p < 1) return no(400, 'Which point?');
  const site = (base) => async () => { const i = (await api(fetch, base, 'v1/map/point/info', id, `&point_id=${p}`)).info ?? {}; return { text: String(i.content ?? '').slice(0, 1200), img: /^https:\/\//.test(i.img ?? '') ? i.img : '', video: i.video?.detail?.urls?.[0]?.url ?? '' }; };
  return ok(await first(q.get('s'), { h: site(HL), m: site(CN) }), keep(7 * DAY));
}

const VER = /^[0-9a-f]{16,64}$/, num = (q, k, most) => { const v = Number(q.get(k)); return q.get(k) != null && Number.isInteger(v) && v >= 0 && v <= most ? v : null; };
const nameOf = (x, y, k) => `${x}_${y}_${k ? 'N' : 'P'}${k}`;
/** One tile (256 x 256). A place without a map has no tile, or an almost empty file. */
async function oneTile(fetch, s, id, v, x, y, k) {
  for (let again = 0; ; again++) try {
    const r = await fetch(TILE[s](id, v, nameOf(x, y, k)), { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(12000) });
    if (r.status === 404) return null; if (!r.ok) throw new Error(String(r.status));
    const b = new Uint8Array(await r.arrayBuffer()); return b.length < 100 ? null : b;
  } catch (e) { if (again > 1) throw e; }
}
async function tile(q, fetch) {
  const m = mapFor(q), s = q.get('s'), v = q.get('v'), k = num(q, 'k', 4), x = num(q, 'x', 400), y = num(q, 'y', 400);
  if (!m || !TILE[s] || !VER.test(v ?? '') || k == null || x == null || y == null) return no(400, 'Which tile?');
  const b = await oneTile(fetch, s, m.id, v, x, y, k); return b ? { status: 200, body: b, type: 'image/webp', cache: FOREVER } : { ...no(404, 'No map there'), cache: keep(DAY) };
}
/** Many tiles in one answer: length of a list (4 bytes), the list [[x, y, bytes], ...] as JSON, then the files one after the other. */
async function pack(q, fetch) {
  const m = mapFor(q), s = q.get('s'), v = q.get('v'), k = num(q, 'k', 4), [x0, y0, x1, y1] = ['x0', 'y0', 'x1', 'y1'].map((n) => num(q, n, 400));
  if (!m || !TILE[s] || !VER.test(v ?? '') || k == null || [x0, y0, x1, y1].includes(null) || x1 < x0 || y1 < y0 || (x1 - x0 + 1) * (y1 - y0 + 1) > 340) return no(400, 'Which tiles?');
  const jobs = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) jobs.push([x, y]);
  const got = new Array(jobs.length); let at = 0;
  await Promise.all(Array.from({ length: 24 }, async () => { for (let i; (i = at++) < jobs.length;) got[i] = await oneTile(fetch, s, m.id, v, ...jobs[i], k); }));
  const list = [], parts = []; got.forEach((b, i) => { if (b) { list.push([...jobs[i], b.length]); parts.push(b); } });
  const head = new TextEncoder().encode(JSON.stringify(list)), out = new Uint8Array(4 + head.length + parts.reduce((n, b) => n + b.length, 0)); new DataView(out.buffer).setUint32(0, head.length); out.set(head, 4);
  let o = 4 + head.length; for (const b of parts) { out.set(b, o); o += b.length; }
  return { status: 200, body: out, type: 'application/octet-stream', cache: FOREVER };
}
/** The picture of a cave floor. Only from the map's own picture servers. */
const PICTURE = /^https:\/\/(?:act-upload|act-webstatic|act|upload-static|webstatic|webstatic-sea|upload-os-bbs)\.(?:hoyoverse|mihoyo|hoyolab)\.com\/[\w\-/.]+\.(?:png|webp|jpe?g)$/;
async function floor(q, fetch) {
  const u = q.get('u') ?? ''; if (!PICTURE.test(u)) return no(400, 'Not a picture of the map');
  const r = await ask(fetch, u); return { status: 200, body: r.body, type: /^image\//.test(r.headers.get('content-type') ?? '') ? r.headers.get('content-type') : 'image/png', cache: FOREVER };
}

const PARTS = { info, points, land, point, tile, pack, floor };
return { MAPS, infoOf, kindsOf, pointsOf, floorsOf, placesOf, areasOf, PARTS };
})();

const part_index = (() => {

const { PARTS: mapParts } = part_map;

const PARTS = { ...mapParts };
async function GET(req) {
  if (req.headers.get('sec-fetch-site') === 'cross-site') return Response.json({ error: 'Only for the app itself' }, { status: 403 });
  const q = new URL(req.url, 'http://x').searchParams, part = Object.hasOwn(PARTS, q.get('do') ?? '') ? PARTS[q.get('do')] : null;
  if (!part) return Response.json({ error: 'Unknown question' }, { status: 400 });
  try {
    const a = await part(q, fetch), raw = a.type || a.body instanceof Uint8Array || a.body instanceof ReadableStream;
    return new Response(raw ? a.body : JSON.stringify(a.body), { status: a.status, headers: { 'content-type': a.type ?? 'application/json; charset=utf-8', 'cache-control': a.cache ?? 'no-store', 'x-content-type-options': 'nosniff' } });
  } catch (e) { return Response.json({ error: 'The other server does not answer right now', why: String(e?.message ?? e).slice(0, 200) }, { status: 503, headers: { 'cache-control': 'no-store' } }); }
}
return { GET };
})();

export const GET = part_index.GET;
