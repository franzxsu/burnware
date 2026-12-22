// Measuring a room: how high you hold the phone, then every corner, then doors and windows.
import { focal } from './camera.js';
import { FONT, size, surface } from './draw.js';
import { Lift } from './feel.js';
import { Lens } from './lens.js';
import { RAD, area, axes, clamp, dist, meet, simple, slerp, sub, wrap } from './math.js';
import { refused, wake } from './phone.js';
import { addRoom, readSize, small, smallUnit } from './plan.js';
import { freeAt, makeRoom, newId, settleHoles } from './shape.js';
import { KNOWN, finish, quick, solve, stand } from './solve.js';
import { S, saveSet } from './store.js';
import { $, act, buzz, close, html, icon, open, put, say } from './ui.js';

const el = $('#scan'), RING = 58; let Z = null, video, over, ctx, raf = 0;
const seconds = (e) => (e.timeStamp > 0 ? e.timeStamp : performance.now()) / 1000;

// ---------- before it starts ----------
export function measure() {
  if (!matchMedia('(any-pointer: coarse)').matches) { refused(true); return; }
  if (S.set.seen) { begin(); return; }
  open(html`<div class="sh"><div class="sheethead"><h2>How it works</h2><button data-do="shut" class="ib" aria-label="Close">${icon.close}</button></div><ol><li>Put your phone flat on the floor, then pick it up. That tells it how high you hold it.</li><li>Stand in the middle of the room and turn on the spot.</li><li>Tap at every corner where two walls meet the floor, in order, all the way around. If furniture is in the way, switch to the ceiling.</li></ol><p>Your phone will ask for motion and for the camera. The picture never leaves your phone.</p><button data-do="scan" class="go wide">Start</button></div>`);
}
act('scan', () => begin());
async function begin() {
  shell(); close(); const me = Z = { step: 'wait', feel: null, taps: [], n: 0, top: false, roof: null, carry: null, holes: [], one: null, shown: null, seen: 0, lens: new Lens(S.set.fov, S.set.late), fov: S.set.fov, d: [0, 0, 0] };
  const got = await wake(video, () => { if (Z === me && Z.step === 'lift') lifted(); }, () => Z === me); if (Z !== me) return; if (!got) { stop(); return; }
  Z.feel = got.feel; Z.off = got.stop; saveSet({ seen: true }); resize(); Z.step = 'lift'; Z.lift = new Lift(Z.feel); lifting(); setTimeout(() => { if (Z === me && Z.step === 'lift' && !Z.feel.moves) { Z.typing = true; lifting(); } }, 1800); raf = requestAnimationFrame(frame);
}
function shell() {
  put(el, html`<video playsinline muted autoplay hidden></video><canvas class="over" aria-hidden="true"></canvas><div class="hud"><header><p class="tip" role="status"></p><button data-do="stopscan" class="ib" aria-label="Stop measuring">${icon.close}</button></header><canvas class="mini" aria-hidden="true"></canvas><div class="ctl"></div></div><div class="lift" hidden></div>`);
  el.hidden = false; document.body.classList.add('scanning'); video = $('video', el); over = $('.over', el); ctx = over.getContext('2d');
}
function stop() { cancelAnimationFrame(raf); Z?.off?.(); Z = null; el.hidden = true; el.replaceChildren(); document.body.classList.remove('scanning'); }
act('stopscan', () => { if (Z?.n > 1 && Z.step !== 'done') { open(html`<div class="sh"><h2>Stop measuring?</h2><p>The corners you’ve tapped so far will be lost.</p><button data-do="reallystop" class="go wide">Stop</button><button data-do="shut" class="alt wide gap">Keep going</button></div>`); return; } stop(); });
act('reallystop', () => { close(); stop(); });

