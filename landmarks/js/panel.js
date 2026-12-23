// The sheet under the view: what's in the middle, everything else you can see, one thing up close, other places, and the settings.
import { side, wrap } from './geo.js';
import { change, far, set, tall } from './store.js';

const $ = (s) => document.querySelector(s), panel = $('#panel'), body = $('#body'), back = $('#back');
export const ui = { page: 'list', pick: null, at: 'peek', q: '', hits: null };
let app = null, drawn = '', held = false;

// ---------- small helpers ----------
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const cap = (s) => s && s[0].toUpperCase() + s.slice(1), an = (s) => `${/^[aeio]/i.test(s) ? 'An' : 'A'} ${s}`;
const WAY = '<svg class="way" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V5M5.500 11.500 12 5l6.500 6.500"/></svg>', OUT = 'target="_blank" rel="noopener"';
const facts = (list) => `<dl class="facts">${list.filter((f) => f && f[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;

/** Only touches the page when the words changed, and never while a finger is on it. */
function put(html) { if (html === drawn || held) return; drawn = html; const t = document.createElement('template'); t.innerHTML = html; match(body, t.content); arrows(); }
/** Changes only what is different, so pictures don't blink and buttons stay the same buttons. */
function match(old, now) {
  const a = [...old.childNodes], b = [...now.childNodes];
  b.forEach((n, i) => {
    const o = a[i]; if (!o) return old.append(n); if (o.nodeName !== n.nodeName) return o.replaceWith(n); if (o.nodeType !== 1) { if (o.data !== n.data) o.data = n.data; return; }
    for (const { name } of [...o.attributes]) if (name !== 'style' && !n.hasAttribute(name)) o.removeAttribute(name); for (const { name, value } of n.attributes) if (o.getAttribute(name) !== value) o.setAttribute(name, value); match(o, n);
  });
  a.slice(b.length).forEach((o) => o.remove());
}
/** The little arrows in the list always point to where the thing is, seen from how you're standing. */
export function arrows() { const az = app.facing(); for (const i of body.querySelectorAll('[data-az]')) i.firstChild.style.transform = `rotate(${Math.round(wrap(i.dataset.az - az))}deg)`; const b = body.querySelector('[data-share]'); if (b) b.style.width = `${Math.round(b.dataset.share * 100)}%`; }

// ---------- words ----------
const KIND = { peak: 'mountain', volcano: 'volcano', island: 'island', city: 'city', town: 'town', water: 'lake or bay', airport: 'airport', bridge: 'bridge', building: 'building' };
const CLASS = { apartments: 'block of flats', residential: 'residential building', office: 'office building', commercial: 'commercial building', hotel: 'hotel', church: 'church', cathedral: 'cathedral', chapel: 'chapel', mosque: 'mosque', temple: 'temple', shrine: 'shrine', synagogue: 'synagogue', hospital: 'hospital', school: 'school', university: 'university building', college: 'college building', kindergarten: 'kindergarten', train_station: 'station', stadium: 'stadium', retail: 'shop building', supermarket: 'supermarket', industrial: 'factory building', warehouse: 'warehouse', parking: 'car park', house: 'house', detached: 'house', terrace: 'row of houses', government: 'government building', civic: 'public building', public: 'public building', library: 'library', fire_station: 'fire station', dormitory: 'dormitory', hangar: 'hangar', garage: 'garage', garages: 'garages', greenhouse: 'greenhouse', sports_centre: 'sports centre', monastery: 'monastery', museum: 'museum' };
const what = (t) => (t.kind === 'building' && CLASS[t.cls]) || KIND[t.kind] || 'landmark';
/** "Mountain in Tyrol, Austria" and the like, when Wikipedia has it. */
const about = (t) => t.wiki?.d;
export const behind = (t) => (t.here ? 'You’re right here' : t.seen ? '' : t.by === 'house' ? 'Behind buildings' : t.byAt > 400 ? 'Behind a hill' : 'Behind the ground in front of you');
const HILL = ['peak', 'volcano', 'island'];
/** One line about a thing: "A volcano, 4,392 m high". */
export function line(t) {
  const h = HILL.includes(t.kind) ? t.high : t.tall, y = t.wiki?.y;
  if (t.kind === 'house') return t.floors ? `${t.floors} floors${t.sure ? `, ${tall(t.tall)} high` : ''}` : t.sure ? `${tall(t.tall)} high` : 'No name on the map';
  if (t.kind === 'island') return h > 25 ? `An island, ${tall(h)} at its highest` : 'An island';
  if (HILL.includes(t.kind)) return `${an(what(t))}, ${tall(h)} high`;
  if (h) return `${cap(about(t)?.split(/ (in|on|of|at) /)[0] ?? an(what(t)))}, ${tall(h)} high`;
  if (t.floors) return `${an(what(t))} with ${t.floors} floors`;
  return cap(about(t) ?? an(what(t))) + (y && !about(t) ? `, opened in ${y}` : '');
}
/** The second line in the list, with the one that stands out here. */
function sub(t, best) { const h = HILL.includes(t.kind) ? t.high : t.tall; if (!t.seen) return behind(t); if (best === t) return `${tall(h)} high, the ${HILL.includes(t.kind) ? 'highest' : 'tallest'} one in view`; return h && (t.kind !== 'island' || h > 25) ? `${tall(h)} high` : about(t) ?? cap(what(t)); }
const row = (t, best) => `<button class="row${t.seen ? '' : ' ghost'}" data-pick="${esc(t.key)}"><span class="what"><b>${esc(t.name)}</b><span class="sub">${esc(sub(t, best))}</span></span><span class="far">${far(t.d)}</span><i data-az="${Math.round(t.az)}">${WAY}</i></button>`;

// ---------- pages ----------
function list() {
  const f = app.focus, S = app.scene, busy = app.busy, head = (h, p, more = '') => `<div class="top${f ? '' : ' none'}">${f ? `<button class="now" data-pick="${esc(f.key)}">` : '<div class="now">'}<h1>${h}</h1><p>${p}</p>${f ? '</button>' : '</div>'}${more}</div>`;
  if (!S) { if (app.trouble) return `<div class="top none"><div class="now"><h1>${app.trouble[0]}</h1><p>${app.trouble[1]}</p></div><div class="acts">${app.trouble[2].map(([d, t], i) => `<button class="${i ? 'btn' : 'go'}" data-do="${d}">${t}</button>`).join('')}</div></div>`; return head(busy ? 'Loading what’s around you' : 'Finding where you are', busy ? 'Hills first, then buildings and names.' : 'This takes a few seconds.', busy ? `<div class="bar"><i data-share="${Math.max(0.04, busy.done / Math.max(1, busy.all)).toFixed(2)}"></i></div>` : ''); }
  if (S.final && S.miss.names && S.miss.houses && !S.things.length) return `<div class="top none"><div class="now"><h1>Couldn’t load the names</h1><p>The land is here, but names need internet the first time.</p></div><div class="acts"><button class="go" data-do="again">Try again</button></div></div>`;
  const { seen, hidden } = app.lists(), best = seen.filter((t) => t.kind !== 'island' && (HILL.includes(t.kind) ? t.high : t.tall)).reduce((a, t) => (!a || (HILL.includes(t.kind) ? t.high : t.tall) > (HILL.includes(a.kind) ? a.high : a.tall) ? t : a), null), shown = seen.filter((t) => t !== f).slice(0, 60);
  const none = seen.length ? ['Point at something', 'Its name shows up here.'] : hidden.length ? ['Nothing in plain view', app.there ? 'Hills or buildings are in the way.' : 'Hills or buildings are in the way. Higher up you’d see more.'] : ['Nothing with a name here', 'No hills or known buildings around.'];
  return head(...(f ? [esc(f.name), esc(f.seen || f.kind === 'house' ? `${line(f)}` : `${line(f)}. ${behind(f)}.`)] : none))
    + shown.map((t) => row(t, best)).join('')
    + (hidden.length ? `<h2>Around here, but hidden</h2>${hidden.slice(0, 40).map((t) => row(t)).join('')}` : '')
    + `<p class="note">${S.final ? '' : 'Still loading more. '}${app.missing()}</p>`;
}
function one(t) {
  const w = t.facts, h = HILL.includes(t.kind) ? t.high : t.tall, y = t.wiki?.y ?? null, part = t.seen && HILL.includes(t.kind) && t.show * t.d < h * 0.6 ? Math.round(t.show * t.d) : 0, pic = w?.pic ?? t.wiki?.i, ins = t.inside;
  return `<div class="one">${pic ? `<figure><img src="${esc(pic)}" alt="${esc(t.name)}" decoding="async"></figure>` : ''}<h1>${esc(t.name)}</h1>${t.other ? `<p class="by">${esc(t.other)}</p>` : ''}<p class="by">${esc(cap(about(t) ?? line(t)))}</p>
