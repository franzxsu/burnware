// Subs: the screens, and what happens when you tap something.
import { KINDS, WHOLE, cutTime } from './cuts.js';
import * as F from './feed.js';
import { pack, readFile, unpack } from './lists.js';
import { P, close as shut, cut, onPlayer, open as play, rate, seek, show, sure, toggle, warm } from './player.js';
import { S, keep, save, tidy } from './store.js';
import { ago, clock, day, long, piece } from './titles.js';
import { $, act, close, copy, html, icon, open, put, say } from './ui.js';

const app = $('#app'), watch = $('#watch'), strip = $('#strip'), info = $('#about'), bar = $('#bar');
const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1), installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const page = () => { const [a = '', b = ''] = location.hash.slice(1).split('/'); return [a, decodeURIComponent(b)]; }, go = (h) => { location.hash = h; };
const lone = keep.get('lone', {}); // videos that were opened from a link, not from a channel in the list
const item = (v) => F.find(v) ?? lone[v] ?? null, n = (x, one, many = `${one}s`) => `${x} ${x === 1 ? one : many}`;

// ---------- pictures ----------
const broken = new Set(); // addresses that had no picture
function pic(v, big) { const u = F.pictures(v, big).find((x) => !broken.has(x)); return u ? html`<img src="${u}" data-pic alt="" ${big ? '' : html`loading="lazy"`} decoding="async" referrerpolicy="no-referrer">` : ''; }
const noPic = (e) => { if (e.target.dataset?.pic === undefined || broken.has(e.target.src)) return; broken.add(e.target.src); draw(); };
document.addEventListener('error', noPic, true);
document.addEventListener('load', (e) => { if (e.target.dataset?.pic !== undefined && e.target.naturalWidth <= 120) noPic(e); }, true); // YouTube answers with a small grey picture when it doesn't have one

// ---------- rows ----------
function facts(a, i, by = true) {
  const left = a.pos > 20 && a.len ? `${long(a.len - a.pos)} left` : a.len ? long(a.len) : '';
  return html`${by ? html`<span class="by">${i.by}</span>` : ''}<span>${[left, a.cut >= 5 ? `${long(a.cut)} cut` : '', by ? '' : ago(i.p)].filter(Boolean).join(', ')}</span>`;
}
const whole = (a) => (WHOLE[a.whole] ? html`<em class="tag">${WHOLE[a.whole]}</em>` : '');
const progress = (a) => (a.pos > 20 && a.len ? html`<svg class="prog" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="4"/><rect class="in" width="${Math.min(100, a.pos / a.len * 100).toFixed(1)}" height="4"/></svg>` : '');
function row(i, by = true) {
  const a = F.about(i); return html`<li data-key="v${i.v}" class="${a.done ? 'done' : ''}"><a href="#watch/${i.v}"><span class="pic">${pic(i.v)}${progress(a)}</span><span class="tx"><b>${a.title}</b>${whole(a)}<small>${facts(a, i, by)}</small></span></a><button class="more" data-do="more" data-v="${i.v}" aria-label="More for ${a.title}">${a.done ? icon.done : icon.more}</button></li>`;
}
function first(i) { const a = F.about(i); return html`<article class="top" data-key="t${i.v}"><a href="#watch/${i.v}"><span class="pic">${pic(i.v, true)}${progress(a)}</span><span class="tx"><b>${a.title}</b>${a.was ? html`<span class="was">Was called <s>${a.was}</s></span>` : ''}${whole(a)}<small>${facts(a, i)}</small></span></a><button class="more" data-do="more" data-v="${i.v}" aria-label="More for ${a.title}">${icon.more}</button></article>`; }

