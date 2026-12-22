// The panel under the view: the three lists, one thing up close, and the settings.
import { PLANE } from './draw.js';
import { FT, side, whereabouts, wrap } from './geo.js';
import { airport, doing, feed, left, photo, planes, route } from './planes.js';
import { bright, nameOf, sats } from './sats.js';
import { heaven, here, upDown } from './stars.js';
import { change, set } from './store.js';

const $ = (s) => document.querySelector(s), panel = $('#panel'), body = $('#body'), tabs = $('#tabs'), back = $('#back');
export const ui = { tab: 'planes', page: 'list', pick: null, at: 'peek', city: '' };
let app = null, drawn = '', held = false;

// ---------- small helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const low = (s) => s[0].toLowerCase() + s.slice(1), cap = (s) => s && s[0].toUpperCase() + s.slice(1);
const nf = new Intl.NumberFormat('en'), n = (v) => nf.format(Math.round(v));
export const clock = (t) => new Date(t).toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' });
const day = (t) => { const d = new Date(t), a = new Date(), k = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(a).setHours(0, 0, 0, 0)) / 86400e3), h = d.getHours(); return k === 0 ? (h >= 17 ? 'Tonight' : 'Today') : k === 1 ? (h < 9 ? 'Tomorrow morning' : h >= 17 ? 'Tomorrow evening' : 'Tomorrow') : d.toLocaleDateString('en', { weekday: 'long', month: 'short', day: 'numeric' }); };
export const height = (ft) => (ft == null ? null : set.feet ? `${n(Math.round(ft / 50) * 50)} ft` : `${n(Math.round(ft * FT / 10) * 10)} m`);
export const away = (m) => (m < 9950 ? `${(m / 1000).toFixed(1)} km` : `${n(m / 1000)} km`);
const speed = (ms) => `${n(ms * 3.6)} km/h`;
const WAY = '<svg class="way" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V5M5.500 11.500 12 5l6.500 6.500"/></svg>';
const row = (kind, id, a, sub, far, az) => `<button class="row" data-pick="${kind}:${esc(id)}"><span class="what"><span>${a}</span>${sub ? `<span class="sub">${sub}</span>` : ''}</span><span class="far">${far}</span>${az == null ? '' : `<i data-az="${Math.round(az)}">${WAY}</i>`}</button>`;
const facts = (list) => `<dl class="facts">${list.filter((f) => f && f[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;

/** Only touches the page when the words changed, and never while a finger is on it. */
function put(html) { if (html === drawn || held) return; drawn = html; const t = document.createElement('template'); t.innerHTML = html; match(body, t.content); arrows(); }
/** Changes only what is different, so pictures don't blink and buttons stay the same buttons. */
function match(old, now) {
  const a = [...old.childNodes], b = [...now.childNodes];
  b.forEach((n, i) => {
    const o = a[i]; if (!o) return old.append(n);
    if (o.nodeName !== n.nodeName) return o.replaceWith(n);
    if (o.nodeType !== 1) { if (o.data !== n.data) o.data = n.data; return; }
    for (const { name } of [...o.attributes]) if (name !== 'style' && !n.hasAttribute(name)) o.removeAttribute(name);
    for (const { name, value } of n.attributes) if (o.getAttribute(name) !== value) o.setAttribute(name, value);
    match(o, n);
  });
  a.slice(b.length).forEach((o) => o.remove());
}
/** The little arrows in the lists always point to where the thing is, seen from how you're standing. */
export function arrows() {
  const az = app.facing(); for (const i of body.querySelectorAll('[data-az]')) i.firstChild.style.transform = `rotate(${Math.round(wrap(i.dataset.az - az))}deg)`;
  for (const i of body.querySelectorAll('[data-share]')) i.style[i.tagName === 'I' ? 'width' : 'left'] = `${i.dataset.share * 100}%`;
}

// ---------- lists ----------
const trip = (p) => (p.route ? `${esc(p.route.from.city)} to ${esc(p.route.to.city)}` : '');
function planeRow(q) { const { p, d, az } = q, t = trip(p), what = doing(p); return row('plane', p.hex, `<b>${esc(p.title)}</b>&ensp;${t || esc(p.line || p.model)}`, '', what === 'landing' || what === 'taking off' ? what : away(d), az); }
function listPlanes() {
  if (!app.spot) return `<p class="note">Tap Start and allow your location to see what’s flying near you. Or <button data-do="place">pick a city</button> instead.</p>`;
  const all = app.listed(), high = all.filter(app.clear), low = all.filter((q) => !high.includes(q));
  if (!all.length) {
    if (feed.state === 'offline') return `<p class="note">Can’t reach the plane data. Check your internet. It keeps trying.</p>`;
    if (feed.state === 'busy') return `<p class="note">The plane data is busy right now. It tries again by itself in a moment.</p>`;
    if (feed.state !== 'ok') return `<p class="note">Looking for planes…</p>`;
    return `<p class="note">No planes within 110 km right now. Satellites and stars still work.</p>`;
  }
  return (high.length ? `<h2>High enough to see</h2>${high.map(planeRow).join('')}` : '') + (low.length ? `<h2>${high.length ? 'Low or far away' : 'All low or far away right now'}</h2>${low.map(planeRow).join('')}` : '');
}
const cloudy = (t) => { const c = app.cloudsAt(t); return c == null ? '' : c > 85 ? 'cloudy then' : c > 55 ? 'some clouds then' : c < 25 ? 'clear sky then' : ''; };
function passRow(p, i) { const s = nameOf(p), c = cloudy(p.top.t); return row('pass', i, `<b>${esc(s.name)}</b>&ensp;${clock(p.start.t)}`, `${cap(bright(p.mag).split(',')[0])}, up to ${p.top.el}° high${c ? `, ${c}` : ''}`, '', null); }
function listSats() {
  if (!app.spot) return `<p class="note">Tap Start and allow your location first. Or <button data-do="place">pick a city</button>.</p>`;
  if (sats.state === 'none') return `<p class="note">Couldn’t load the satellites. Check your internet, then open Sky again.</p>`;
  if (!sats.list.length) return `<p class="note">Loading satellites…</p>`;
  let out = '';
  if (sats.passes) {
    const now = Date.now(), soon = sats.passes.map((p, i) => [p, i]).filter(([p]) => p.end.t > now);
    // the best few of each night, in the order they come
    const pick = soon.filter(([p]) => p.start.t < now + 48 * 3600e3).sort((a, b) => a[0].mag - b[0].mag).filter(([p], i) => i < 3 || (i < 8 && p.mag < 2.4)).concat(soon.filter(([p]) => p.start.t >= now + 48 * 3600e3)).sort((a, b) => a[0].start.t - b[0].start.t);
    let d = ''; for (const [p, i] of pick) { const k = day(p.start.t); if (k !== d) { out += `<h2>${k}</h2>`; d = k; } out += passRow(p, i); }
    if (!pick.length) out += `<p class="note">Nothing bright crosses your sky in the next two nights.</p>`;
  } else out += `<p class="note">Working out what you can see tonight…</p>`;
  const up = sats.list.filter((s) => s.v && s.el > 10).sort((a, b) => b.el - a.el), dark = heaven.sun < -5;
  if (up.length) out += `<h2>${dark ? 'Above you now' : 'Above you now, hidden by daylight'}</h2>${up.map((s) => row('sat', s.id, `<b>${esc(s.name)}</b>`, dark ? (s.lit ? bright(s.mag) : 'in the Earth’s shadow') : '', away(s.d), s.az)).join('')}`;
  if (Date.now() - sats.epoch > 8 * 86400e3) out += `<p class="note">These orbits are ${Math.round((Date.now() - sats.epoch) / 86400e3)} days old, so times can be off by some minutes.</p>`;
  return out;
}
function listStars() {
  if (!app.spot) return `<p class="note">Tap Start and allow your location first. Or <button data-do="place">pick a city</button>.</p>`;
  const now = Date.now(), one = (b) => { const t = b.body && upDown(b, now); return row(b.kind, b.name, `<b>${esc(b.name)}</b>`, b.kind === 'moon' ? b.look : '', b.el > 0 ? low(whereabouts(b.az, b.el)) : t?.up ? `up at ${clock(t.up)}` : '', b.el > 0 ? b.az : null); };
  const all = heaven.bodies.filter((b) => b.name !== 'Mercury' || b.el > 0), up = all.filter((b) => b.el > 0), later = all.filter((b) => b.el <= 0).sort((a, b) => (upDown(a, now)?.up ?? 9e15) - (upDown(b, now)?.up ?? 9e15));
  const stars = heaven.stars.filter((s) => s.name && s.mag < 1.6 && s.v[2] > 0.09).slice(0, 12), day = heaven.sun > -4, seen = up.filter((b) => !day || b.kind !== 'planet'), hid = up.filter((b) => day && b.kind === 'planet');
  return (seen.length ? `<h2>Up now</h2>${seen.map(one).join('')}` : '') + (hid.length || stars.length ? `<h2>${day ? 'Up too, but hidden by daylight' : 'Brightest stars'}</h2>${hid.map(one).join('')}${stars.map((s) => { const h = here(s); return row('star', s.name, `<b>${esc(s.name)}</b>`, '', low(whereabouts(h.az, h.el)), h.az); }).join('')}` : '') + (later.length ? `<h2>Not up yet</h2>${later.map(one).join('')}` : '');
}

// ---------- one thing up close ----------
const where = (az, el, d) => `${whereabouts(az, el)}${d ? `, ${away(d)} away` : ''}`;
function onePlane(p) {
  const q = app.around().find((x) => x.p === p), what = doing(p), to = left(p), r = p.route, share = r ? Math.min(1, Math.max(0, 1 - to / r.all)) : 0;
  const eta = r && p.v > 70 && to > 15 ? Date.now() + to * 1000 / p.v * 1000 + (to < 250 ? 300e3 : 600e3) : null, shot = p.shot;
  const same = eta && new Date(eta).toDateString() === new Date().toDateString();
  return `<div class="one"><h1>${esc(p.title)}</h1><p class="by">${esc(p.line || p.model || 'No airline')}</p>
