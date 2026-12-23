// What the page does with a scan from the headset: a new plan, or one more room in the plan that is open.
import { headset, scan } from './headset.js';
import { giveCode } from './carry.js';
import { picture } from './draw.js';
import { WALL, bounds, outline, thingsIn } from './shape.js';
import { inside } from './math.js';
import { E, colors, done, mark, show } from './plan.js';
import { S, blank, savePlans, saveSet } from './store.js';
import { $, act, close, html, icon, open, say } from './ui.js';

export { headset };
let kept = null;
export function scanRoom() {
  if (S.set.seenheadset) { begin(); return; }
  open(html`<div class="sh"><div class="sheethead"><h2>How it works</h2><button data-do="shut" class="ib" aria-label="Close">${icon.close}</button></div><ol><li><span>Stand in the room. If your Quest asks whether this page may use spatial data, allow it. That’s how it gets the walls and furniture.</span></li><li><span>The walls, doors, windows and furniture light up with their sizes. If the room is new to your Quest, it asks you to look around first.</span></li><li><span>Press <b>Use this room</b>.</span></li></ol><p>Pages never see the camera picture, only shapes with names.</p><button data-do="scannow" class="go wide">Start</button></div>`);
}
act('scannow', () => { close(); begin(); });
async function begin() {
  const onto = E.on ? E.plan : null, got = await scan({ spot: onto?.spot ?? null }); if (got.rooms) saveSet({ seenheadset: true });
  if (got.why) { const t = { denied: 'Your Quest didn’t let this page start. Allow it to use spatial data and try again.', blocked: 'This page may not see your room yet. Allow spatial data for it in the browser, then start again.', failed: 'The scan didn’t start. Close other apps on your Quest and try again.' }[got.why]; if (t) say(t, { ms: 8000 }); return; }
  if (got.sure) { take(got, onto); return; }
  // left with the headset's own button instead of "Use this room": nothing is lost
  kept = { got, onto }; const el = open(html`<div class="sh"><div class="sheethead"><h2>Use the room your Quest saw?</h2><button data-do="shut" class="ib" aria-label="Close">${icon.close}</button></div><canvas class="seen" width="1" height="1"></canvas><button data-do="takeit" class="go wide">Use it</button><button data-do="scanagain" class="alt wide gap">Scan again</button></div>`), c = $('.seen', el), d = Math.min(3, devicePixelRatio || 1), p = picture({ rooms: got.rooms, things: got.things }, c.clientWidth, c.clientHeight, d, { colors: colors(), pad: 40, dims: true, names: true }); c.width = p.width; c.height = p.height; c.getContext('2d').drawImage(p, 0, 0);
}
act('takeit', () => { const k = kept; kept = null; close(); if (k) take(k.got, k.onto); }); act('scanagain', () => { kept = null; close(); begin(); });
const middle = (r) => { const p = outline(r); return p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0]); }, same = (a, b) => inside(middle(a), outline(b)) && inside(middle(b), outline(a));
const move = (got, d) => { for (const o of [...got.rooms, ...got.things]) { o.x = Math.round((o.x + d[0]) * 1e4) / 1e4; o.y = Math.round((o.y + d[1]) * 1e4) / 1e4; } };
/** Puts scanned rooms where they belong. */
export function take(got, onto) {
  const all = { rooms: got.rooms, things: got.things }, shift = (d) => { move(all, d); if (got.spot && !got.fixed) { got.spot = { ...got.spot, x: got.spot.x + d[0], y: got.spot.y + d[1] }; } };
  if (!onto || !S.plans.includes(onto) || !onto.rooms.length) {
    const b = bounds(all), c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], p = onto ?? blank(); shift([-c[0], -c[1]]); if (onto) mark(); Object.assign(p, all, { things: [...(onto?.things ?? []), ...all.things] }); p.name ||= all.rooms.length > 1 ? 'Home' : all.rooms[0].name; if (got.spot) p.spot = got.spot;
    if (!onto) { S.plans.push(p); savePlans(); location.hash = `#plan/${p.id}`; } else { done(); show(); } setTimeout(() => { if (E.plan === p) giveCode(true); }, 150); return p;
  }
  mark(); let again = 0;
  if (got.fixed) for (const r of all.rooms) { const old = onto.rooms.find((o) => same(o, r)); if (!old) continue; again++; const gone = new Set(thingsIn(onto, old).filter((t) => t.real)); onto.things = onto.things.filter((t) => !gone.has(t)); r.name = old.name; onto.rooms.splice(onto.rooms.indexOf(old), 1); }
  else { const a = bounds({ rooms: onto.rooms, things: [] }), b = bounds(all); shift([a[2] + WALL * 4 - b[0], a[3] - b[3]]); }
  const names = new Set(onto.rooms.map((r) => r.name)); for (const r of all.rooms) { if (!names.has(r.name)) { names.add(r.name); continue; } const base = r.name.replace(/ \d+$/, ''); let n = 2; while (names.has(`${base} ${n}`)) n++; r.name = `${base} ${n}`; names.add(r.name); }
  onto.rooms.push(...all.rooms); onto.things.push(...all.things); if (got.spot && !onto.spot) onto.spot = got.spot; E.pick = null; done(); show();
  say(again ? `${again === 1 ? 'The room is' : `${again} rooms are`} up to date.` : got.fixed ? 'Added, right where it is.' : 'Added next to the others. Drag it to where it belongs.', { ms: 9000, label: 'Send to phone', run: () => giveCode(true) }); return onto;
}