// ---------- pages ----------
const opened = new Set(); // groups somebody opened: "9 more from ..."
/** No channel gets to fill a whole day: after three of its videos, the rest waits behind one line. */
function group(l) {
  const days = [], many = new Map(); for (const i of l) { const k = `${day(i.p)}${i.c}`; many.set(k, (many.get(k) ?? 0) + 1); }
  for (const i of l) {
    const d = day(i.p), k = `${d}${i.c}`; let g = days.at(-1); if (g?.d !== d) days.push(g = { d, rows: [], by: new Map() }); const c = (g.by.get(k) ?? 0) + 1; g.by.set(k, c);
    if (c <= 3 || many.get(k) < 5 || opened.has(k)) g.rows.push(i); else if (c === 4) g.rows.push({ more: k, by: i.by, n: many.get(k) - 3 });
  }
  return days;
}
const rows = (l) => html`<ul class="rows">${l.map((i) => (i.more ? html`<li data-key="m${i.more}" class="rest"><button data-do="rest" data-k="${i.more}">${i.n} more from ${i.by}</button></li>` : row(i)))}</ul>`;
function ending(left) {
  const bad = S.channels.filter((c) => S.feeds[c.id]?.bad === 'busy'), gone = S.channels.filter((c) => S.feeds[c.id]?.bad === 'gone'), names = (l) => l.slice(0, 3).map((c) => c.name || 'a new one').join(', ') + (l.length > 3 ? ` and ${l.length - 3} more` : ''), week = F.savedWeek();
  return html`<footer class="end"><p class="big">${left ? 'That’s everything.' : 'You’re caught up.'} No Shorts, no “up next”.</p>
    ${week >= 60 ? html`<p>${long(week)} of ads and filler skipped this week.</p>` : ''}
    ${F.work.offline ? html`<p>No internet right now, so this is what came last time.</p>` : bad.length ? html`<p>YouTube didn’t answer for ${names(bad)}.</p>` : ''}${gone.length ? html`<p>${names(gone)} can’t be found on YouTube any more.</p>` : ''}
    <p class="links"><button data-do="check" ${F.work.all ? 'disabled' : ''}>${F.work.all ? 'Checking' : 'Check again'}</button>${left > 1 ? html`<button data-do="clear">Clear the list</button>` : ''}${iOS && !installed ? html`<button data-do="icon">Put it on your home screen</button>` : ''}</p></footer>`;
}
function home() {
  if (!S.channels.length) return start();
  const l = F.left(), days = group(l), today = days[0]?.d === 'Today', all = F.work.all, line = all > 10 && F.work.fill ? `Checking ${F.work.done} of ${all}` : all && !l.length ? `Checking ${n(all, 'channel')}` : l.length ? `${l.length} new, then it ends` : 'Nothing new';
  return html`<header class="head"><h1>Today</h1><p>${line}</p></header>${!today && l.length ? html`<p class="quiet">Nothing new yet today.</p>` : ''}
    ${days.map((g, k) => { const big = k === 0 && !g.rows[0].more, rest = big ? g.rows.slice(1) : g.rows; return html`<section data-key="d${g.d}">${g.d === 'Today' ? '' : html`<h2>${g.d}</h2>`}${big ? first(g.rows[0]) : ''}${rest.length ? rows(rest) : ''}</section>`; })}${ending(l.length)}`;
}
const finder = (label) => html`<form class="find" data-own><label for="q">${label}</label><div><input id="q" type="text" inputmode="url" placeholder="Paste a link or type a name" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="search"><button class="b pri">Find</button></div></form>`;
let found = null; // what the last search brought: { busy }, { error } or { channels, video }
function results() {
  if (!found) return ''; if (found.busy) return html`<p class="quiet" role="status">Looking</p>`;
  if (found.error) return html`<p class="quiet" role="alert">${{ none: 'No channel or video like that. Open it in YouTube, tap Share, then Copy link, and paste that here.', link: 'That isn’t a link to a channel or a video. In YouTube, tap Share, then Copy link, and paste that here.', private: 'That video is private, or its owner only allows it on YouTube.', offline: 'No internet right now.' }[found.error] ?? 'YouTube didn’t answer. Try again in a moment.'}</p>`;
  const had = new Set(S.channels.map((c) => c.id));
  return html`${found.video ? html`<div class="card" data-key="fv"><a class="pic" href="#watch/${found.video.v}">${pic(found.video.v)}</a><span class="tx"><b>${found.video.t}</b><small>${found.video.by}</small></span><a class="b pri" href="#watch/${found.video.v}">Watch</a></div>` : ''}
    ${found.channels.map((c) => html`<div class="card" data-key="f${c.id}">${c.pic ? html`<img class="face" src="${c.pic}" alt="" referrerpolicy="no-referrer">` : ''}<span class="tx"><b>${c.name}</b><small>${[c.handle, c.subs ? `${c.subs} subscribers` : ''].filter(Boolean).join(', ')}</small></span>${had.has(c.id) ? html`<span class="b flat">Added</span>` : html`<button class="b pri" data-do="add" data-id="${c.id}">Add</button>`}</div>`)}`;
}
const start = () => html`<header class="head"><h1>Subs</h1></header><p class="lead">Pick the channels you watch. You get their new videos, without sponsor ads, clickbait titles and Shorts. When you’ve seen them, it ends.</p>${finder('Add your first channel')}<div class="found">${results()}</div><button class="wide" data-do="bring"><span>Bring over all your subscriptions<small>From a file that Google makes for you</small></span>${icon.next}</button>`;
function channels() {
  const l = [...S.channels].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })), last = (c) => { const f = S.feeds[c.id]; return f?.bad === 'gone' ? 'Can’t be found any more' : f?.videos[0] ? `Last video ${ago(f.videos[0].p)}` : f?.at ? 'No videos' : 'Not checked yet'; };
  return html`<header class="head"><h1>Channels</h1><p>${S.channels.length || ''}</p></header>${finder('Add a channel, or watch any video')}<div class="found">${results()}</div>
    ${l.length ? html`<ul class="list">${l.map((c) => html`<li data-key="c${c.id}"><a href="#channel/${c.id}"><span><b>${c.name || 'A new channel'}</b><small>${last(c)}</small></span>${icon.next}</a></li>`)}</ul>` : ''}
    <ul class="list extra"><li><button data-do="bring"><span>Bring over all your subscriptions<small>From a file that Google makes for you</small></span>${icon.next}</button></li><li><a href="#settings"><span>Settings<small>What gets cut, titles, pictures</small></span>${icon.next}</a></li></ul>`;
}
function channel(id) {
  const c = S.channels.find((x) => x.id === id); if (!c) return html`<header class="head"><h1>Not in your list</h1></header><p class="quiet"><a href="#channels">Back to your channels</a></p>`; const l = (S.feeds[id]?.videos ?? []).map((v) => ({ ...v, c: id, by: c.name }));
  return html`<header class="head"><h1>${c.name || 'A new channel'}</h1></header><p class="acts"><a class="b" href="https://www.youtube.com/channel/${id}" target="_blank" rel="noopener">Open on YouTube</a><button class="b" data-do="drop" data-id="${id}">Remove</button></p>${l.length ? html`<ul class="rows">${l.map((v) => row(v, false))}</ul>` : html`<p class="quiet">No videos yet.</p>`}`;
}
const later = () => html`<header class="head"><h1>Later</h1><p>${S.later.length || ''}</p></header>${S.later.length ? html`<ul class="rows">${S.later.map((i) => row(i))}</ul>` : html`<p class="lead">Videos you put aside wait here until you’ve watched them. Tap the three dots next to a video, then <b>Keep for later</b>.</p>`}`;
const sw = (k, on, t, d) => html`<li><label><span>${t}<small>${d}</small></span><input type="checkbox" role="switch" data-set="${k}" ${on ? 'checked' : ''}></label></li>`;
const settings = () => html`<header class="head"><h1>Settings</h1></header>
  <h2>Cut these out of videos</h2><ul class="list">${Object.entries(KINDS).map(([k, [t, d]]) => sw(`cut.${k}`, S.set.cut[k], t, d))}</ul>
  <h2>Titles and pictures</h2><ul class="list">${sw('titles', S.set.titles, 'Honest titles', 'Better ones from other viewers, and no shouting')}${sw('stills', S.set.stills, 'Stills from the video', 'Instead of the picture the channel made')}</ul>
  <h2>How far back the list goes</h2><div class="pick" role="radiogroup" aria-label="How far back the list goes">${[[1, 'Today'], [3, '3 days'], [7, 'A week'], [14, '2 weeks']].map(([d, t]) => html`<button role="radio" aria-checked="${String(F.days() === d)}" data-do="days" data-n="${d}">${t}</button>`)}</div>
  <h2>Your list</h2><ul class="list"><li><button data-do="share"><span>Open it on another device<small>Makes a link with your ${n(S.channels.length, 'channel')}</small></span>${icon.next}</button></li><li><button data-do="bring"><span>Add channels from a file</span>${icon.next}</button></li>${iOS && !installed ? html`<li><button data-do="icon"><span>Put it on your home screen</span>${icon.next}</button></li>` : ''}</ul>
  <p class="fine">Your channels and what you’ve watched stay on this device. Pictures and videos come straight from YouTube. YouTube’s own ads can still show up, and this app leaves them alone.</p>
  <p class="fine">Which parts to skip, better titles and better pictures come from people who watch. Uses <a href="https://sponsor.ajay.app/" target="_blank" rel="noopener">SponsorBlock</a> and <a href="https://dearrow.ajay.app/" target="_blank" rel="noopener">DeArrow</a> data licensed under <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener">CC BY-NC-SA 4.0</a>.</p>`;