${r ? `<div class="trip"><div class="ends"><span>${esc(r.from.city)}<small>${esc(r.from.iata || r.from.code)}</small></span><span>${esc(r.to.city)}<small>${esc(r.to.iata || r.to.code)}</small></span></div>
<div class="line" aria-hidden="true"><i data-share="${share.toFixed(3)}"></i><svg viewBox="-13 -13 26 26" data-share="${share.toFixed(3)}"><path d="${PLANE}"/></svg></div>
<p>${to > 15 ? `${n(to)} km to go` : 'Almost there'}${eta ? `, lands around ${clock(eta)}${same ? '' : ' tomorrow'}` : ''}</p></div>` : `<p class="note">Where it’s going isn’t known.</p>`}
${facts([['Where', q ? where(q.az, q.el, q.d) : ''], ['Height', p.ft == null ? '' : `${height(p.ft)}${what ? `, ${what}` : ''}`], ['Speed', p.v > 1 ? speed(p.v) : ''], ['Sound', q && q.d < 16e3 && q.d > 1500 && !p.ground ? `What you hear left it ${n(q.d / 340)} seconds ago, so it’s ahead of its sound` : ''], ['Plane', [p.model, p.reg].filter(Boolean).map(esc).join(', ')], ['Call sign', p.call && p.call !== p.title ? esc(p.call) : ''], ['Alert', p.squawk ? { 7500: 'Signals a hijacking', 7600: 'Signals its radio is broken', 7700: 'Signals an emergency' }[p.squawk] : '']])}
${shot ? `<figure class="shot"><img src="${esc(shot.src)}"${shot.w ? ` width="${+shot.w}" height="${+shot.h}"` : ''} alt="Photo of this plane"><figcaption>Photo by ${esc(shot.by)} on <a href="${esc(shot.link)}" target="_blank" rel="noopener">Planespotters.net</a></figcaption></figure>` : ''}${acts(q?.el > 3)}</div>`;
}
const acts = (up) => (up && app.live() ? `<div class="acts"><button class="btn" data-do="aim">Not where it says? Line it up</button></div>` : '');
function oneSat(s) {
  const next = sats.passes?.filter((p) => p.id === s.id && p.end.t > Date.now()) ?? [], up = s.v && s.el > 0;
  return `<div class="one"><h1>${esc(s.name)}</h1><p class="by">${esc(s.about)}</p>
