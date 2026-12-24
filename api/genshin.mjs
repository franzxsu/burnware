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
const UA = 'Mozilla/5.0 (compatible; GenshinCompanion/1.0)';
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

const part_uid = (() => {
/* His characters by UID. Enka.Network reads the public Character Showcase of the game, nobody has to sign in anywhere.
   Its rules and error codes: https://github.com/EnkaNetwork/API-docs (api.md and docs/gi/api.md). Say who is asking (user-agent), don't ask again
   before `ttl` seconds are over, slow down after a 429. The answer keeps Enka's own names, but only the few fields js/characters/import.js reads. */
const UA = 'GenshinCompanion/1.0 (+https://github.com/franzxsu/burnware)', SITE = 'https://enka.network/api/uid/';
const SHOW = 'In the game open the Paimon menu, choose Edit Profile, then Edit Showcase. Add your characters, turn on "Show Character Details" and save. Then try again in a few minutes.';
/** What went wrong, in plain words: [status, text, seconds to wait before asking again]. */
const TROUBLE = {
  wrong_uid: [400, 'This is not a UID. It has 9 or 10 digits, you find it in the bottom right corner of the game.', 0],
  not_found: [404, 'No player has this UID. Compare it with the number in the bottom right corner of the game.', 60],
  profile_unavailable: [404, `The game does not show this profile, and no characters are on display. ${SHOW}`, 60],
  maintenance: [424, 'The game is down for maintenance or was just updated, so profiles cannot be read. Try again in a few hours.', 600],
  upstream_busy: [429, 'Too many people are asking right now. Wait a minute, then try again.', 60],
  upstream_fail: [500, 'Enka.Network, the site that reads profiles, could not read this one. Try again in a few minutes.', 60],
  down: [503, 'Enka.Network, the site that reads profiles, is not working right now. Try again later.', 60],
  upstream_timeout: [504, 'The game did not answer in time. Try again in a few minutes.', 60],
};
const BY_STATUS = { 400: 'wrong_uid', 404: 'not_found', 424: 'maintenance', 429: 'upstream_busy', 500: 'upstream_fail', 504: 'upstream_timeout' };

/** Answers of the last minutes, for as long as asking again would bring the same: UID -> { until, answer }. '*' holds back everybody after a 429. */
const recent = new Map();
const left = (key) => Math.ceil(((recent.get(key)?.until ?? 0) - Date.now()) / 1000);
function keep(key, seconds, answer) {
  if (recent.size > 300) recent.clear();
  recent.set(key, { until: Date.now() + seconds * 1000, answer });
  return answer;
}
function sorry(code, key, seconds) {
  const [status, error, wait] = TROUBLE[code], s = seconds ?? wait, answer = { status, body: { error, code, wait: s }, cache: 'no-store' };
  return s ? keep(key, s, answer) : answer;
}

const fields = (from, names) => Object.fromEntries(names.filter((n) => from?.[n] != null).map((n) => [n, from[n]]));
const item = (e) => (e.weapon ? { itemId: e.itemId, weapon: fields(e.weapon, ['level', 'promoteLevel', 'affixMap']) } : {
  itemId: e.itemId, reliquary: fields(e.reliquary, ['level']),
  // answers from before 2025 have no setId, there it stands in the name of the picture: UI_RelicIcon_15032_4
  flat: { setId: Number(/_(\d+)_\d+$/.exec(e.flat?.icon ?? '')?.[1]), ...fields(e.flat, ['setId', 'rankLevel', 'equipType', 'reliquaryMainstat', 'reliquarySubstats']) },
});
const character = (a) => ({
  ...fields(a, ['avatarId', 'skillDepotId', 'talentIdList', 'skillLevelMap']),
  propMap: Object.fromEntries([1002, 4001].map((k) => [k, fields(a.propMap?.[k], ['val'])])), equipList: (a.equipList ?? []).map(item),
});

/** ?uid=800000000 -> { uid, region, playerInfo, avatarInfoList, hint? }. hint: what to do when the showcase has nothing to read. */
async function uid(q, fetch) {
  const id = (q.get('uid') ?? '').replace(/\s/g, '');
  if (!/^[1-9]\d{8,9}$/.test(id)) return sorry('wrong_uid');
  if (left('*') > 0) return sorry('upstream_busy', '*', left('*'));
  if (left(id) > 0) { const { answer } = recent.get(id), s = left(id); return answer.status === 200 ? { ...answer, cache: fresh(s) } : { ...answer, body: { ...answer.body, wait: s } }; }
  let r, j;
  try {
    r = await fetch(SITE + id, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
    j = await r.json().catch(() => null); // a 429 or an error of the web server comes without JSON
  } catch { return sorry('down', id); }
  if (r.status === 429) return sorry('upstream_busy', '*', Math.min(900, Math.max(60, Number(r.headers.get('retry-after')) || 0)));
  if (!r.ok) return sorry(TROUBLE[j?.code] ? j.code : BY_STATUS[r.status] ?? 'down', id);
  if (!j?.playerInfo && !j?.avatarInfoList) return sorry('upstream_fail', id);

  const list = (j.avatarInfoList ?? []).map(character), known = !j.profileUnavailable; // Enka fills in a made-up player when the game hides the real one
  const hint = list.length ? undefined : j.playerInfo?.showAvatarInfoList?.length ? `Your characters are on display, but their details are hidden. ${SHOW}` : `Your showcase is empty. ${SHOW}`;
  const ttl = Math.min(3600, Math.max(5, Number(j.ttl) || 60));
  return keep(id, ttl, { status: 200, body: { uid: id, region: j.region, playerInfo: known ? fields(j.playerInfo, ['nickname', 'level', 'worldLevel']) : {}, avatarInfoList: list, hint }, cache: fresh(ttl) });
}
/** Vercel and the browser keep the answer until Enka would have a new one. */
function fresh(s) { return `public, max-age=${s}, s-maxage=${s}`; }
return { uid };
})();

const part_codes = (() => {
/* Gift codes that work right now. Four public lists are asked at once and put together. No account is involved and no code is ever guessed:
   checked  hoyo-codes.seria.moe (github.com/seriaati/hoyo-codes) tries every code in the real game once a day and lists only the good ones
   listed   api.ennead.cc (github.com/torikushiii/hoyoverse-api) has working and ended codes with what they give
   wiki     the page "Promotional Code" of the Genshin wiki: the day a code was found, when it ends, and of which codes only one can be used
   copy     github.com/GachaPoint/GachaPoint-Data, a file that a robot renews every three hours: also has dates, and is there when the others aren't
   A list that doesn't answer, or looks different than expected, is left out. */
const LISTS = {
  checked: 'https://hoyo-codes.seria.moe/codes?game=genshin',
  listed: 'https://api.ennead.cc/mihoyo/genshin/codes',
  wiki: 'https://genshin-impact.fandom.com/api.php?action=parse&page=Promotional_Code&prop=wikitext&format=json',
  copy: 'https://raw.githubusercontent.com/GachaPoint/GachaPoint-Data/main/promocodes.json',
};
const LINK = 'https://genshin.hoyoverse.com/en/gift?code=', DAY = 86400000;
const CODE = /^[A-Z0-9]{6,24}$/, tidy = (code) => String(code ?? '').trim().toUpperCase();

const NUMBER = '\\d{1,3}(?:[ ,.\\u00a0\\u202f]\\d{3})+|\\d+', amount = (n) => Number(n.replace(/\D/g, ''));
/** What a code gives, from '60 Primogems, 5 Adventurer's Exp', 'Primogem*60;Mora*10000' or ['Primogem ×60']: [{ name, n }]. */
function rewardsOf(what) {
  const parts = Array.isArray(what) ? what : String(what ?? '').split(/;|&|\band\b|,(?!\d{3}(?!\d))/);
  return parts.map((p) => String(p).replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '')).filter(Boolean).map((p) => {
    const front = new RegExp(`^[x×]?\\s?(${NUMBER})\\s?[x×*]?\\s(.+)$`, 'i').exec(p), back = new RegExp(`^(.+?)\\s?[x×*]\\s?(${NUMBER})$`, 'i').exec(p);
    const [name, n] = back ? [back[1].trim(), amount(back[2])] : front ? [front[2].trim(), amount(front[1])] : [p, null];
    // Only Mora comes in thousands. One list had "20000 Hero's Wit" in December 2026, so such an amount counts as unknown.
    return { name: name.replace(/^Primogems$/i, 'Primogem').replace(/^(Adventurer's Exp)\w*$/i, "Adventurer's Experience"), n: n >= 1000 && name !== 'Mora' ? null : n };
  });
}

/** hoyo-codes: { codes: [{ code, status: 'OK', rewards: 'text' }] } */
function fromChecked(j) {
  if (!Array.isArray(j?.codes)) throw new Error('No codes in the answer');
  return { active: j.codes.filter((c) => (c.status ?? 'OK') === 'OK').map((c) => ({ code: tidy(c.code), rewards: rewardsOf(c.rewards) })), ended: [] };
}
/** ennead: { active: [{ code, rewards: ['Primogem ×60'] }], inactive: [...] } */
function fromListed(j) {
  if (!Array.isArray(j?.active)) throw new Error('No codes in the answer');
  return { active: j.active.map((c) => ({ code: tidy(c.code), rewards: rewardsOf(c.rewards) })), ended: (j.inactive ?? []).map((c) => tidy(c.code)) };
}

const PLACE = { NA: 'america', EU: 'europe', SEA: 'asia', SAR: 'tw' };
/** The wiki: rows like {{Code Row|CODE1;CODE2|G|Primogem*60;Mora*10000|2026-12-16|unknown}}. Codes in one row: only one of them can be used. */
function fromWiki(j) {
  const text = j?.parse?.wikitext?.['*'], active = [];
  if (typeof text !== 'string' || !text.includes('{{Code Row')) throw new Error('No codes on the page');
  const rows = text.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, '').split(/==\s*(?:Expired|Inactive|History)/i)[0].split(/\{\{\s*Code Row\s*\|/).slice(1);
  for (const row of rows) {
    const cells = row.split('}}')[0].split('|').map((c) => c.trim()), [code, server = '', gives, found, ends = ''] = cells.filter((c) => !/^\w+\s*=/.test(c));
    if (cells.some((c) => /^notacode\s*=\s*yes/i.test(c)) || /^exp/i.test(ends)) continue;
    const where = server.toUpperCase().split(/[^A-Z]+/).filter(Boolean), all = !where.length || where.some((w) => w === 'A' || w === 'G'), only = where.map((w) => PLACE[w]).filter(Boolean);
    if (!all && !only.length) continue; // China has codes of its own
    const d = /^(\d{4}-\d\d-\d\d)(?: (\d{1,2}:\d\d))?$/.exec(ends), codes = code.split(/[;,/]/).map(tidy).filter((c) => CODE.test(c));
    for (const c of codes) active.push({
      code: c, rewards: rewardsOf(gives?.split(';')), added: /^\d{4}-\d\d-\d\d$/.test(found) ? found : null,
      until: d ? Date.parse(`${d[1]}T${(d[2] ?? '23:59').padStart(5, '0')}Z`) : null, only: all ? null : only, group: codes.length > 1 ? codes[0] : null,
    });
  }
  return { active, ended: [] };
}
/** GachaPoint: { codes: [{ game_type: 0, code, is_active, status, rewards_description_en, created_at, expires_at, expiry_confidence }] } */
function fromCopy(j) {
  if (!Array.isArray(j?.codes)) throw new Error('No codes in the file');
  const mine = j.codes.filter((c) => c.game_type === 0), on = (c) => c.is_active === true && c.status !== 'EXPIRED';
  return {
    active: mine.filter(on).map((c) => ({
      code: tidy(c.code), rewards: rewardsOf(c.rewards_description_en), added: c.created_at?.slice(0, 10) ?? null,
      until: c.expires_at && c.expiry_confidence === 'official' ? Date.parse(c.expires_at) : null, // the others are guesses
    })), ended: mine.filter((c) => !on(c)).map((c) => tidy(c.code)),
  };
}
const READ = { checked: fromChecked, listed: fromListed, wiki: fromWiki, copy: fromCopy };

/** One list of the working codes. `sure`: tried in the game, or (when that list doesn't answer) named by two lists that work apart from each other. */
function merge(got, now, server) {
  const all = new Map(), ended = new Set(Object.values(got).flatMap((g) => g.ended));
  // The wiki's amounts are typed in by people who look at them, so they go first; the others are read from web pages by programs.
  for (const from of ['wiki', 'listed', 'checked', 'copy']) for (const c of got[from]?.active ?? []) {
    if (!CODE.test(c.code)) continue;
    const k = all.get(c.code) ?? { code: c.code, rewards: [], added: null, until: null, only: null, group: null, by: [] };
    if (!k.rewards.length) k.rewards = c.rewards;
    if (c.added && (!k.added || c.added < k.added)) k.added = c.added;
    k.until ??= c.until ?? null; k.only ??= c.only ?? null; k.group ??= c.group ?? null; k.by.push(from); all.set(c.code, k);
  }
  return [...all.values()]
    .filter((c) => (c.until === null || c.until > now) && (c.by.includes('checked') || !ended.has(c.code)) && (!server || !c.only || c.only.includes(server)))
    .map(({ by, ...c }) => ({ ...c, primos: c.rewards.find((r) => r.name === 'Primogem')?.n ?? 0, sure: by.includes('checked') || (!got.checked && by.includes('wiki') && by.includes('listed')) }))
    .sort((a, b) => b.sure - a.sure || (b.added ?? '').localeCompare(a.added ?? '') || a.code.localeCompare(b.code));
}

async function ask(fetch, url) {
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; gift-code-list/1.0)', accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`);
  return r.json();
}
/** ?do=codes[&server=asia|europe|america|tw] gives { at, from: the lists that answered, link, codes: [{ code, rewards: [{ name, n }], primos,
 *  added: 'YYYY-MM-DD' or null, until (ms) or null, only: servers or null, group: only one code of a group can be used, sure }] } */
async function codes(query, fetch, now = Date.now()) {
  const names = Object.keys(LISTS), got = {};
  (await Promise.allSettled(names.map(async (n) => READ[n](await ask(fetch, LISTS[n]))))).forEach((r, i) => { if (r.status === 'fulfilled') got[names[i]] = r.value; });
  const from = Object.keys(got);
  if (!from.length) return { status: 503, body: { error: 'The lists with codes do not answer right now' }, cache: 'no-store' };
  const keep = from.length === names.length ? 1800 : 300; // with a list missing, ask again sooner
  return { status: 200, body: { at: now, from, link: LINK, codes: merge(got, now, query?.get('server')) }, cache: `public, max-age=300, s-maxage=${keep}, stale-while-revalidate=${DAY / 1000}` };
}
return { rewardsOf, fromChecked, fromListed, fromWiki, fromCopy, merge, codes };
})();

const part_news = (() => {
/* Banners, events and the big fights that are on now, with the moment they end. Three open places are asked at once, none needs a login:
   calendar  api.ennead.cc (github.com/torikushiii/hoyoverse-api) passes on HoYoLAB's own event calendar, with exact times
   notices   the game's notice board, the same one the game shows; it is asked for the right server
   robot     github.com/UIGF-org/CurrentBannerWatcher (MIT): the banners a robot reads from the notices, in one small file
   The first that answers is used, the others fill in what it doesn't know. If nobody answers there is no news, and nothing is made up. */
const CALENDAR = 'https://api.ennead.cc/mihoyo/genshin/calendar?lang=en-us', ROBOT = 'https://raw.githubusercontent.com/UIGF-org/CurrentBannerWatcher/main/banner-data.json';
const HOUR = 3600000, DAY = 24 * HOUR;
const HOURS = { asia: 8, europe: 1, america: -5, tw: 8 }, REGION = { asia: 'os_asia', europe: 'os_euro', america: 'os_usa', tw: 'os_cht' };
// The notice board wants the number of a player; this one belongs to nobody and all projects that read the board use one like it.
const board = (what, server) => `https://sg-hk4e-api.hoyoverse.com/common/hk4e_global/announcement/api/${what}?game=hk4e&game_biz=hk4e_global&lang=en&bundle_id=hk4e_global&platform=pc&region=${REGION[server]}&level=55&uid=100000000`;

/** '2026/12/15 14:59' or '2026-12-15 14:59:59' on a clock so many hours from UTC, as milliseconds. */
const moment = (text, hours) => { const m = /(\d{4})[/-](\d\d?)[/-](\d\d?) (\d\d?):(\d\d)/.exec(text ?? ''); return m ? Date.UTC(m[1], m[2] - 1, m[3], m[4] - hours, m[5]) : null; };

/** ennead's calendar: { events, banners, challenges } with seconds as times. */
function fromCalendar(j, server = 'asia') {
  if (!Array.isArray(j?.banners) || !Array.isArray(j.events)) throw new Error('No calendar in the answer');
  // The times are those of one server, Asia until now. The Abyss and the Theater change at 04:00, which tells whose clock it is.
  const four = (j.challenges ?? []).find((c) => c.start_time), zone = four ? ((40 - new Date(four.start_time * 1000).getUTCHours()) % 24) - 12 : 8;
  // Everything follows each server's own clock, except a new version: it comes for everybody at once, at 07:00 in Asia in this calendar.
  const time = (s) => (!s ? null : zone === 8 && s % 86400 === 23 * 3600 ? s * 1000 : s * 1000 + (zone - HOURS[server]) * HOUR);
  const primos = (e) => [e.special_reward, ...(e.rewards ?? [])].reduce((sum, r) => sum + (r?.name === 'Primogem' ? r.amount || 0 : 0), 0);
  const who = ({ id, name, icon }) => ({ id, name, icon }), span = (x) => ({ from: time(x.start_time), until: time(x.end_time) });
  const FIGHT = { ActTypeTower: 'abyss', ActTypeRoleCombat: 'theater', ActTypeHardChallenge: 'onslaught' };
  return {
    banners: j.banners.map((b) => {
      const all = [...(b.characters ?? []), ...(b.weapons ?? [])], stars = (n) => all.filter((x) => x.rarity === n).map(who);
      return { kind: /chronicled|lightrace/i.test(b.name) ? 'choice' : b.characters?.length ? 'character' : 'weapon', title: null, version: b.version ?? null, five: stars(5), four: stars(4), ...span(b) };
    }),
    events: j.events.filter((e) => !FIGHT[e.type_name]).map((e) => ({ name: e.name, primos: primos(e), double: e.type_name === 'ActTypeDouble', ...span(e) })),
    fights: [...(j.challenges ?? []), ...j.events].filter((e) => FIGHT[e.type_name]).map((e) => ({ id: FIGHT[e.type_name], primos: primos(e), ...span(e) })),
  };
}

const ELEMENT = 'Pyro|Hydro|Anemo|Electro|Dendro|Cryo|Geo', WEAPON = 'Sword|Claymore|Polearm|Bow|Catalyst';
/** The words of a notice, line by line. Times look like <t class="t_lc">...</t>: t_lc is the clock of the server, t_gl (here marked @8) is UTC+8 for all. */
const words = (html) => String(html ?? '')
  .replace(/(?:&lt;|<)t class="(t_\w+)"[^>&]*(?:&gt;|>)([^<&]*)(?:&lt;|<)\/t(?:&gt;|>)/g, (_, kind, time) => (kind === 't_gl' ? `${time}@8` : time))
  .replace(/<\/(?:p|td|tr|div|li|h\d)>|<br[^>]*>/gi, '\n').replace(/<[^>]*>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&quot;|[“”]/g, '"').replace(/&#39;|’/g, "'").replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').replace(/ ?\n\s*/g, '\n').trim();
const TIME = '\\d{4}/\\d\\d?/\\d\\d? \\d\\d?:\\d\\d(?:@8)?', SPAN = new RegExp(`(After the Version [\\d.]+ update|${TIME})\\s*[–—-]\\s*(${TIME})`);

/** The game's notice board: the list says what a notice is, the contents have the times in their text. */
function fromNotices(list, contents, server = 'asia') {
  if (!Array.isArray(list?.data?.list) || !Array.isArray(contents?.data?.list)) throw new Error('No notices in the answer');
  const text = new Map(contents.data.list.map((c) => [c.ann_id, words(c.content)])), read = (t) => moment(t, /@8/.test(t) ? 8 : HOURS[server]);
  const banners = [], events = [], fights = [];
  for (const a of list.data.list.filter((g) => g.type_id === 1).flatMap((g) => g.list)) { // 1: wishes and events
    const body = text.get(a.ann_id) ?? '', at = body.search(/Duration/), m = at < 0 ? null : SPAN.exec(body.slice(at, at + 400)), title = words(a.title);
    const from = m ? read(m[1]) : null, until = m ? read(m[2]) : moment(a.end_time, list.data.timezone ?? HOURS[server]);
    if (/^Event Wish/i.test(title)) {
      const table = body.split(/[●※]/)[0], named = (of) => [...table.matchAll(new RegExp(`^(?:"[^"]*" ?)?([^"(\\n]+?) ?\\((?:${of})\\)`, 'gm'))].map((x) => ({ name: x[1].trim() }));
      const people = named(ELEMENT), arms = named(WEAPON), kind = /Chronicled|Lightrace/i.test(title) ? 'choice' : people.length ? 'character' : 'weapon', first = { character: 1, weapon: 2 }[kind] ?? Infinity;
      const all = [...people, ...arms]; if (all.length) banners.push({ kind, title: /"([^"]+)"/.exec(title)?.[1] ?? null, version: /Version ([\d.]+) update/.exec(body)?.[1] ?? null, five: all.slice(0, first), four: all.slice(first), from, until });
    } else if (/^Stygian Onslaught/i.test(title)) fights.push({ id: 'onslaught', primos: null, from, until });
    else if (!/bundle|top-?up|battle pass|bequeathed bounty/i.test(title)) events.push({ name: words(a.subtitle) || title, primos: null, double: /double/i.test(title), from, until });
  }
  return { banners, events, fights };
}

/** The robot's file: { number: { UIGF_pool_type, UpOrangeList: [ids], start_time, end_time, version_number, order_number, 'en-us': { banner_name } } } */
function fromRobot(j, server = 'asia') {
  const KIND = { 301: 'character', 400: 'character', 302: 'weapon', 500: 'choice' }, ids = (l) => (l ?? []).map((id) => ({ id }));
  const all = Object.values(j ?? {}).filter((b) => KIND[b?.UIGF_pool_type]);
  if (!all.length) throw new Error('No banners in the file');
  return {
    banners: all.map((b) => ({ // the first banners of a version start with the update, at one moment for everybody
      kind: KIND[b.UIGF_pool_type], title: b['en-us']?.banner_name ?? null, version: b.version_number ?? null, five: ids(b.UpOrangeList), four: ids(b.UpPurpleList),
      from: moment(b.start_time, b.order_number === 1 ? 8 : HOURS[server]), until: moment(b.end_time, HOURS[server]),
    })), events: [], fights: [],
  };
}

const same = (a, b) => (a.title && a.title === b.title) || a.five.some((x) => b.five.some((y) => (x.id && x.id === y.id) || (x.name && x.name === y.name)));
/** Puts the answers together and leaves out what is over. */
function merge(got, now) {
  const on = (x) => x.until === null || x.until > now, lists = [got.calendar, got.notices, got.robot].filter(Boolean);
  const banners = (lists.map((l) => l.banners.filter(on)).find((l) => l.length) ?? []).map((b) => {
    const twins = lists.flatMap((l) => l.banners).filter((o) => o !== b && o.kind === b.kind && same(b, o));
    const more = (k) => b[k] ?? twins.find((o) => o[k])?.[k] ?? null;
    return { ...b, title: more('title'), version: more('version'), from: more('from') };
  });
  const known = new Map((got.notices?.events ?? []).map((e) => [e.name.toLowerCase(), e]));
  const events = (got.calendar ? got.calendar.events.map((e) => { // an event that hasn't started has no times in the calendar, but often a notice
    const n = known.get(e.name.toLowerCase()); return e.until === null && n ? { ...e, from: n.from, until: n.until } : e;
  }) : got.notices?.events.filter((e) => e.until - now < 60 * DAY) ?? []).filter(on); // longer: things for new players
  return { banners, events: events.sort((a, b) => (a.until ?? Infinity) - (b.until ?? Infinity)), fights: (got.calendar?.fights ?? got.notices?.fights ?? []).filter(on) };
}

async function ask(fetch, url) {
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; event-calendar/1.0)', accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`);
  return r.json();
}
/** ?do=news[&server=asia|europe|america|tw] gives { at, server, from: who answered, version, banners: [{ kind: 'character'|'weapon'|'choice', title,
 *  version, five: [{ id, name, icon }], four, from, until }], events: [{ name, primos, double, from, until }], fights: [{ id: 'abyss'|'theater'|'onslaught',
 *  primos, from, until }] }. Times are milliseconds; null = not known yet. From `robot` alone only ids are known, not names. The answer
 *  can be a few hours old, so the app has to compare `until` with its own clock. */
async function news(query, fetch, now = Date.now()) {
  const want = query?.get('server'), server = Object.hasOwn(HOURS, want ?? '') ? want : 'asia', got = {};
  const ways = {
    calendar: async () => fromCalendar(await ask(fetch, CALENDAR), server),
    notices: async () => fromNotices(...(await Promise.all(['getAnnList', 'getAnnContent'].map((w) => ask(fetch, board(w, server))))), server),
    robot: async () => fromRobot(await ask(fetch, ROBOT), server),
  };
  await Promise.all(Object.entries(ways).map(async ([k, way]) => { try { got[k] = await way(); } catch { /* left out */ } }));
  const from = Object.keys(ways).filter((k) => got[k]);
  if (!from.length) return { status: 503, body: { error: 'Nobody who knows the banners answers right now' }, cache: 'no-store' };
  const all = merge(got, now), version = all.banners.find((b) => b.version)?.version ?? null;
  return { status: 200, body: { at: now, server, from, version, ...all }, cache: `public, max-age=300, s-maxage=${got.calendar ? 3600 : 600}, stale-while-revalidate=${DAY / 1000}` };
}
return { fromCalendar, fromNotices, fromRobot, merge, news };
})();

const part_index = (() => {

const { PARTS: mapParts } = part_map;
const { uid } = part_uid;
const { codes } = part_codes;
const { news } = part_news;

const PARTS = { ...mapParts, uid, codes, news };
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