// ---------- watching ----------
let now = null, words = '', told = null, wide = false; // the video, its description, the last skip, and whether the description is open
const SPEEDS = [1, 1.25, 1.5, 1.75, 2]; // every tap goes one up, and round again
function note() {
  const a = F.about(now), e = P.error, out = html`<a class="b" href="https://www.youtube.com/watch?v=${now.v}" target="_blank" rel="noopener">Open in YouTube</a>`;
  if (P.state === 'error') return html`<span>${e === 'script' ? 'YouTube’s player didn’t load. Check your internet.' : e === 100 ? 'This video was removed or is private.' : e === 101 || e === 150 ? 'The owner only allows this one on YouTube itself.' : 'YouTube can’t play this one here.'}</span>${e === 'script' ? html`<button class="b" data-do="again">Try again</button>` : out}`;
  if (P.state === 'ended') return html`<span class="fin">Finished.</span><button class="b" data-do="again">Play it again</button>`;
  if (told && Date.now() - told.at < 9000) return html`<b class="label">Skipped ${piece(told.c.b - told.c.a, KINDS[told.c.kinds[0]][2])}</b><button class="lk" data-do="undo">Watch it</button>`;
  if (P.state === 'ready') return html`<span>Tap the video to start it.</span>`;
  const on = P.cuts.filter((c) => !c.off && !c.mute), all = cutTime(on); if (on.length) return html`<span>${n(on.length, 'part')} cut, ${long(all)} in all</span>`;
  return S.extra[now.v] ? html`<span>${Date.now() - now.p < 864e5 ? 'Nothing marked to cut yet.' : 'Nothing to cut in this one.'}</span>` : a.cut ? '' : html`<span></span>`;
}
function drawStrip() {
  if (!now) return; const len = P.len || F.about(now).len || 0, x = (t) => (len ? Math.min(1000, t / len * 1000).toFixed(1) : 0);
  put(strip, html`<div class="note" role="status">${note()}</div>
    <div class="track" role="slider" tabindex="0" aria-label="Position in the video" aria-valuemin="0" aria-valuemax="${Math.round(len)}" aria-valuenow="${Math.round(P.t)}" aria-valuetext="${clock(P.t)} of ${clock(len)}"><svg viewBox="0 0 1000 8" preserveAspectRatio="none" aria-hidden="true"><rect class="all" width="1000" height="8"/><rect class="in" width="${x(P.t)}" height="8"/>${P.cuts.filter((c) => !c.off).map((c) => html`<rect class="cut" x="${x(c.a)}" width="${Math.max(4, x(c.b) - x(c.a)).toFixed(1)}" height="8"/>`)}</svg><i class="knob" data-x="${x(P.t)}"></i></div>
    <div class="times"><span>${clock(P.t)}</span><button data-do="speed" aria-label="Speed, ${P.rate} times">${P.rate}×</button><span>${len ? clock(len) : ''}</span></div>`);
  $('.knob', strip).style.left = `${x(P.t) / 10}%`;
}
const TIME = /(?<![\d:.])(\d{1,2}:)?(\d{1,2}):(\d\d)(?![\d:])/, secs = (m) => (m[1] ? parseInt(m[1], 10) * 3600 : 0) + Number(m[2]) * 60 + Number(m[3]);
/** Chapters: at least three lines that start or end with a time, from the beginning of the video and going up. */
function chapters(text) {
  const out = []; let gap = 0;
  for (const line of text.split('\n')) {
    const s = line.trim(), m = TIME.exec(s), name = m && s.replace(m[0], '').replace(/^[\s\-–—:|()[\]•.▶►]+|[\s\-–—:|()[\]•.]+$/g, ''), t = m && secs(m), edge = m && (/^[^\p{L}\p{N}]*$/u.test(s.slice(0, m.index)) || /^[^\p{L}\p{N}]*$/u.test(s.slice(m.index + m[0].length)));
    if (m && name && edge && (out.length ? t > out.at(-1).t : t < 5)) { out.push({ t, name }); gap = 0; } else if (out.length && s && ++gap > 2) break;
  }
  return out.length > 2 ? out : [];
}
/** The description with links that work, and times that jump. */
function rich(text) { const out = []; let rest = text; const r = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]])|((?<![\d:.])(?:\d{1,2}:)?\d{1,2}:\d\d(?![\d:]))/; for (let m; (m = r.exec(rest));) { out.push(rest.slice(0, m.index), m[1] ? html`<a href="${m[1]}" target="_blank" rel="noopener noreferrer">${m[1].replace(/^https?:\/\/(www\.)?/, '')}</a>` : html`<button class="lk" data-do="jump" data-t="${secs(TIME.exec(m[2]))}">${m[2]}</button>`); rest = rest.slice(m.index + m[0].length); } return [...out, rest]; }
function drawInfo() {
  if (!now) return; const a = F.about(now), kept = S.later.some((x) => x.v === now.v), ch = chapters(words), cur = ch.findLast((c) => c.t <= P.t + 0.5), mine = S.channels.some((c) => c.id === now.c);
  put(info, html`<h1>${a.title}</h1>${a.was ? html`<p class="was">Was called <s>${a.was}</s></p>` : ''}${whole(a)}<p class="facts">${mine ? html`<a href="#channel/${now.c}">${now.by}</a>` : now.by}${now.p ? `, ${ago(now.p)}` : ''}</p>
    <p class="acts">${a.hi ? html`<button class="b pri" data-do="jump" data-t="${a.hi}">Jump to the point, ${clock(a.hi)}</button>` : ''}<button class="b" data-do="keep" aria-pressed="${String(kept)}">${kept ? 'Kept for later' : 'Keep for later'}</button><button class="b" data-do="done">Done with it</button><a class="b" href="https://www.youtube.com/watch?v=${now.v}" target="_blank" rel="noopener">Open in YouTube</a></p>
    ${ch.length ? html`<h2>Chapters</h2><ol class="chaps">${ch.map((c) => html`<li><button data-do="jump" data-t="${c.t}" ${c === cur ? html`aria-current="true"` : ''}><span>${clock(c.t)}</span>${c.name}</button></li>`)}</ol>` : ''}
    ${words ? html`<h2>Description</h2><div class="words ${wide ? 'all' : ''}">${rich(words)}</div>${wide ? '' : html`<button class="lk" data-do="wide">Show all of it</button>`}` : ''}`);
}
/** Shows the player and starts the video. It runs inside the tap on a video, not after it. */
function begin(v) {
  if (now?.v === v) return; leave(); now = item(v) ?? { v, t: 'Video', p: 0, by: '' }; words = ''; told = null; wide = false; app.hidden = true; watch.hidden = false;
  const a = F.about(now); document.title = a.title; play(v, { start: lone[v]?.at ?? (a.pos > 20 && !(a.len - a.pos < 20) ? a.pos : 0), length: a.len, speed: S.set.rate }); cut(S.extra[v], S.set.cut); learn(v);
}
async function learn(v) {
  if (now.c) F.ask(`about=${v}&c=${now.c}`).then((r) => { if (now?.v === v) { words = r.d; drawInfo(); } }, () => {});
  await F.extras(v); if (now?.v === v) { cut(S.extra[v], S.set.cut, F.about(now).len); drawStrip(); drawInfo(); }
}
let kept = 0, drawnAt = -1;
onPlayer((what, c) => {
  if (!now) return; if (what === 'state') watch.dataset.state = P.state;
  if (what === 'skip') { told = { c, at: Date.now() }; F.saved(c.b - c.a); setTimeout(drawStrip, 9100); }
  if (what === 'state' && P.state === 'ended') F.mark(now, { done: true, pos: 0, len: P.len }); else if ((what === 'state' && P.state === 'paused') || (what === 'time' && Date.now() - kept > 5000)) remember();
  drawStrip(); if (what === 'state' || (what === 'time' && words && Math.floor(P.t) !== drawnAt)) { drawnAt = Math.floor(P.t); drawInfo(); }
});
function remember() {
  kept = Date.now(); if (!now || P.v !== now.v || !sure() || P.t < 5 || P.state === 'ended' || S.seen[now.v]?.done) return;
  S.seen[now.v] = { at: Date.now(), pos: Math.round(P.t), len: Math.round(P.len) }; save('seen'); if (!S.len[now.v] && P.t > 60) { S.len[now.v] = Math.round(P.len); save('len'); }
}
addEventListener('pagehide', remember); document.addEventListener('visibilitychange', () => { if (document.hidden) remember(); });
function leave() { if (!now) return; remember(); const i = now, end = sure() && P.len > 60 && P.t > P.len * 0.95; now = null; shut(); if (end) F.mark(i, { done: true, pos: 0 }); document.title = 'Subs'; }
document.addEventListener('click', (e) => { const h = e.target.closest?.('a[href^="#watch/"]')?.getAttribute('href'); if (!h || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); if (at !== null) places.set(at, scrollY); begin(h.slice(7)); go(h.slice(1)); });

