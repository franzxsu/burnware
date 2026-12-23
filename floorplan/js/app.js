// Starts everything: the list of plans, settings, and which screen is showing.
import { picture, surface, units } from './draw.js';
import { total } from './shape.js';
import { S, blank, clean, planOf, savePlans, saveSet } from './store.js';
import { E, addRoom, colors, done, leave, mark, onFresh, openPlan, panel, readSize, small, smallUnit } from './plan.js';
import { $, act, close, html, icon, open, put, say } from './ui.js';
import { measure } from './scan.js';
import { open3d } from './room3d.js';
import { fromLink, shareSheet } from './share.js';
import { headset, scanRoom } from './room.js';
import './carry.js';

const app = $('#app'); units.feet = S.set.feet;
const go = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };
const when = (t) => { const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : new Date(t).toLocaleDateString('en', { day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); };
const corner = html`<svg class="corner" viewBox="0 0 430 330" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path class="w1" d="M0 0h262v212L0 298z"/><path class="w2" d="M262 0h168v288l-168-76z"/><path class="wood" d="M262 212 0 298v32h430v-42z"/><path class="plank" d="M262 212 72 330M262 212l-72 118M262 212l38 118M262 212l140 118"/><path class="edge" d="M262 0v212"/><path class="skirt" d="M262 212 0 298M262 212l168 76"/><path class="frame" d="M60 50h110v84H60z"/><path class="art" d="M68 58h94v68H68z"/><path class="hill" d="m68 126 30-34 20 20 14-12 30 26z"/><path class="win" d="M318 26h76v104l-76-24z"/><path class="bar" d="M356 26v92"/><g class="aim" transform="translate(262 212)"><circle r="42" class="halo"/><circle r="42"/><path d="M-64 0h34M30 0h34M0-64v34M0 30v34"/><circle r="5.500" class="dot"/></g></svg>`;

function home() {
  leave(); document.title = 'Floor Plan'; const list = [...S.plans].sort((a, b) => b.at - a.at), pwa = matchMedia('(display-mode: standalone)').matches || navigator.standalone, iphone = /iPhone|iPad/.test(navigator.userAgent);
  put(app, list.length ? html`<div class="home" data-key="home"><header class="top"><h1>Floor plans</h1><button data-do="settings" class="ib" aria-label="Settings">${icon.gear}</button></header><ul class="plans">${list.map((p) => html`<li data-key="${p.id}"><a href="#plan/${p.id}"><canvas data-thumb="${p.id}" width="1" height="1"></canvas><b>${p.name || 'Untitled plan'}</b><small>${p.rooms.length ? `${p.rooms.length === 1 ? '1 room' : `${p.rooms.length} rooms`}, ${surface(total(p))}` : 'Empty'}</small><small>Changed ${when(p.at)}</small></a></li>`)}</ul><div class="low"><button data-do="new" class="go">${headset ? 'Scan a room' : 'Measure a room'}</button><button data-do="newtype" class="alt">Type its sizes</button><button data-do="typecode" class="link">Type a code from another device</button></div></div>`
    : html`<div class="first" data-key="first">${corner}<div class="say">${headset ? html`<h1>Scan a room with your headset</h1><p>Look around. The walls, doors, windows and furniture become a floor plan with sizes, and you can send it to your phone.</p><button data-do="new" class="go wide">Scan this room</button>` : html`<h1>Measure a room with your phone</h1><p>Stand in the room and tap its corners through the camera. You get a floor plan with sizes, and you can see which furniture fits.</p><button data-do="new" class="go wide">Measure a room</button>`}<button data-do="newtype" class="alt wide">Type its sizes instead</button><button data-do="typecode" class="link wide">Type a code from another device</button><p class="fine">${headset ? 'Pages never see what the cameras see, only shapes with names.' : 'The camera picture never leaves your phone.'} ${iphone && !pwa ? 'To keep this as an app, tap Share (in newer Safari it’s behind the … button), then Add to Home Screen.' : ''}</p></div></div>`);
  requestAnimationFrame(thumbs);
}
function thumbs() { const d = Math.min(3, devicePixelRatio || 1); for (const c of app.querySelectorAll('[data-thumb]')) { const p = planOf(c.dataset.thumb), w = c.clientWidth, h = c.clientHeight; if (!p || !w) continue; const pic = picture(p, w, h, d, { colors: colors(), pad: 16, most: 60 }); c.width = pic.width; c.height = pic.height; c.getContext('2d').drawImage(pic, 0, 0); } }
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (!E.on) thumbs(); }); addEventListener('resize', () => { if (!E.on) thumbs(); });

