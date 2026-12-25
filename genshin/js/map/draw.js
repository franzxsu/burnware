// Draws the map on a canvas: the official pictures, the things on it, the course to the next one and where the player is.
import { url } from './tiles.js';
const HOST = { h: (m, n) => `https://act-webstatic.hoyoverse.com/map_manage/map/${m.id}/${m.v}/${n}.webp`, m: (m, n) => `https://act-webstatic.mihoyo.com/ys-map-op/map/${m.id}/${m.v}/${n}.webp` };
const VOID = '#0b1620', COURSE = '#de0e79', INK = '#0a222b', clamp = (v, a, b) => Math.min(b, Math.max(a, v)), TAU = 2 * Math.PI;

export function painter(canvas) {
  const pen = canvas.getContext('2d'), tiles = new Map(), icons = new Map(), sprites = new Map(); let w = 0, h = 0, dpr = 1, asked = 0, proxy = false, onready = () => {};
  const view = { m: null, x: 0, y: 0, z: 1.35 };
  const load = (src, back) => { const i = new Image(); i.decoding = 'async'; i.referrerPolicy = 'no-referrer'; const e = { i, ok: false }; i.onload = () => { e.ok = i.naturalWidth > 1; onready(); }; i.onerror = () => { if (back) { const b = back; back = null; i.src = b(); } else e.bad = true; }; i.src = src; return e; };
  function tile(m, k, x, y) {
    const key = `${m.id} ${k} ${x} ${y}`; let e = tiles.get(key); if (e) { tiles.delete(key); tiles.set(key, e); return e; }
    if (x < 0 || y < 0 || x * 256 * 2 ** k >= m.total[0] || y * 256 * 2 ** k >= m.total[1]) return null;
    const n = `${x}_${y}_${k ? 'N' : 'P'}${k}`, own = () => { proxy = true; return url({ do: 'tile', s: m.from, id: m.id, v: m.v, k, x, y }); };
    e = proxy || !HOST[m.from] ? load(own()) : load(HOST[m.from](m, n), own); tiles.set(key, e); while (tiles.size > 260) tiles.delete(tiles.keys().next().value); return e;
  }
  /** Screen place (CSS pixels) of a place on the map, and back. */
  const at = (x, y) => [(x - view.x) * view.z + w / 2, (y - view.y) * view.z + h / 2], from = (sx, sy) => [(sx - w / 2) / view.z + view.x, (sy - h / 2) / view.z + view.y];

  function ground(floor) {
    const { m } = view, z = view.z * dpr, k = clamp(Math.ceil(Math.log2(1 / z) - 0.35), 0, 4), step = 256 * 2 ** k, X = view.x + m.origin[0], Y = view.y + m.origin[1], hw = w / 2 / view.z, hh = h / 2 / view.z;
    for (let ty = Math.floor((Y - hh) / step); ty * step < Y + hh; ty++) for (let tx = Math.floor((X - hw) / step); tx * step < X + hw; tx++) {
      const sx = Math.round(((tx * step - X) * view.z + w / 2) * dpr), sy = Math.round(((ty * step - Y) * view.z + h / 2) * dpr), ex = Math.round((((tx + 1) * step - X) * view.z + w / 2) * dpr), ey = Math.round((((ty + 1) * step - Y) * view.z + h / 2) * dpr), t = tile(m, k, tx, ty);
      if (t?.ok) { pen.drawImage(t.i, sx, sy, ex - sx, ey - sy); continue; }
      for (let q = k + 1; q <= 4; q++) { const f = 2 ** (q - k), px = Math.floor(tx / f), py = Math.floor(ty / f), p = q === k + 1 || q === 4 ? tile(m, q, px, py) : tiles.get(`${m.id} ${q} ${px} ${py}`); if (p?.ok) { const s = 256 / f; pen.drawImage(p.i, (tx - px * f) * s, (ty - py * f) * s, s, s, sx, sy, ex - sx, ey - sy); break; } }
    }
    if (floor) { pen.fillStyle = 'rgba(4,14,19,.62)'; pen.fillRect(0, 0, canvas.width, canvas.height); let e = icons.get(floor.url); if (!e) icons.set(floor.url, e = load(floor.url, () => url({ do: 'floor', u: floor.url }))); if (e.ok) { const [a, b] = at(floor.box[0], floor.box[1]), [c, d] = at(floor.box[2], floor.box[3]); pen.drawImage(e.i, a * dpr, b * dpr, (c - a) * dpr, (d - b) * dpr); } }
  }
  /** A plain drawing of our own, when the official icon doesn't load. */
  function glyph(g, kind, r, colour) {
    g.fillStyle = colour; g.beginPath();
    if (kind.group === 13) { g.moveTo(-r, -r * 0.1); g.bezierCurveTo(-r, -r, r, -r, r, -r * 0.1); g.closePath(); g.rect(-r, r * 0.05, 2 * r, r * 0.75); } // a chest
    else if (kind.way) { g.moveTo(0, -r); g.lineTo(r * 0.72, 0); g.lineTo(0, r); g.lineTo(-r * 0.72, 0); g.closePath(); }
    else { g.moveTo(0, -r); g.bezierCurveTo(r * 0.3, -r * 0.4, r * 0.8, 0, r * 0.8, r * 0.3); g.arc(0, r * 0.3, r * 0.8, 0, Math.PI); g.bezierCurveTo(-r * 0.8, 0, -r * 0.3, -r * 0.4, 0, -r); }
    g.fill();
  }
  /** A kind's marker, drawn once and then copied. style: 'todo' | 'next' | 'way' | 'got' | 'cave' */
  function sprite(kind, style) {
    let e = icons.get(kind.icon); if (!e) icons.set(kind.icon, e = load(kind.icon)); const key = `${kind.id} ${style} ${e.ok}${e.bad ?? ''} ${dpr}`; let s = sprites.get(key); if (s) return s;
    const r = style === 'next' ? 25 : style === 'way' ? 15 : 18, c = canvas.ownerDocument.createElement('canvas'), n = Math.ceil((r + 4) * 2 * dpr), g = c.getContext('2d'); c.width = c.height = n; g.scale(dpr, dpr); g.translate(r + 4, r + 4);
    const disc = (R, f) => { g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fillStyle = f; g.fill(); };
    if (style === 'way') { disc(r, '#fff'); disc(r - 2, '#103440'); } else { disc(r + 2, 'rgba(255,255,255,.75)'); disc(r, COURSE); disc(r - (style === 'next' ? 5 : 3), '#fff'); }
    if (e.ok) { const q = r * (style === 'way' ? 1.35 : 1.42), f = q / Math.max(e.i.naturalWidth, e.i.naturalHeight); g.imageSmoothingQuality = 'high'; g.drawImage(e.i, -e.i.naturalWidth * f / 2, -e.i.naturalHeight * f / 2, e.i.naturalWidth * f, e.i.naturalHeight * f); }
    else if (e.bad) glyph(g, kind, r * (style === 'way' ? 0.5 : 0.52), style === 'way' ? '#fff' : INK);
    if (style === 'cave') { g.beginPath(); g.arc(r * 0.72, r * 0.72, 7, 0, TAU); g.fillStyle = '#103440'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(r * 0.72 - 3, r * 0.72 - 1.5); g.lineTo(r * 0.72, r * 0.72 + 2); g.lineTo(r * 0.72 + 3, r * 0.72 - 1.5); g.stroke(); }
    s = { c, r: r + 4 }; if (sprites.size > 400) sprites.clear(); sprites.set(key, s); return s;
  }
  function course(points) {
    if (points.length < 2) return; pen.lineJoin = pen.lineCap = 'round';
    for (const [c, l] of [['rgba(255,255,255,.92)', 9], [COURSE, 5]]) { pen.strokeStyle = c; pen.lineWidth = l * dpr; pen.beginPath(); points.forEach(([x, y], i) => (i ? pen.lineTo(x * dpr, y * dpr) : pen.moveTo(x * dpr, y * dpr))); pen.stroke(); }
  }
  /** The numbers of a route, like the controls on an orienteering map. */
  function numbers(stops) {
    pen.font = `800 ${17 * dpr}px "National Park", sans-serif`; pen.textAlign = 'left'; pen.textBaseline = 'middle'; pen.lineJoin = 'round';
    stops.forEach((p, i) => { const [x, y] = at(p.x, p.y); if (x < -40 || y < -40 || x > w + 40 || y > h + 40) return; const X = (x + (i ? 19 : 27)) * dpr, Y = (y - 15) * dpr, t = String(p.n); pen.lineWidth = 5 * dpr; pen.strokeStyle = '#fff'; pen.strokeText(t, X, Y); pen.fillStyle = COURSE; pen.fillText(t, X, Y); });
  }
  /** o: { land, me: { x, y, deg, sure }, target, route: { lines: [[{ x, y }]], stops: [{ x, y, n }] }, floor, showGot } */
  function paint(o) {
    if (!view.m || !w) return; pen.setTransform(1, 0, 0, 1, 0, 0); pen.fillStyle = VOID; pen.fillRect(0, 0, canvas.width, canvas.height); pen.imageSmoothingQuality = 'high'; ground(o.floor);
    const { land, me, target, route } = o, hw = w / 2 / view.z + 30, hh = h / 2 / view.z + 30;
    if (route) for (const l of route.lines) course(l.map((p) => at(p.x, p.y)));
    else if (me && target) { const [ax, ay] = at(me.x, me.y), [bx, by] = at(target.x, target.y), d = Math.hypot(bx - ax, by - ay); if (d > 46) { const ux = (bx - ax) / d, uy = (by - ay) / d; course([[ax + ux * 20, ay + uy * 20], [bx - ux * 28, by - uy * 28]]); } }
    if (land) {
      const small = view.z < 0.42, ways = [], got = [], todo = [];
      for (const p of land.inside(view.x - hw, view.y - hh, view.x + hw, view.y + hh)) { const k = land.kinds.get(p.k); if (k.way) ways.push([p, k]); else if (land.has(p)) { if (o.showGot) got.push([p, k]); } else if (p !== target) todo.push([p, k]); }
      const put = (p, k, style, alpha = 1) => { const [x, y] = at(p.x, p.y), s = sprite(k, style); pen.globalAlpha = alpha; pen.drawImage(s.c, Math.round((x - s.r) * dpr), Math.round((y - s.r) * dpr)); pen.globalAlpha = 1; };
      const dot = (p, f, r) => { const [x, y] = at(p.x, p.y); pen.beginPath(); pen.arc(x * dpr, y * dpr, (r + 1.5) * dpr, 0, TAU); pen.fillStyle = '#fff'; pen.fill(); pen.beginPath(); pen.arc(x * dpr, y * dpr, r * dpr, 0, TAU); pen.fillStyle = f; pen.fill(); };
      if (small) { if (view.z > 0.16) for (const [p] of ways) dot(p, '#103440', 2.5); if (view.z > 0.16) for (const [p] of todo) dot(p, COURSE, 4); else { const r = clamp(view.z * 15, 1.1, 2.4); pen.fillStyle = COURSE; for (const [p] of todo) { const [x, y] = at(p.x, p.y); pen.beginPath(); pen.arc(x * dpr, y * dpr, r * dpr, 0, TAU); pen.fill(); } } }
      else { for (const [p, k] of ways) put(p, k, 'way'); for (const [p, k] of got) put(p, k, 'got', 0.4); for (const [p, k] of todo) put(p, k, p.floor || p.sign === 1 ? 'cave' : 'todo', !p.floor || o.floor?.id === p.floor ? 1 : 0.72); }
      if (target) put(target, land.kinds.get(target.k), 'next'); if (route && view.z > 0.3) numbers(route.stops);
    }
    if (me) {
      const [x, y] = at(me.x, me.y); pen.setTransform(dpr, 0, 0, dpr, x * dpr, y * dpr); pen.globalAlpha = me.sure === false ? 0.6 : 1; pen.beginPath(); pen.arc(0, 0, 15.5, 0, TAU); pen.fillStyle = '#fff'; pen.fill(); pen.beginPath(); pen.arc(0, 0, 13, 0, TAU); pen.fillStyle = INK; pen.fill(); pen.fillStyle = '#fff';
      pen.beginPath(); if (me.deg == null) pen.arc(0, 0, 5, 0, TAU); else { pen.rotate(me.deg * Math.PI / 180); pen.moveTo(0, -9.5); pen.lineTo(6.5, 6.5); pen.lineTo(0, 3); pen.lineTo(-6.5, 6.5); pen.closePath(); } pen.fill(); pen.setTransform(1, 0, 0, 1, 0, 0); pen.globalAlpha = 1;
    }
  }
  return {
    view, at, from, paint, set onready(f) { onready = () => { if (!asked) asked = setTimeout(() => { asked = 0; f(); }, 30); }; },
    size() { const b = canvas.getBoundingClientRect(), r = clamp(canvas.ownerDocument.defaultView?.devicePixelRatio || 1, 1, 3), W = Math.round(b.width * r), H = Math.round(b.height * r); w = b.width; h = b.height; dpr = r; if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; return true; } return false; },
    get w() { return w; }, get h() { return h; },
  };
}