// dragging along the timeline
let drag = null; const spot = (e) => { const b = $('.track', strip).getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)) * P.len; };
strip.addEventListener('pointerdown', (e) => { if (!e.target.closest('.track') || !P.len) return; drag = e.pointerId; strip.setPointerCapture(e.pointerId); seek(spot(e), true); e.preventDefault(); });
strip.addEventListener('pointermove', (e) => { if (drag === e.pointerId) seek(spot(e), true); });
for (const t of ['pointerup', 'pointercancel']) strip.addEventListener(t, (e) => { if (drag === e.pointerId) { drag = null; seek(t === 'pointerup' ? spot(e) : P.t); } });
document.addEventListener('keydown', (e) => {
  if (!now || e.metaKey || e.ctrlKey || e.altKey || $('dialog[open]') || /^(INPUT|TEXTAREA)$/.test(e.target.tagName) || (e.target.matches('button, a') && /^( |Enter)$/.test(e.key))) return;
  const f = { ' ': toggle, k: toggle, ArrowLeft: () => seek(P.t - 5), ArrowRight: () => seek(P.t + 5), j: () => seek(P.t - 10), l: () => seek(P.t + 10), Escape: back }[e.key]; if (f) { e.preventDefault(); f(); }
});

// ---------- drawing ----------
let at = null, waiting = false, hops = 0; const places = new Map(); // how far down each page was
/** Goes back to where you came from. If the step back happens inside the player's own page instead, it goes to the list. */
const back = () => { const h = location.hash; if (!hops) { location.replace('#'); return; } history.back(); setTimeout(() => { if (location.hash === h) location.replace('#'); }, 400); };
function draw() { if (waiting) return; waiting = true; requestAnimationFrame(() => { waiting = false; paint(); }); }
function paint() {
  const [p, x] = page(), l = S.later.length;
  if (p === 'watch' && now) { drawStrip(); drawInfo(); put(bar, html`<button class="back" data-do="back">${icon.back}Back to the list</button><span class="left">${F.left().filter((i) => i.v !== now.v).length} left</span>`); return; }
  const mark = scrollY > 80 ? [...app.querySelectorAll('[data-key^=v], [data-key^=c]')].find((r) => r.getBoundingClientRect().top >= 0) : null, was = mark?.getBoundingClientRect().top;
  put(app, p === 'channels' ? channels() : p === 'channel' ? channel(x) : p === 'settings' ? settings() : p === 'later' ? later() : home());
  if (mark?.isConnected) { const d = mark.getBoundingClientRect().top - was; if (Math.abs(d) > 1) scrollBy(0, d); } // new rows above don't push away what you're looking at
  const tab = (h, t, on, c) => html`<a href="#${h}" ${on ? html`aria-current="page"` : ''}><span>${t}${c ? html` <i>${c}</i>` : ''}</span></a>`;
  put(bar, html`${tab('', 'New', !p, F.left().length)}${tab('later', 'Later', p === 'later', l)}${tab('channels', 'Channels', ['channels', 'channel', 'settings'].includes(p))}`);
}
function route() {
  const [p, x] = page(), key = location.hash; if (at !== null && !app.hidden) places.set(at, scrollY); close(); const w = p === 'watch' && /^[\w-]{11}$/.test(x);
  if (!w) leave(); watch.hidden = !w; app.hidden = w; document.body.classList.toggle('watching', w); if (p !== 'channels' && p !== 'watch' && p !== '') found = null;
  if (w) begin(x); paint(); at = key; scrollTo(0, w ? 0 : places.get(key) ?? 0); if (p === 'channel' || (!p && S.channels.length)) F.refresh();
}
addEventListener('hashchange', () => { hops++; route(); }); F.onChange(draw);