// ---------- step 1: how high ----------
function lifted() { const l = Z.lift; if (l.step(Z.feel.t)) { if (l.state === 'done' || l.state === 'ready') buzz(); lifting(); } else if (l.state === 'going') { const b = $('.lift b', el); if (b) { const z = clamp(l.live, 0, 2.3); b.textContent = size(z); $('.lift .ph1', el)?.setAttribute('transform', `translate(0 ${-z * 62}) rotate(${-90 * clamp(z / 0.8, 0, 1)} 120 176)`); } } }
function lifting() {
  const l = Z.lift, box = $('.lift', el), s = l.state, typed = Z.typing; box.hidden = false;
  const art = (up) => html`<svg viewBox="0 0 240 200" aria-hidden="true"><path class="floor" d="M10 184h220"/><g class="ph1" transform="${up ? 'translate(0 -88) rotate(-90 120 176)' : ''}"><rect x="84" y="170" width="72" height="11" rx="4"/></g>${s === 'ready' ? html`<path class="arrow" d="M120 150V84M100 104l20-22 20 22"/>` : ''}</svg>`;
  if (typed) { put(box, html`<div><h2>How high do you hold the phone?</h2><p>Measure from the floor to the phone while you hold it like a camera. No tape? Your own height minus 30 cm is close.</p><form class="high"><label class="num"><span>Height</span><span class="in"><input name="h" type="text" inputmode="decimal" autocomplete="off" value="${small(S.set.height ?? 1.4)}"><i>${smallUnit()}</i></span></label><button class="go wide">Next</button></form></div>`); return; }
  put(box, html`<div>${art(s === 'done')}${s === 'done' ? html`<b>${size(l.height)}</b><h2>That’s how high you hold it</h2><p>Keep holding it like that, and stand in the middle of the room.</p><button data-do="heightok" class="go wide">Next</button><button data-do="heightagain" class="alt wide gap">Try again</button>` : s === 'lost' ? html`<h2>That didn’t work</h2><p>Put it flat on the floor again, wait for it to say so, and then pick it up in one go.</p><button data-do="heightagain" class="go wide">Try again</button>` : s === 'ready' ? html`<h2>Now pick it up</h2><p>Hold it in front of you with both hands, like you’re taking a picture, and keep it still for a second.</p>` : s === 'going' ? html`<b>0.00 m</b><h2>Hold it like you’re taking a picture</h2><p>Then keep it still for a second.</p>` : html`<h2>Put your phone flat on the floor</h2><p>Screen up. It will tell you when to pick it up.</p>`}${s === 'done' ? '' : html`<button data-do="typeheight" class="link">Type the height instead</button>`}</div>`);
}
act('heightagain', () => { Z.lift.again(); lifting(); }); act('typeheight', () => { Z.typing = true; lifting(); });
act('heightok', () => { const l = Z.lift; start([l.height, l.off, l.el], true); });
document.addEventListener('submit', (e) => { const f = e.target.closest('.high'); if (!f || !Z) return; e.preventDefault(); const h = readSize(f.elements.h.value, true); if (!h || h < 0.4 || h > 2.4) { say('Type a height between 40 and 240 cm.'); return; } start([h, 0.04, -30 * RAD], false); });
function start(height, lifted_) { Z.height = height; Z.lifted = lifted_; Z.step = 'corners'; saveSet({ height: height[0], heightAt: Date.now() }); $('.lift', el).hidden = true; if (!lifted_) Z.feel.forget(); buttons(); }

// ---------- where things are, as far as known ----------
const grip = () => Z.got?.grip ?? { reach: KNOWN.reach[0], dip: KNOWN.dip[0], height: Z.height[0], level: Z.height[2], tilt: 0 };
const lens = (az, el_) => add3(stand(grip(), az, el_), Z.d); const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const input = (corners, square) => ({ taps: Z.taps, corners, height: Z.height, ceiling: null, square });
/** Works out the corners so far. */
function think() { Z.got = Z.n ? solve(input(Z.n, false)) : null; Z.d = Z.got?.last ?? [0, 0, 0]; if (Z.got?.roof) Z.roof = Z.got.roof; }
const target = (a) => quick(grip(), a.az, a.el, Z.top ? Z.roof : null, Z.d);

