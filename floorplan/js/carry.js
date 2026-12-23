// Carries a plan from one device to another with five letters. The letters are also the key: the plan is scrambled with them before it
// leaves, so the server in between (api/plan.mjs) can't read it, and it forgets it after a quarter of an hour.
import { E } from './plan.js';
import { squeeze, unsqueeze } from './share.js';
import { S, clean, savePlans } from './store.js';
import { $, act, close, html, icon, open, say } from './ui.js';

const LETTERS = 'BCDFGHJKMNPQRSTVWXZ', LONG = 5, WHERE = '/api/plan'; // no vowels, so never a word, and nothing that looks like something else
const enc = new TextEncoder(), dec = new TextDecoder();
export const tidyCode = (s) => String(s).toUpperCase().replace(/[^A-Z]/g, '');
const invent = () => Array.from(crypto.getRandomValues(new Uint32Array(LONG)), (v) => LETTERS[v % LETTERS.length]).join('');
/** Two things come out of the letters: the name under which the server keeps the plan, and the key it never gets. Slow on purpose. */
async function keys(code) {
  const k = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']), b = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('floor plan, carried 1'), iterations: 250000 }, k, 384));
  return { id: Array.from(b.slice(0, 16), (v) => v.toString(16).padStart(2, '0')).join(''), key: await crypto.subtle.importKey('raw', b.slice(16), 'AES-GCM', false, ['encrypt', 'decrypt']) };
}
/** Leaves a plan with the server and returns the letters to type, once it is sure that the plan can be picked up again. */
export async function leave(plan) {
  for (let i = 0; i < 3; i++) {
    const code = invent(), { id, key } = await keys(code), iv = crypto.getRandomValues(new Uint8Array(12)), body = enc.encode(JSON.stringify([plan.id, plan.at, await squeeze(plan)])), locked = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, body)), all = new Uint8Array(12 + locked.length); all.set(iv); all.set(locked, 12);
    const r = await fetch(`${WHERE}?id=${id}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: all }); if (r.status === 409) continue; if (!r.ok) throw new Error(`it said ${r.status}`);
    const back = await fetch(`${WHERE}?id=${id}&look=1`, { cache: 'no-store' }); if (!back.ok || !(await back.json()).there) throw new Error('it didn’t arrive'); return { code, id };
  }
  throw new Error('no free letters');
}
/** Picks a plan up. Returns { plan }, or { why }. */
export async function fetchPlan(code) {
  const { id, key } = await keys(code); let r; try { r = await fetch(`${WHERE}?id=${id}`, { cache: 'no-store' }); } catch { return { why: 'offline' }; }
  if (r.status === 404 && /json/.test(r.headers.get('content-type') ?? '')) return { why: 'none' }; if (!r.ok) return { why: 'server' }; // a host for plain files answers 404 as well, but with a page
  try { const u = new Uint8Array(await r.arrayBuffer()), [from, at, data] = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, key, u.slice(12)))), p = clean(await unsqueeze(data)); return p ? { plan: p, from: `code ${from}`, at } : { why: 'broken' }; } catch { return { why: 'broken' }; }
}

// ---------- giving ----------
let waiting = 0;
const letters = (code) => html`<p class="code" aria-label="${code.split('').join(' ')}">${code.split('').map((c) => html`<span>${c}</span>`)}</p>`;
/** `first` is right after a scan, when the plan still has to get to the phone. */
export async function giveCode(first = false) {
  const plan = E.plan, me = ++waiting, stop = () => { if (waiting === me) waiting++; }, page = `${location.host}${location.pathname.replace(/\/$/, '')}`, there = first === true ? 'phone' : 'other device';
  const sheet = (inner) => open(html`<div class="sh"><div class="sheethead"><h2>${first === true ? 'Now get it on your phone' : 'Send it to another device'}</h2><button data-do="shut" class="ib" aria-label="Close">${icon.close}</button></div>${inner}</div>`, stop);
  sheet(html`<p class="hint">Getting a code…</p>`); let got; try { got = await leave(plan); } catch { if (waiting !== me) return; sheet(html`<p>The code didn’t work just now. The plan is safe here. You can also copy it as a link and send that to yourself.</p><button data-do="copylink" class="go wide">Copy the link</button><button data-do="givecode" class="alt wide gap">Try the code again</button>`); return; }
  if (waiting !== me) return; sheet(html`<ol><li><span>Open Floor Plan on your ${there}. It’s at <b>${page}</b>.</span></li><li><span>Tap <b>Type a code</b>.</span></li><li><span>Type these letters:</span></li></ol>${letters(got.code)}<p class="hint" role="status" data-state>Works for 15 minutes. Waiting for your ${there}…</p>`);
  // says so when it has arrived
  const until = Date.now() + 14 * 6e4; while (waiting === me && Date.now() < until) { await new Promise((r) => setTimeout(r, 2500)); if (waiting !== me) return; try { const s = await (await fetch(`${WHERE}?id=${got.id}&look=1`, { cache: 'no-store' })).json(); if (waiting === me && s.taken) { const el = $('[data-state]'); if (el) { el.textContent = `It’s on your ${there}.`; el.classList.add('done'); } return; } } catch { /* the next time */ } }
}
act('givecode', () => giveCode());

// ---------- taking ----------
act('typecode', () => { open(html`<div class="sh"><div class="sheethead"><h2>Type the code</h2><button data-do="shut" class="ib" aria-label="Close">${icon.close}</button></div><p>Type the five letters your headset shows after a scan. On another phone or a PC, tap Share and then Code.</p><form class="coded"><label class="num"><span>Code</span><span class="in"><input name="c" type="text" maxlength="9" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go" aria-label="Code, five letters"></span></label><p class="hint bad" role="alert"></p><button class="go wide">Get the plan</button></form></div>`).querySelector('input').focus(); });
const WHY = { none: 'No plan under this code. Check the letters. A code works for 15 minutes.', offline: 'No internet right now.', server: 'That didn’t work just now. Try again in a moment.', broken: 'The plan arrived damaged. Ask for a new code.' };
document.addEventListener('input', (e) => { const i = e.target; if (!i.closest('.coded')) return; const v = tidyCode(i.value).slice(0, LONG); if (i.value !== v) i.value = v; const f = i.closest('form'); $('[role=alert]', f).textContent = ''; if (v.length === LONG && !f.dataset.busy) f.requestSubmit(); });
document.addEventListener('submit', async (e) => {
  const f = e.target.closest('.coded'); if (!f) return; e.preventDefault(); const code = tidyCode(f.elements.c.value), bad = $('[role=alert]', f), b = $('.go', f); if (f.dataset.busy) return;
  if (code.length !== LONG) { bad.textContent = 'The code has five letters.'; return; } f.dataset.busy = '1'; b.disabled = true; b.textContent = 'Getting it…'; const got = await fetchPlan(code); delete f.dataset.busy; if (!f.isConnected) return; b.disabled = false; b.textContent = 'Get the plan'; if (!got.plan) { bad.textContent = WHY[got.why]; f.elements.c.select(); return; }
  // the same plan again, and untouched since: then the newer one takes its place
  const p = got.plan, old = S.plans.find((o) => o.from === got.from && o.at === o.came), name = p.name || 'Plan'; if (old) { Object.assign(old, { name: p.name, rooms: p.rooms, things: p.things, at: Date.now() }); old.came = old.at; } else { p.from = got.from; p.came = p.at; S.plans.push(p); } savePlans(); close(); location.hash = `#plan/${(old ?? p).id}`; say(`“${name}” is here.`);
});