// ---------- taps ----------
act('back', back);
act('rest', (el) => { opened.add(el.dataset.k); draw(); }); act('check', () => { F.refresh(true); });
act('more', (el) => {
  const i = item(el.dataset.v); if (!i) return; const a = F.about(i), k = S.later.some((x) => x.v === i.v), b = (what, text) => html`<button data-do="${what}" data-v="${i.v}">${text}</button>`;
  open(html`<div class="menu"><p>${a.title}</p>${b('put', k ? 'Take it out of Later' : 'Keep for later')}${a.done ? b('unsee', 'Put it back in the list') : b('hide', 'Hide it')}${S.channels.some((c) => c.id === i.c) && page()[0] !== 'channel' ? html`<a href="#channel/${i.c}">More from ${i.by}</a>` : ''}<a href="https://www.youtube.com/watch?v=${i.v}" target="_blank" rel="noopener">Open in YouTube</a><button data-do="close">Cancel</button></div>`);
});
act('close', close);
act('put', (el) => { const i = item(el.dataset.v), k = S.later.some((x) => x.v === i.v); close(); F.aside(i, !k); if (k) say('Taken out of Later.'); else say('It’s in Later now.', { label: 'Undo', run: () => F.aside(i, false) }); });
act('hide', (el) => { const i = item(el.dataset.v), was = S.seen[i.v]; close(); F.mark(i, { done: true }); say('Hidden.', { label: 'Undo', run: () => { if (was) S.seen[i.v] = was; else delete S.seen[i.v]; save('seen'); draw(); } }); });
act('unsee', (el) => { const i = item(el.dataset.v); close(); F.mark(i, { done: false, pos: 0 }); say('It’s back in the list, if it’s still new enough.'); });
act('clear', () => { const l = F.left(), was = structuredClone(S.seen); for (const i of l) S.seen[i.v] = { ...S.seen[i.v], at: Date.now(), done: true }; save('seen'); draw(); scrollTo(0, 0); say(`${n(l.length, 'video')} cleared.`, { ms: 8000, label: 'Undo', run: () => { S.seen = was; save('seen'); draw(); } }); });
act('days', (el) => { S.set.days = Number(el.dataset.n); save('set'); draw(); F.refresh(); });
act('drop', (el) => { const c = S.channels.find((x) => x.id === el.dataset.id), f = S.feeds[c.id]; F.drop(c.id); sync(); back(); say(`${c.name || 'The channel'} is removed.`, { label: 'Undo', run: () => { if (f) S.feeds[c.id] = f; F.add([c]); sync(); } }); });
act('add', (el) => { const c = found?.channels.find((x) => x.id === el.dataset.id); if (!c) return; F.add([c]); sync(); say(`${c.name} is added.`); draw(); });
document.addEventListener('change', (e) => { const k = e.target.dataset?.set; if (!k) return; if (k.startsWith('cut.')) S.set.cut[k.slice(4)] = e.target.checked; else S.set[k] = e.target.checked; save('set'); draw(); });
document.addEventListener('submit', async (e) => {
  if (!e.target.matches('.find')) return; e.preventDefault(); const q = $('#q'), text = q.value.trim(); if (!text) return; q.blur();
  // a whole list of links at once
  const many = text.match(/UC[\w-]{22}(?![\w-])/g); if (many?.length > 1) { const k = F.add([...new Set(many)].map((id) => ({ id }))); sync(); q.value = ''; say(`${n(k, 'channel')} added.`); return; }
  found = { busy: true }; draw();
  try { const r = await F.ask(`find=${encodeURIComponent(text)}`); found = { channels: r.channels ?? [], video: r.video }; if (r.video) { const c = found.channels[0]; lone[r.video.v] = { v: r.video.v, t: r.video.t, by: r.video.by ?? '', p: 0, c: c?.id, at: r.video.at }; for (const k of Object.keys(lone).slice(0, -30)) delete lone[k]; keep.set('lone', lone); } q.value = ''; } catch (x) { found = { error: x.message }; }
  draw();
});
act('undo', () => { if (told) { const c = told.c; told = null; F.saved(c.a - c.b); if (S.seen[now.v]?.done) F.mark(now, { done: false }); show(c); drawStrip(); } });
act('again', () => { told = null; const a = F.about(now); if (a.done) F.mark(now, { done: false, pos: 0 }); play(now.v, { length: a.len, speed: S.set.rate }); cut(S.extra[now.v], S.set.cut); });
act('jump', (el) => { seek(Number(el.dataset.t)); if (P.state === 'paused' || P.state === 'ready') toggle(); if (scrollY > 60) scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });
act('speed', () => { S.set.rate = SPEEDS.find((x) => x > P.rate) ?? 1; save('set'); rate(S.set.rate); drawStrip(); });
act('keep', () => { const k = S.later.some((x) => x.v === now.v); F.aside(now, !k); drawInfo(); });
act('done', () => { const i = now; now = null; shut(); F.mark(i, { done: true, pos: 0 }); document.title = 'Subs'; back(); }); // it leaves the list and Later
act('wide', () => { wide = true; drawInfo(); });