// ---------- step 2: corners. Step 3: doors and windows ----------
const steady = (a) => { if (!a) return false; if (a.speed > 22 * RAD) { hint('Hold it still for a moment, then tap.'); return false; } return true; };
function shoot(at) {
  if (!Z || (Z.step !== 'corners' && Z.step !== 'holes') || performance.now() - Z.shot < 400) return; Z.shot = performance.now(); const f = Z.feel, a = f.aim(at); if (!steady(a)) return; if (Z.step === 'holes') { point(a); return; }
  const high = Z.top || Z.pair; if (!high && a.el > -4 * RAD) { hint('Aim lower, at the floor where the two walls end.'); return; } if (high && a.el < 4 * RAD) { hint('Aim up, at the ceiling.'); return; }
  const last = Z.got?.pts.at(-1), here = last && !Z.pair && !Z.near && target(a); if (here && dist(here, last) < 0.12) { hint('That’s the corner you just tapped. Turn to the next one.'); return; }
  let m = f.since(); if (Z.carry !== null && m) m = Z.carry ? [m[0] + Z.carry[0], m[1] + Z.carry[1], m[2] + Z.carry[2], Math.hypot(m[3], Z.carry[3]), Math.hypot(m[4], Z.carry[4])] : null;
  if (!Z.taps.length && Z.lifted) { if (m && Math.abs(m[2]) < 0.3 && m[4] < 0.06) Z.height = [Z.height[0] + m[2], Math.hypot(Z.height[1], m[4]), clamp(a.el, -60 * RAD, 0)]; Z.lifted = false; }
  const closing = Z.near && !Z.pair, c = Z.pair ? Z.n - 1 : closing ? 0 : Z.n; Z.taps.push({ c, top: high, az: a.az, el: a.el, t: f.t, move: Z.taps.length ? m : null }); Z.carry = null; buzz(); Z.lens.start(a);
  if (Z.pair) { Z.pair = false; Z.top = true; think(); if (!(Z.roof > 1.6 && Z.roof < 8)) { back(); Z.top = false; hint('That didn’t look like the ceiling above the last corner. Try once more.'); } else hint(`The ceiling is ${size(Z.roof)} high. Go on with the ceiling corners.`); buttons(); return; }
  if (closing) { finished(); return; } Z.n++; think(); buttons();
}
/** Takes the last tap back. */
function back() { const t = Z.taps.pop(); if (!t) return; Z.carry = t.move ?? false; if (!Z.taps.some((o) => o.c === t.c)) Z.n--; if (!Z.taps.some((o) => o.top)) { Z.roof = null; Z.top = false; } think(); }
act('unshoot', () => { if (Z.step === 'holes') { if (Z.one) Z.one = null; else if (Z.holes.length) Z.holes.pop(); else { Z.step = 'corners'; Z.got = null; const l = Z.taps.at(-1); if (l && Z.taps.filter((t) => t.c === l.c).length > 1 && !l.top) Z.taps.pop(); Z.taps = Z.before ?? Z.taps; think(); } } else back(); Z.pair = false; buttons(); });
act('ceiling', () => { if (Z.top) Z.top = false; else if (Z.roof) Z.top = true; else if (!Z.n) hint('Tap one corner at the floor first. After that you can use the ceiling.'); else { Z.pair = !Z.pair; } buttons(); });
act('finish', () => { if (Z.step === 'corners') finished(); else save(); });
function finished() {
  let n = Z.n; Z.before = [...Z.taps];
  if (n === 3 && !Z.taps.some((t, i) => i > 2 && t.c === 0)) { const [a, b, c] = Z.got.pts, u = sub(a, b), v = sub(c, b), w = Math.abs(wrap(Math.atan2(u[1], u[0]) - Math.atan2(v[1], v[0]))); if (w > 68 * RAD && w < 112 * RAD) { n = 4; Z.guess = true; } }
  const r = finish(input(n, 'auto')); if (!r || area(r.pts) < 0.5 || !simple(r.pts)) { hint(r && !simple(r.pts) ? 'Some walls cross each other. Take corners back, then tap them in order, all the way around.' : 'Those corners don’t make a room. Take the last one back and try again.'); Z.guess = false; return; }
  Z.got = r; Z.d = r.last; Z.step = 'holes'; Z.near = false; Z.top = false; buttons(); hint(Z.guess ? `Three corners, so it’s a rectangle: ${surface(area(r.pts))}.` : `That’s the room: ${surface(area(r.pts))}.`);
}
/** Where the aim meets a wall: which one, how far along, how high. */
function onWall(a, only) {
  const c = lens(a.az, a.el), far = [c[0] + 40 * Math.cos(a.az), c[1] + 40 * Math.sin(a.az)], pts = Z.got.pts, n = pts.length; let best = null;
  for (let i = 0; i < n; i++) { if (only != null && i !== only) continue; const p = pts[i], q = pts[(i + 1) % n], m = meet(c, far, p, q); if (!m || m[0] <= 0) continue; const l = dist(p, q), s = m[1] * l; if (only == null && (s < -0.25 || s > l + 0.25)) continue; if (!best || m[0] < best.m) best = { m: m[0], i, s: clamp(s, 0, l), l, z: c[2] + m[0] * 40 * Math.tan(a.el + (grip().tilt ?? 0)) }; }
  return best;
}
act('hole', (b) => { Z.kind = Z.kind === b.dataset.v ? null : b.dataset.v; Z.one = null; buttons(); });
function point(a) {
  if (!Z.kind) { hint('Pick Door or Window first, or finish.'); return; } const w = onWall(a, Z.one?.i); if (!w) { hint('Aim at a wall.'); return; } buzz(); if (!Z.one) { Z.one = w; buttons(); return; }
  const p = Z.one, wide = Math.abs(w.s - p.s), lo = Math.max(0, Math.min(w.z, p.z)), hi = Math.max(w.z, p.z); if (wide < 0.25) { hint('That’s very narrow. Tap one corner, then the corner diagonally across.'); Z.one = null; buttons(); return; }
  const cm = (v) => Math.round(v * 100) / 100, h = { id: newId(), kind: Z.kind, wall: p.i, at: cm(Math.min(p.s, w.s)), w: cm(wide), h: Z.kind === 'door' ? (hi > 2.28 && hi < 3.2 ? cm(hi) : 2.05) : cm(Math.max(0.3, hi - lo)) }; if (Z.kind === 'window') h.sill = cm(lo);
  Z.holes.push(h); Z.one = null; hint(`${Z.kind === 'door' ? 'Door' : 'Window'}: ${size(h.w, true)} wide, ${size(h.h, true)} high.`); Z.kind = null; buttons();
}
function save() {
  const g = Z.got, r = makeRoom(g.pts, { off: g.off.map((o) => Math.round(o * 1e4) / 1e4), roof: g.roof ? Math.round(g.roof * 100) / 100 : null, raw: { ...g.input, square: g.square.some((s) => s) }, holes: [] });
  for (const h of Z.holes) { const at = freeAt(r, h, h.at); if (at != null) { h.at = at; r.holes.push(h); } } settleHoles(r); if (Z.lens.sure) saveSet({ fov: Z.lens.fov, late: Z.lens.late }); Z.step = 'done'; stop(); addRoom(r);
}