${facts([['Where', up ? where(s.az, s.el, s.d) : 'Below the horizon now'], ['Height', up ? `${n(s.high)} km up` : ''], ['Right now', !up ? '' : heaven.sun > -5 ? 'Hidden by daylight' : s.lit ? `${cap(bright(s.mag))}, like a star that moves` : 'In the Earth’s shadow, so you can’t see it'], ['Next', next.length ? next.slice(0, 3).map((p) => `${day(p.start.t)}, ${clock(p.start.t)}`).join('<br>') : 'Nothing you can see soon']])}${acts(up && s.lit && heaven.sun < -5)}</div>`;
}
function onePass(p) {
  const s = nameOf(p), c = cloudy(p.top.t), mins = Math.max(1, Math.round((p.end.t - p.start.t) / 60e3));
  return `<div class="one"><h1>${esc(s.name)}</h1><p class="by">${day(p.start.t)}, ${clock(p.start.t)}</p><p class="note">${esc(s.about)} It looks like a star that moves steadily and doesn’t blink. The dashed line shows where it will go.</p>
${facts([['Shows up', `${clock(p.start.t)}, ${low(whereabouts(p.start.az, p.start.el))}`], ['Highest', `${clock(p.top.t)}, ${low(whereabouts(p.top.az, p.top.el))}`], [p.fades ? 'Fades out' : 'Goes down', `${clock(p.end.t)}, ${p.fades ? 'as it flies into the Earth’s shadow' : `in the ${side(p.end.az)}`}`], ['How long', `${mins} ${mins === 1 ? 'minute' : 'minutes'}`], ['How bright', cap(bright(p.mag))], ['Weather', cap(c)]])}</div>`;
}
function oneStar(b) {
  const h = here(b), t = b.body && upDown(b, Date.now()), later = (x) => (new Date(x).toDateString() === new Date().toDateString() ? '' : ' tomorrow');
  return `<div class="one"><h1>${esc(b.name)}</h1><p class="by">${esc(b.about)}</p>