// ---------- bringing channels in, and taking them along ----------
act('bring', () => open(html`<div class="see"><h2>Bring over your subscriptions</h2><p>Google can make a file with every channel you follow. It takes about three minutes.</p>
  <ol><li>Open <a href="https://takeout.google.com/" target="_blank" rel="noopener">takeout.google.com</a> and sign in with the account you use for YouTube.</li><li>Tap <b>Deselect all</b>.</li><li>Scroll all the way down and tick <b>YouTube and YouTube Music</b>.</li><li>Tap <b>All YouTube data included</b>, then <b>Deselect all</b>. Tick only <b>subscriptions</b> and tap <b>OK</b>.</li><li>Tap <b>Next step</b>, then <b>Create export</b>.</li><li>Wait for Google’s email, usually a few minutes. Download the file from there.</li>
  <li>Come back here and choose that file. You don’t have to unzip it.<div class="acts"><button class="b pri" data-do="file">Choose the file</button></div></li></ol><input hidden type="file" id="file" accept=".zip,.csv,.opml,.xml,.txt,application/zip,text/csv"><div class="acts"><button class="b" data-do="close">Close</button></div></div>`));
act('file', () => $('#file').click());
document.addEventListener('change', async (e) => {
  if (e.target.id !== 'file' || !e.target.files[0]) return; const f = e.target.files[0]; e.target.value = '';
  try { const l = await readFile(f); if (!l.length) { say('There are no channels in that file. Pick the one from Google, with only subscriptions ticked.', { ms: 7000 }); return; } const k = F.add(l); sync(); close(); go(''); say(k ? `${n(k, 'channel')} added.` : 'You already have all of them.'); } catch { say('That file can’t be read. Pick the zip or csv from Google.', { ms: 7000 }); }
});
const address = () => `${location.origin}/subs/?list=${pack(S.channels)}`;
act('share', async () => { try { if (!navigator.share) throw new Error('no'); await navigator.share({ title: 'Subs', url: address() }); } catch (e) { if (e.name !== 'AbortError') copy(address(), 'Link copied. Open it on the other device.'); } });
act('icon', () => { sync(); open(html`<div class="see"><h2>Put it on your home screen</h2><ol><li>Tap <b>Share</b>.<small>In newer versions of Safari it’s inside the <b>…</b> button next to the address.</small></li><li>Scroll down and tap <b>Add to Home Screen</b>.</li><li>Leave <b>Open as Web App</b> on and tap <b>Add</b>.</li></ol><p>Your channels come along.</p><div class="acts"><button class="b" data-do="close">Got it</button></div></div>`); });
/** An app on the home screen has its own storage, so in Safari the address always carries the list with it. */
function sync() { if (iOS && !installed) history.replaceState(history.state, '', `${S.channels.length ? `/subs/?list=${pack(S.channels)}` : '/subs/'}${location.hash}`); }
function arrive() {
  const q = new URLSearchParams(location.search), l = unpack(q.get('list')), v = /(?:v=|youtu\.be\/|shorts\/|^)([\w-]{11})(?![\w-])/.exec(q.get('v') ?? '')?.[1], had = new Set(S.channels.map((c) => c.id)), fresh = l.filter((c) => !had.has(c.id));
  const cold = installed && performance.getEntriesByType('navigation')[0]?.type === 'navigate'; // the icon always opens the list, wherever it was made
  history.replaceState(null, '', `/subs/${v ? `#watch/${v}` : cold ? '' : location.hash}`);
  const empty = !S.channels.length, brought = keep.get('brought'); if (installed) keep.set('brought', true);
  if (fresh.length && empty && !brought) F.add(fresh);
  else if (fresh.length && !installed) { act('join', () => { close(); F.add(fresh); sync(); }); setTimeout(() => open(html`<div class="see"><h2>Add ${n(fresh.length, 'channel')}?</h2><p>This link carries somebody’s list. ${empty ? '' : 'They’d be added to yours.'}</p><div class="acts"><button class="b pri" data-do="join">Add them</button><button class="b" data-do="close">No</button></div></div>`)); }
  sync();
}

tidy(); arrive(); route(); setTimeout(() => { if (S.channels.length && navigator.onLine !== false) warm(); }, 2500);
document.addEventListener('visibilitychange', () => { if (!document.hidden && !now && S.channels.length) F.refresh(); }); addEventListener('online', () => { if (!now) F.refresh(); });
// iOS 27.0 and 27.1 only show a home-screen icon that is part of the page itself
if (/Version\/27\.[01]/.test(navigator.userAgent)) fetch('/subs/icons/icon-180.png').then((r) => r.blob()).then((b) => { const f = new FileReader(); f.onload = () => { $('link[rel=apple-touch-icon]').href = f.result; }; f.readAsDataURL(b); }).catch(() => {});
if ('serviceWorker' in navigator && !/[?&]nosw/.test(location.search)) {
  navigator.serviceWorker.register('/subs/sw.js', { scope: '/subs/' }).then((r) => document.addEventListener('visibilitychange', () => { if (!document.hidden) r.active?.postMessage('check'); })).catch(() => {});
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data === 'updated' && !now && !$('dialog[open]')) location.reload(); });
}