// ---------- what to do now ----------
let note = 0; function hint(t) { if (!Z) return; Z.hint = t; clearTimeout(note); note = setTimeout(() => { if (Z) { Z.hint = null; tip(); } }, 3200); tip(); }
function tip() {
  const n = Z.n, t = Z.hint ?? (Z.step === 'holes' ? (Z.kind ? (Z.one ? 'Now the opposite top corner' : `Aim at a bottom corner of the ${Z.kind}`) : 'Add doors and windows, or finish') : Z.pair ? 'Aim straight up from the last corner, at the ceiling' : Z.near ? 'Tap the first corner again to finish' : Z.top ? 'Tap at the next ceiling corner' : n === 0 ? 'Aim at a corner on the floor and tap' : n < 3 ? 'Turn to the next corner and tap' : 'Next corner, or finish');
  const e = $('.tip', el); if (e && e.textContent !== t) e.textContent = t;
}
function buttons() {
  tip(); const c = $('.ctl', el), holes = Z.step === 'holes'; put(c, html`${holes ? html`<div class="kinds" data-key="k">${[['door', 'Door'], ['window', 'Window']].map(([v, t]) => html`<button data-do="hole" data-v="${v}" aria-pressed="${String(Z.kind === v)}">${t}</button>`)}</div>` : ''}<div class="row" data-key="r"><button data-do="unshoot" class="side" ${Z.taps.length ? '' : 'disabled'}>${icon.undo}<span>Take back</span></button><button class="shoot" aria-label="Tap at this spot" ${holes && !Z.kind ? 'disabled' : ''}></button>${holes || (Z.n >= 3 && !Z.pair) ? html`<button data-do="finish" class="side done">${icon.next}<span>Finish</span></button>` : html`<button data-do="ceiling" class="side" aria-pressed="${String(!!(Z.top || Z.pair))}">${icon.corner}<span>${Z.top || Z.pair ? 'Use the floor' : 'Use the ceiling'}</span></button>`}</div>`);
}
el.addEventListener('pointerdown', (e) => { if (e.target.closest('.shoot') || e.target === over) { e.preventDefault(); shoot(seconds(e)); el.dataset.shot = '1'; setTimeout(() => delete el.dataset.shot, 160); } });
el.addEventListener('click', (e) => { if (e.detail === 0 && e.target.closest('.shoot')) shoot(performance.now() / 1000); });