${w?.text ? `<p class="text">${esc(w.text)}</p>` : w === undefined && t.kind !== 'house' ? '<p class="text soft">Looking it up…</p>' : ''}
${facts([[HILL.includes(t.kind) ? 'Height' : 'Height', h ? `${tall(h)}${HILL.includes(t.kind) ? ' above the sea' : ''}` : ''], ['Floors', t.floors || ''], ['Opened', y ? (y < 0 ? `${-y} BC` : y) : ''], ['From here', t.here ? 'You’re right here' : `${far(t.d)} ${side(t.az)}`], ['You see', t.here ? '' : t.seen ? (part > 5 ? `only the top ${tall(part)}` : '') : `nothing of it. ${behind(t)}.`]])}
${ins && (ins.length || t.kind === 'house') ? `<h2>What’s inside</h2>${ins.length ? `<ul class="shops">${ins.slice(0, ui.more ? 40 : 8).map((s) => `<li><b>${esc(s.name)}</b><span>${esc(cap(s.what))}</span></li>`).join('')}</ul>${ins.length > 8 && !ui.more ? `<button class="link" data-do="more">Show all ${ins.length}</button>` : ''}` : '<p class="note">Nothing on the map for this building.</p>'}` : ins === null ? '<h2>What’s inside</h2><p class="note">Couldn’t load that. Check your internet.</p>' : t.asking ? '<h2>What’s inside</h2><p class="note">Looking it up…</p>' : ''}
<div class="acts">${t.kind !== 'house' && !t.here && (HILL.includes(t.kind) || t.tall > 60) ? `<button class="btn" data-do="top">Look from the top</button>` : ''}<a class="btn" href="https://maps.apple.com/?daddr=${t.lat.toFixed(5)},${t.lon.toFixed(5)}" ${OUT}>Directions</a></div>
${w?.url ? `<p class="small">Text and picture: <a href="${esc(w.url)}" ${OUT}>Wikipedia</a></p>` : ''}</div>`;
}
const VIEWS = [['Shibuya Sky, Tokyo', 35.65845, 139.70245, 229, 250], ['Kerry Park, Seattle', 47.62948, -122.35992, 0, 175], ['Gornergrat, Zermatt', 45.98330, 7.78460, 0, 255], ['Victoria Peak, Hong Kong', 22.27110, 114.15010, 28, 25], ['Brooklyn Bridge Park, New York', 40.70030, -73.99670, 0, 320], ['Montparnasse Tower, Paris', 48.84210, 2.32200, 210, 318], ['Table Mountain, Cape Town', -33.95750, 18.40310, 0, 330], ['Sugarloaf, Rio de Janeiro', -22.94930, -43.15460, 0, 265]];
function places() {
  const own = ui.own, typed = ui.q.trim().length > 1, hits = ui.hits;
  return `<div class="one"><h1>${own ? 'Where are you?' : 'Look from another place'}</h1><p class="by">${own ? 'Type an address, a station or a building close by. The camera stays on.' : 'Your camera can’t see that far, so the view is drawn from the real hills and buildings there.'}</p><input class="field" id="q" type="search" placeholder="${own ? 'An address, a station, a building' : 'A place, a mountain, a viewpoint'}" autocomplete="off" autocorrect="off" enterkeyhint="search" value="${esc(ui.q)}"><div id="hits">${typed ? (hits === null ? '<p class="note">Couldn’t search. Check your internet.</p>' : hits ? (hits.length ? hits.map((p, i) => `<button class="row" data-hit="${i}"><span class="what"><b>${esc(p.n)}</b><span class="sub">${esc(p.w)}</span></span></button>`).join('') : '<p class="note">Nothing found with that name.</p>') : '<p class="note">Searching…</p>') : own ? '' : `${app.there ? '<button class="row" data-do="home"><span class="what"><b>Where I am</b><span class="sub">Back to your own view</span></span></button>' : ''}<h2>Famous views</h2>${VIEWS.map((v, i) => `<button class="row" data-view="${i}"><span class="what"><b>${v[0]}</b></span></button>`).join('')}`}</div></div>`;
}
/** How this page gets to know where you are, step by step, for the phone it runs on. */
function help() {
  const ua = navigator.userAgent, ios = /iPhone|iPad/.test(ua), home = matchMedia('(display-mode: standalone)').matches || navigator.standalone, again = home ? 'Close Landmarks completely and open it again. When it asks for your location, allow it.' : 'Come back here and reload the page.';
  const steps = ios ? ['Open the <b>Settings</b> app, then <b>Privacy &amp; Security</b>, then <b>Location Services</b>. The switch at the top has to be on.', 'Further down, tap <b>Safari Websites</b>. Choose <b>While Using the App</b> and turn on <b>Precise Location</b>.', ...(home ? [] : ['In Safari, tap the icon on the left of the address bar, then <b>Website Settings</b>. If you don’t see it, tap <b>⋯</b> in that menu first. Set <b>Location</b> to <b>Allow</b>.']), again]
    : ['Turn on the location of your device.', ...(home ? [] : ['Tap the icon on the left of the address bar, open the permissions of this page and allow <b>Location</b>.']), again];
  return `<div class="one"><h1>Turn your location on</h1><ol class="steps">${steps.map((s) => `<li>${s}</li>`).join('')}</ol><div class="acts"><button class="btn" data-do="gps">Try again</button><button class="btn" data-do="stand">Type where I am</button></div></div>`;
}
const two = (k, list, now) => `<span class="two">${list.map(([v, t]) => `<button data-set="${k}:${v}" aria-pressed="${String(now) === String(v)}">${t}</button>`).join('')}</span>`;
function settings() {
  const S = app.scene, up = S?.spot.up ?? 0;
  return `<div class="one"><h1>Settings</h1>