${facts([['Where', whereabouts(h.az, h.el)], t && ['Comes up', t.up ? clock(t.up) + later(t.up) : ''], t && ['Goes down', t.down ? clock(t.down) + later(t.down) : '']])}${acts(h.el > 3 && (b.kind === 'moon' || b.kind === 'sun' || heaven.sun < -4))}</div>`;
}

// ---------- settings ----------
function settings() {
  const s = app.spot;
  return `<div class="one"><h1>Settings</h1>
<div class="set"><span>Plane height in</span><span class="two"><button data-set="feet:1" aria-pressed="${set.feet}">feet</button><button data-set="feet:0" aria-pressed="${!set.feet}">metres</button></span></div>
<div class="set"><span>Stars and planets<small>Off hides them, except on the Stars list</small></span><span class="two"><button data-set="stars:1" aria-pressed="${set.stars}">On</button><button data-set="stars:0" aria-pressed="${!set.stars}">Off</button></span></div>
<div class="set"><span>Lines between stars<small>Orion, Scorpius and the others</small></span><span class="two"><button data-set="lines:1" aria-pressed="${set.lines}">On</button><button data-set="lines:0" aria-pressed="${!set.lines}">Off</button></span></div>
<div class="set"><span>Where you are<small>${s ? (app.city ? esc(app.city) : `From your phone, ${clock(app.spotAt)}`) : 'Not known yet'}</small></span><button class="btn" data-do="place">Change</button></div>
<div class="set"><span>Labels in the wrong spot?<small>Point at the Moon, the Sun or a plane once, and everything lines up</small></span><button class="btn" data-do="aim">Line up</button></div>
${set.trimUp || set.wide ? '<div class="set"><span>Your corrections</span><button class="btn" data-do="forget">Undo them</button></div>' : ''}
<p class="note">Compasses in phones can be a few degrees off, more near metal, cars and magnets. Moving the phone in a figure 8 helps.</p>
<h2>Where it all comes from</h2>
<p class="small">Planes: <a href="https://adsb.fi" target="_blank" rel="noopener">adsb.fi</a> and <a href="https://adsb.lol" target="_blank" rel="noopener">adsb.lol</a> (ODbL), people around the world who receive planes’ signals. Flights and airports: <a href="https://github.com/vradarserver/standing-data" target="_blank" rel="noopener">Virtual Radar Server</a>. Photos: <a href="https://www.planespotters.net" target="_blank" rel="noopener">Planespotters.net</a>.</p>
<p class="small">Satellites: <a href="https://celestrak.org" target="_blank" rel="noopener">CelesTrak</a>. Stars: Hipparcos, by way of <a href="https://github.com/ofrohn/d3-celestial" target="_blank" rel="noopener">d3-celestial</a>. Clouds: <a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo</a> (CC BY 4.0).</p>
<p class="small">The camera picture never leaves your phone. Your location is rounded to about 10 km before it’s used to look up planes and clouds, and isn’t kept anywhere but here.</p>
<div class="acts"><button class="btn" data-do="copy">Copy readings</button></div><p class="small">If the labels are off, paste these to Claude.</p></div>`;
}
function places() {
  const q = ui.city.trim().toLowerCase(), hits = q.length > 1 ? app.cities(q) : [];
  return `<div class="one"><h1>Where are you?</h1><div class="acts"><button class="go" data-do="gps">Use my location</button></div><input class="field" id="city" type="search" placeholder="Or type a city" autocomplete="off" autocorrect="off" enterkeyhint="search" value="${esc(ui.city)}"><div id="hits">${hits.map(cityRow).join('')}${q.length > 1 && !hits.length ? '<p class="note">No airport city with that name. Try a bigger one nearby.</p>' : ''}</div></div>`;
}
const cityRow = (a) => `<button class="row" data-city="${esc(a.code)}"><span class="what"><span><b>${esc(a.city)}</b></span><span class="sub">${esc(a.name)}</span></span></button>`;
const aiming = () => {
  const a = app.aim; if (!a) return `<div id="aimbar"><p>Nothing good to aim at right now. Try again when the Moon, the Sun or a close plane is up.</p><div class="acts"><button class="btn" data-do="aimoff">Close</button></div></div>`;
  return `<div id="aimbar"><p>${a.second ? `${esc(a.second)} Last step, just this once: tip the phone down until the <b>${esc(a.name)}</b> is on the upper cross.` : `Put the real <b>${esc(a.name)}</b> in the middle of the cross, then tap Done.`}</p><div class="acts"><button class="go" data-do="aimed">Done</button><button class="btn" data-do="aimoff">${a.second ? 'Skip' : 'Cancel'}</button></div></div>`;
};

// ---------- putting it together ----------
export function thing(pick = ui.pick) {
  if (!pick) return null;
  const [k, id] = pick;
  return k === 'plane' ? planes.get(id) : k === 'sat' ? sats.list.find((s) => s.id === +id) : k === 'pass' ? sats.passes?.[+id] : k === 'star' ? heaven.stars.find((s) => s.name === id) : heaven.bodies.find((b) => b.name === id);
}
export function paint() {
  const t = thing(), page = ui.page;
  if (page === 'one' && !t) { ui.page = 'list'; const was = ui.pick?.[0]; ui.pick = null; app.say(was === 'plane' ? 'That plane is out of range now.' : 'That one is gone.'); size('peek'); return paint(); }
  tabs.hidden = page !== 'list'; back.hidden = page === 'list';
  back.querySelector('span').textContent = page === 'one' ? { planes: 'Planes', sats: 'Satellites', stars: 'Stars' }[ui.tab] : page === 'places' ? 'Settings' : 'Back';
  for (const b of tabs.querySelectorAll('[role=tab]')) b.setAttribute('aria-selected', b.dataset.tab === ui.tab);
  if (page === 'places') { if (!$('#city')) put(places()); return; } // typing must not be interrupted
  put(page === 'settings' ? settings() : page === 'aim' ? aiming() : page === 'one' ? { plane: onePlane, sat: oneSat, pass: onePass }[ui.pick[0]]?.(t) ?? oneStar(t) : { planes: listPlanes, sats: listSats, stars: listStars }[ui.tab]());
}
export function open(kind, id) {
  ui.pick = [kind, id]; ui.page = 'one'; ui.tab = { plane: 'planes', sat: 'sats', pass: 'sats' }[kind] ?? 'stars';
  const t = thing(); if (kind === 'plane' && t) { route(t).then(paint); if (t.shot === undefined) { t.shot = null; photo(t).then((s) => { t.shot = s; paint(); }); } }
  body.scrollTop = 0; paint(); size(ui.at === 'full' ? 'half' : ui.at === 'peek' ? 'half' : ui.at);
}
export function list() { ui.pick = null; ui.page = 'list'; body.scrollTop = 0; paint(); size('peek'); }
export function page(p) { ui.page = p; ui.pick = null; body.scrollTop = 0; paint(); size(p === 'aim' ? 'peek' : 'full'); }

// ---------- pulling the panel up and down ----------
const wide = matchMedia('(orientation: landscape) and (min-width: 640px)');
let peek = 0;
const heights = () => ({ peek: (peek ||= measure()), half: Math.round(innerHeight * 0.56), full: innerHeight - Math.round(innerHeight * 0.1) });
const measure = () => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;visibility:hidden;height:var(--peek)'; document.body.append(d); const h = d.offsetHeight; d.remove(); return h; };
export function size(to) { ui.at = to; panel.dataset.at = to; panel.classList.add('moves'); panel.style.setProperty('--h', to === 'peek' ? 'var(--peek)' : `${heights()[to]}px`); if (to === 'peek') body.scrollTop = 0; }
function pulling() {
  let y0 = 0, h0 = 0, t0 = 0, on = false, moved = false, free = false;
  const down = (e) => { if (wide.matches || e.touches.length > 1) return; const t = e.touches[0]; y0 = t.clientY; h0 = panel.offsetHeight; t0 = e.timeStamp; on = true; moved = false; free = e.target.closest('#body') && ui.at !== 'peek'; held = true; };
  const move = (e) => {
    if (!on) return; const dy = e.touches[0].clientY - y0;
    if (!moved) {
      if (Math.abs(dy) < 7) return;
      // inside a long list a finger scrolls, unless the list is at its top and is pulled down
      if (free && !(body.scrollTop <= 0 && dy > 0) && !(ui.at === 'half' && dy < 0 && body.scrollHeight > body.clientHeight && body.scrollTop <= 0)) { on = false; return; }
      moved = true; panel.classList.remove('moves');
    }
    e.preventDefault(); const h = heights(); panel.style.setProperty('--h', `${Math.max(h.peek - 20, Math.min(h.full, h0 - dy))}px`);
  };
  const end = (e) => {
    held = false; if (!on) return; on = false; if (!moved) return;
    const h = heights(), now = panel.offsetHeight, v = (now - h0) / Math.max(1, e.timeStamp - t0), steps = Object.entries(h);
    const aim = now + v * 140; size(steps.reduce((a, b) => (Math.abs(b[1] - aim) < Math.abs(a[1] - aim) ? b : a))[0]);
    if (ui.at === 'peek' && ui.page !== 'list' && ui.page !== 'one' && ui.page !== 'aim') list();
  };
  panel.addEventListener('touchstart', down, { passive: true }); panel.addEventListener('touchmove', move, { passive: false }); panel.addEventListener('touchend', end); panel.addEventListener('touchcancel', end);
  addEventListener('resize', () => { peek = 0; size(ui.at); });
}

export function begin(a) {
  app = a; pulling();
  tabs.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'gear') return page('settings');
    if (b.dataset.tab === ui.tab) { size(ui.at === 'peek' ? 'full' : 'peek'); return; }
    ui.tab = b.dataset.tab; body.scrollTop = 0; paint();
  });
  back.addEventListener('click', () => { if (ui.page === 'places') page('settings'); else { if (ui.page === 'aim') app.aimAt(false); list(); } });
  body.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.pick) { const i = b.dataset.pick.indexOf(':'); return open(b.dataset.pick.slice(0, i), b.dataset.pick.slice(i + 1)); }
    if (b.dataset.set) { const [k, v] = b.dataset.set.split(':'); change({ [k]: v === '1' }); return paint(); }
    if (b.dataset.city) { app.go(airport(b.dataset.city)); return; }
    const d = b.dataset.do;
    if (d === 'place') { ui.city = ''; drawn = ''; page('places'); } else if (d === 'gps') app.gps(); else if (d === 'aim') app.aimAt(ui.pick); else if (d === 'aimed') app.aimed(); else if (d === 'aimoff') { app.aimAt(false); list(); } else if (d === 'forget') { app.forget(); paint(); }
    else if (d === 'copy') { try { await navigator.clipboard.writeText(app.readings()); app.say('Copied.'); } catch { app.say('Couldn’t copy.'); } }
  });
  body.addEventListener('input', (e) => { if (e.target.id !== 'city') return; ui.city = e.target.value; const t = document.createElement('div'); t.innerHTML = places(); $('#hits').replaceChildren(...t.querySelector('#hits').childNodes); });
  body.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.closest('figure').remove(); }, true);
  size('peek');
}
export const isWide = () => wide.matches;
export { esc, trip };