// ---------- the picture on top of the camera ----------
function resize() { if (!Z || el.hidden) return; const d = Math.min(2.5, devicePixelRatio || 1), b = el.getBoundingClientRect(); over.width = Math.round(b.width * d); over.height = Math.round(b.height * d); Z.w = b.width; Z.h = b.height; Z.dpr = d; ctx.setTransform(d, 0, 0, d, 0, 0); const m = $('.mini', el); m.width = 96 * d; m.height = 96 * d; }
addEventListener('resize', resize);
/** The attitude the picture was taken with, smoothed when the hand is nearly still. */
function seen(now) {
  const p = Z.feel.past; if (!p.length) return null; const want = p.at(-1).t - Z.lens.late; let i = p.length - 1; while (i > 0 && p[i - 1].t > want) i--; const b = p[i], a = p[Math.max(0, i - 1)], q = b === a || want >= b.t ? b.q : slerp(a.q, b.q, clamp((want - a.t) / (b.t - a.t), 0, 1));
  const dt = clamp((now - Z.seen) / 1000, 0, 0.2), tau = 0.012 + 0.09 / (1 + (Z.feel.speed / (4 * RAD)) ** 2); Z.seen = now; Z.shown = Z.shown && dt < 0.2 ? slerp(Z.shown, q, 1 - Math.exp(-dt / tau)) : q; return Z.shown;
}
function frame(now) {
  raf = requestAnimationFrame(frame); if (!Z || Z.step === 'lift' || Z.step === 'wait') return; const q = seen(now); if (!q) return;
  const { w, h } = Z, [X, Y, N] = axes(q), ang = (screen.orientation?.angle ?? window.orientation ?? 0) * RAD, ca = Math.cos(ang), sa = Math.sin(ang), R = X.map((v, i) => v * ca - Y[i] * sa), U = X.map((v, i) => v * sa + Y[i] * ca), F = N.map((v) => -v), az = Math.atan2(F[1], F[0]), el_ = Math.asin(clamp(F[2], -1, 1)), C = lens(az, el_), f = focal(video, w, h, Z.fov), tilt = grip().tilt ?? 0;
  Z.lens.step(video, Z.feel, (a) => lens(a.az, a.el)); Z.fov += (Z.lens.fov - Z.fov) * 0.12; // it glides to a better angle instead of jumping
  const see = (p) => { const d = [p[0] - C[0], p[1] - C[1], p[2] - C[2]]; return [d[0] * R[0] + d[1] * R[1] + d[2] * R[2], d[0] * U[0] + d[1] * U[1] + d[2] * U[2], d[0] * F[0] + d[1] * F[1] + d[2] * F[2]]; }, px = (v) => [w / 2 + f * v[0] / v[2], h / 2 - f * (v[1] / v[2] + tilt)];
  const line = (a, b, color, width, dash) => { let u = see(a), v = see(b); const near = 0.05; if (u[2] < near && v[2] < near) return; if (u[2] < near || v[2] < near) { const k = (near - u[2]) / (v[2] - u[2]), m = u.map((x, i) => x + (v[i] - x) * k); if (u[2] < near) u = m; else v = m; } const p = px(u), r = px(v); for (const [c, t] of [['rgb(255 255 255 / .95)', width + 4], [color, width]]) { ctx.strokeStyle = c; ctx.lineWidth = t; ctx.setLineDash(dash && c === color ? dash : []); ctx.beginPath(); ctx.moveTo(...p); ctx.lineTo(...r); ctx.stroke(); } ctx.setLineDash([]); };
  const dot = (p, r, fill) => { const v = see(p); if (v[2] < 0.05) return; const s = px(v); ctx.beginPath(); ctx.arc(s[0], s[1], r, 0, 7); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke(); };
  ctx.clearRect(0, 0, w, h); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; const RED = '#ff4b5c', GO = '#17b67a', cx = w / 2, cy = h / 2; let label = null, spot = null;
  if (Z.step === 'corners') {
    const pts = Z.got?.pts ?? [], z = Z.top ? Z.roof : 0; spot = Z.pair ? null : target({ az, el: el_ });
    pts.forEach((p, i) => { if (i) line([...pts[i - 1], z], [...p, z], RED, 4); if (Z.top) line([...p, 0], [...p, Z.roof], 'rgb(255 255 255 / .7)', 1.500); });
    // close to the first corner again: the room can be closed
    let near = false; if (Z.n >= 3 && !Z.pair) { const v = see([...pts[0], z]); near = v[2] > 0 && Math.hypot(v[0], v[1]) / v[2] < Math.tan(7 * RAD); } if (near !== !!Z.near) { Z.near = near; tip(); }
    const last = pts.at(-1); if (last && spot && dist(last, spot) < 25) { line([...last, z], [...(near ? pts[0] : spot), z], near ? GO : RED, 3, [2, 9]); label = near ? 'Finish' : size(dist(last, spot)); } if (Z.pair && last) { const c = C, d = dist(last, c); line([...last, 0], [...last, Math.max(0.2, c[2] + d * Math.tan(el_))], RED, 3, [2, 9]); label = size(Math.max(0, c[2] + d * Math.tan(el_ + tilt))); }
    pts.forEach((p, i) => dot([...p, z], i || !near ? 8 : 13, i || !near ? RED : GO));
  } else if (Z.step === 'holes') {
    const pts = Z.got.pts, n = pts.length, top = Z.got.roof ?? 2.5; pts.forEach((p, i) => { line([...p, 0], [...pts[(i + 1) % n], 0], RED, 4); line([...p, 0], [...p, top], 'rgb(255 255 255 / .7)', 1.500); });
    const at = (i, s, zz) => { const p = pts[i], r = pts[(i + 1) % n], k = s / dist(p, r); return [p[0] + (r[0] - p[0]) * k, p[1] + (r[1] - p[1]) * k, zz]; }, rect = (i, s0, s1, z0, z1, c, dash) => { const a = at(i, s0, z0), b = at(i, s1, z0), d = at(i, s1, z1), e = at(i, s0, z1); line(a, b, c, 3, dash); line(b, d, c, 3, dash); line(d, e, c, 3, dash); line(e, a, c, 3, dash); };
    for (const o of Z.holes) rect(o.wall, o.at, o.at + o.w, o.sill ?? 0, (o.sill ?? 0) + o.h, '#2f9be0'); if (Z.one) { const b = onWall({ az, el: el_ }, Z.one.i); if (b) { const lo = Z.kind === 'door' ? 0 : Math.max(0, Math.min(b.z, Z.one.z)), hi = Math.max(b.z, Z.one.z); rect(Z.one.i, Math.min(b.s, Z.one.s), Math.max(b.s, Z.one.s), lo, hi, RED, [2, 9]); label = `${size(Math.abs(b.s - Z.one.s), true)} × ${size(Math.max(0, hi - lo), true)}`; } }
  }
  // the middle: a magnifier, so the last centimetre is easy to see
  const quiet = Z.step === 'holes' && !Z.kind; if (!quiet) {
    const col = Z.near ? GO : RED, vw = video.videoWidth, vh = video.videoHeight; if (vw) { const k = Math.max(w / vw, h / vh), r = RING / k / 2.200; ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, RING, 0, 7); ctx.clip(); ctx.drawImage(video, vw / 2 - r, vh / 2 - r, 2 * r, 2 * r, cx - RING, cy - RING, 2 * RING, 2 * RING); ctx.restore(); }
    for (const [c, t] of [['rgb(255 255 255 / .95)', 9], [col, 4.500]]) { ctx.strokeStyle = c; ctx.lineWidth = t; ctx.beginPath(); ctx.arc(cx, cy, RING, 0, 7); ctx.stroke(); } ctx.strokeStyle = col; ctx.lineWidth = 2.400; ctx.beginPath(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(cx + a * 11, cy + b * 11); ctx.lineTo(cx + a * (RING + 15), cy + b * (RING + 15)); } ctx.stroke(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, cy, 3.200, 0, 7); ctx.fill();
  }
  if (label) { ctx.font = `800 20px ${FONT}`; const tw = ctx.measureText(label).width + 28, y = cy + RING + 24; ctx.fillStyle = Z.near ? '#0c7550' : '#d92636'; ctx.beginPath(); ctx.roundRect(cx - tw / 2, y, tw, 36, 18); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(label, cx, y + 25); }
  mini(az, C, spot);
}
/** The room so far from above, with the way you are facing at the top. */
function mini(az, C, spot) {
  const m = $('.mini', el), pts = Z.got?.pts ?? []; m.hidden = !pts.length; if (!pts.length) return; const c = m.getContext('2d'), d = Z.dpr, a = Math.PI / 2 - az, r = (p) => { const x = p[0] - C[0], y = p[1] - C[1]; return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; }, all = [...pts, C, ...(spot && dist(spot, C) < 15 ? [spot] : [])].map(r);
  const far = Math.max(1.5, ...all.map((p) => Math.hypot(...p))), k = 40 / far, S_ = (p) => [48 + p[0] * k, 48 - p[1] * k]; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, 96, 96); c.lineJoin = 'round'; c.lineCap = 'round'; const q = pts.map((p) => S_(r(p))); c.strokeStyle = '#14263d'; c.lineWidth = 4; c.beginPath(); q.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); if (Z.step === 'holes') { c.closePath(); } c.stroke();
  c.strokeStyle = '#ff4b5c'; c.lineWidth = 2; c.setLineDash([3, 4]); const e = spot ? S_(r(spot)) : [48, 10]; c.beginPath(); c.moveTo(48, 48); c.lineTo(...e); c.stroke(); c.setLineDash([]); c.fillStyle = '#ff4b5c'; for (const p of q) { c.beginPath(); c.arc(p[0], p[1], 3.200, 0, 7); c.fill(); } c.fillStyle = '#1668d9'; c.beginPath(); c.arc(48, 48, 4.500, 0, 7); c.fill();
}
/** For trying things out from the console and in tests. */
export const peek = () => Z;