<div class="set tall"><span>How high up you are<small>${S?.spot.phone ? 'From your phone. Change it if it’s wrong.' : 'On a tower or a high floor you see more. Set it here.'}</small></span><span class="step"><button data-up="-1" aria-label="Lower"${up < 1 ? ' disabled' : ''}>−</button><output>${up < 2 ? 'On the ground' : `${tall(up)} up`}</output><button data-up="1" aria-label="Higher">+</button></span></div>
<div class="set"><span>Things behind other things<small>Shown with a dashed line</small></span>${two('hidden', [['auto', 'Some'], ['on', 'All'], ['off', 'None']], set.hidden)}</div>
<div class="set"><span>Heights and distances</span>${two('feet', [['0', 'metres'], ['1', 'feet']], set.feet ? 1 : 0)}</div>
<div class="set"><span>Names in the wrong spot?<small>In a street, turn around once, slowly: then the app finds your exact spot by itself. Or drag the view with one finger until the white line sits on the real edge of the sky.</small></span></div>
<div class="acts"><button class="btn" data-do="forget">Forget the lining up</button><button class="btn" data-do="copy">Copy readings</button></div><p class="small">If something is off, paste the readings to Claude.</p>
<h2>Where it all comes from</h2>
<p class="small">Mountains, islands and towns: <a href="https://openfreemap.org" ${OUT}>OpenFreeMap</a>, <a href="https://www.openmaptiles.org/" ${OUT}>© OpenMapTiles</a>, data from <a href="https://www.openstreetmap.org/copyright" ${OUT}>OpenStreetMap</a>. Buildings and shops: <a href="https://docs.overturemaps.org/attribution" ${OUT}>Overture Maps Foundation</a>, OpenStreetMap. Heights of the land: <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" ${OUT}>Terrain Tiles</a> (SRTM, USGS and others). Facts and pictures: <a href="https://en.wikipedia.org" ${OUT}>Wikipedia</a> and <a href="https://www.wikidata.org" ${OUT}>Wikidata</a>. Search: <a href="https://photon.komoot.io" ${OUT}>Photon</a>.</p>
<p class="small">The camera picture never leaves your phone. Your place is rounded to about 10 km before it’s used to look up names; for buildings, the servers see which 2 km square you’re in.</p></div>`;
}

// ---------- putting it together ----------
export function paint() {
  const page = ui.page, t = page === 'one' ? app.thing(ui.pick) : null; if (page === 'one' && !t) { ui.page = 'list'; ui.pick = null; size('peek'); return paint(); }
  back.hidden = page === 'list'; panel.dataset.page = page;
  if (page === 'places') { if (!$('#q')) { drawn = ''; put(places()); } return; } // typing must not be interrupted
  put(page === 'settings' ? settings() : page === 'help' ? help() : page === 'one' ? one(t) : list());
}
export function hits() { const box = $('#hits'); if (ui.page !== 'places' || !box) return; const t = document.createElement('template'); t.innerHTML = places(); box.replaceChildren(...t.content.querySelector('#hits').childNodes); drawn = ''; }
export function open(key) { ui.pick = key; ui.page = 'one'; ui.more = false; body.scrollTop = 0; app.learn(key); paint(); size('half'); app.face(key); }
export function home() { ui.pick = null; ui.page = 'list'; body.scrollTop = 0; paint(); size('peek'); }
export function page(p, own = false) { ui.page = p; ui.own = own; ui.pick = null; body.scrollTop = 0; if (p === 'places') { ui.q = ''; ui.hits = undefined; drawn = ''; body.replaceChildren(); } paint(); size('full'); }

// ---------- pulling the sheet up and down ----------
const wide = matchMedia('(orientation: landscape) and (min-width: 640px)');
let peek = 0;
const measure = () => { const d = document.createElement('div'); d.className = 'ruler'; document.body.append(d); const h = d.offsetHeight; d.remove(); return h; };
const heights = () => ({ peek: (peek ||= measure()), half: Math.round(innerHeight * 0.58), full: innerHeight - Math.round(innerHeight * 0.09) });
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
    held = false; if (!on) return; on = false; if (!moved) return; const h = heights(), now = panel.offsetHeight, v = (now - h0) / Math.max(1, e.timeStamp - t0), aim = now + v * 140;
    size(Object.entries(h).reduce((a, b) => (Math.abs(b[1] - aim) < Math.abs(a[1] - aim) ? b : a))[0]); if (ui.at === 'peek' && ui.page !== 'list') home();
  };
  panel.addEventListener('touchstart', down, { passive: true }); panel.addEventListener('touchmove', move, { passive: false }); panel.addEventListener('touchend', end); panel.addEventListener('touchcancel', end);
  addEventListener('resize', () => { peek = 0; size(ui.at); });
}

export function begin(a) {
  app = a; pulling(); let wait = 0;
  $('#handle').addEventListener('click', () => size(ui.at === 'peek' ? 'half' : 'peek'));
  $('#seek').addEventListener('click', () => page('places')); $('#gear').addEventListener('click', () => page('settings'));
  back.addEventListener('click', home);
  body.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return; const s = b.dataset;
    if (s.pick) return open(s.pick);
    if (s.set) { const i = s.set.indexOf(':'), k = s.set.slice(0, i), v = s.set.slice(i + 1); change({ [k]: k === 'feet' ? v === '1' : v }); app.changed(); return paint(); }
    if (s.up) return app.climb(+s.up);
    if (s.view) { const v = VIEWS[+s.view]; app.visit({ name: v[0], lat: v[1], lon: v[2], up: v[3], az: v[4] }); return home(); }
    if (s.hit) { const p = ui.hits?.[+s.hit]; if (p) { app[ui.own ? 'stand' : 'visit']({ name: p.n, lat: p.la, lon: p.lo }); home(); } return; }
    if (s.do === 'home') { app.visit(null); home(); } else if (s.do === 'top') { const t = app.thing(ui.pick); if (t) { app.visit({ name: t.name, lat: t.lat, lon: t.lon, up: HILL.includes(t.kind) ? 0 : t.tall }); home(); } } else if (s.do === 'more') { ui.more = true; paint(); } else if (s.do === 'places') page('places'); else if (s.do === 'stand') page('places', true); else if (s.do === 'help') page('help'); else if (s.do === 'gps') app.gps(); else if (s.do === 'again') app.again(); else if (s.do === 'forget') { app.forget(); paint(); }
    else if (s.do === 'copy') { try { await navigator.clipboard.writeText(app.readings()); app.say('Copied.'); } catch { app.say('Couldn’t copy.'); } }
  });
  body.addEventListener('input', (e) => { if (e.target.id !== 'q') return; ui.q = e.target.value; ui.hits = undefined; hits(); clearTimeout(wait); const q = ui.q.trim(); if (q.length > 1) wait = setTimeout(async () => { const r = await app.find(q).catch(() => null); if (ui.q.trim() === q) { ui.hits = r; hits(); } }, 320); });
  body.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'q') { e.target.blur(); if (ui.hits?.length === 1) body.querySelector('[data-hit]')?.click(); } });
  body.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.closest('figure').remove(); }, true);
  size('peek');
}
export const isWide = () => wide.matches;