function route() {
  close(); const h = location.hash.slice(1), [page, id] = h.split('/'); if (h.startsWith('p=')) { shared(h.slice(2)); return; }
  if (page === 'plan' && planOf(id)) { openPlan(id); document.title = `${E.plan.name || 'Untitled plan'}, Floor Plan`; } else home();
}
/** A plan that came with a link. It is only kept once you say so. */
async function shared(data) {
  const p = clean(await fromLink(data)); if (!p) { history.replaceState(null, '', '#'); home(); say('That link is damaged or incomplete, so the plan can’t be shown.', { ms: 7000 }); return; }
  const same = S.plans.find((o) => o.from === data.slice(0, 80)); if (same) { history.replaceState(null, '', `#plan/${same.id}`); route(); return; }
  p.from = data.slice(0, 80); p.name ||= 'Shared plan'; S.plans.push(p); savePlans(); history.replaceState(null, '', `#plan/${p.id}`); route(); say(`“${p.name}” is now one of your plans.`);
}
addEventListener('hashchange', route);

/** The first room makes the plan it belongs to. */
function fresh(r) { const p = blank(); S.plans.push(p); p.rooms.push(r); savePlans(); go(`#plan/${p.id}`); }
onFresh(fresh);
act('home', () => go('#')); const start = () => (headset ? scanRoom() : measure()); act('new', start); act('measure', () => { close(); start(); }); act('newtype', () => $('[data-do="type"]') ? 0 : typeNew()); const typeNew = () => { const b = document.createElement('button'); b.dataset.do = 'type'; b.hidden = true; document.body.append(b); b.click(); b.remove(); };
act('3d', () => open3d()); act('share', () => shareSheet());
act('name', () => { open(html`<div class="sh"><div class="sheethead"><h2>Name of this plan</h2><button data-do="shut" class="ib" aria-label="Close">${icon.close}</button></div><form class="naming"><label class="num"><span>Name</span><span class="in"><input name="n" type="text" maxlength="60" autocomplete="off" value="${E.plan.name}" placeholder="For example: New apartment"></span></label><button class="go wide">Save the name</button></form><button data-do="erase" class="alt wide warn">Delete this plan</button></div>`).querySelector('input').focus(); });
document.addEventListener('submit', (e) => { const f = e.target.closest('.naming'); if (!f) return; e.preventDefault(); mark(); E.plan.name = f.elements.n.value.trim(); close(); done(); document.title = `${E.plan.name || 'Untitled plan'}, Floor Plan`; });
act('erase', () => { const p = E.plan, i = S.plans.indexOf(p); S.plans.splice(i, 1); savePlans(); close(); go('#'); say(`${p.name || 'The plan'} is deleted.`, { ms: 8000, label: 'Undo', run: () => { S.plans.splice(i, 0, p); savePlans(); route(); } }); });

act('settings', () => {
  open(html`<div class="sh"><div class="sheethead"><h2>Settings</h2><button data-do="shut" class="ib" aria-label="Close">${icon.close}</button></div><h3>Sizes in</h3><div class="seg" role="radiogroup" aria-label="Sizes in"><button data-do="units" data-v="m" role="radio" aria-checked="${String(!units.feet)}">Metres</button><button data-do="units" data-v="ft" role="radio" aria-checked="${String(units.feet)}">Feet and inches</button></div>${headset ? '' : html`<h3>How high you hold the phone</h3><p>${S.set.height ? `${small(S.set.height)} ${smallUnit()} above the floor, from the last time you measured. You’ll be asked again for every new room.` : 'You’ll measure this before the first room.'}</p>`}<h3>About</h3><p>Everything stays on this device. There is no account, and no picture is ever sent anywhere. Plans made here disappear if you clear your browser’s data, so share the important ones.</p><p>If you send a plan with a code, it is scrambled first. The server can’t read it and forgets it after 15 minutes.</p><p>The typeface is Wix Madefor, under the SIL Open Font License.</p></div>`);
});
act('units', (el) => { units.feet = el.dataset.v === 'ft'; saveSet({ feet: units.feet }); el.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', b === el)); if (E.on) { panel(); } else home(); });

// iOS 27.0 and 27.1 only show a home-screen icon that is part of the page itself
if (/Version\/27\.[01]/.test(navigator.userAgent)) fetch('/floorplan/icons/icon-180.png').then((r) => r.blob()).then((b) => { const f = new FileReader(); f.onload = () => { $('link[rel=apple-touch-icon]').href = f.result; }; f.readAsDataURL(b); }).catch(() => {});
if ('serviceWorker' in navigator && !/^(localhost|127)/.test(location.hostname)) { navigator.serviceWorker.register('/floorplan/sw.js').then(() => navigator.serviceWorker.ready).then((r) => { r.active?.postMessage('check'); document.addEventListener('visibilitychange', () => { if (!document.hidden) r.active?.postMessage('check'); }); }).catch(() => {}); navigator.serviceWorker.addEventListener('message', (e) => { if (e.data === 'updated') say('There’s a new version. It opens the next time you start the app.'); }); }
route(); window.floorplan = { E, S, addRoom, readSize };
