/* Hanasou 話そう: start-up, the tab bar, themes, routing, offline support. (Shaped like Shiori's app.js.) */
import { h, icon, $, toast, closeTopSheet } from './lib/dom.js';
import { nav, parse } from './lib/nav.js';
import { settings, bus } from './lib/store.js';
import { applyFuri } from './lib/ruby.js';
import { tts } from './lib/speech.js';
import { maybeNudge } from './install.js';
import { installGestures } from './lib/gestures.js';
import * as home from './ui/home.js';
import * as trip from './ui/trip.js';
import * as sit from './ui/sit.js';
import * as rp from './ui/rp.js';
import * as shadow from './ui/shadow.js';
import * as signs from './ui/signs.js';
import * as numbers from './ui/nums.js';
import * as saved from './ui/saved.js';
import * as emergency from './ui/emergency.js';
import * as speak from './ui/speak.js';
import * as quick from './ui/quick.js';
import * as qa from './ui/qa.js';
import * as sayit from './ui/sayit.js';
import * as stats from './ui/stats.js';
import * as n3 from './ui/n3.js';
import * as grammarV from './ui/grammar.js';
import * as gpoint from './ui/gpoint.js';
import * as gquiz from './ui/gquiz.js';
import * as review from './ui/review.js';
import * as words from './ui/words.js';
import * as kanjiV from './ui/kanji.js';
import * as cards from './ui/cards.js';
import * as readingV from './ui/reading.js';
import * as more from './ui/more.js';
import * as settingsV from './ui/settings.js';

const ROUTES = { '': home, trip, sit, rp, shadow, signs, numbers, saved, emergency, speak, quick, qa, sayit, stats, n3, g: grammarV, gp: gpoint, gq: gquiz, review, v: words, k: kanjiV, cards, r: readingV, more, settings: settingsV };
const TABS = [['/', 'home', 'Today', ''], ['/n3', 'book', 'N3', 'n3'], ['/review', 'cards', 'Review', 'review'], ['/speak', 'mic', 'Speak', 'speak'], ['/more', 'dots', 'More', 'more']];
const TAB_OF = { trip: 'speak', sit: 'speak', rp: 'speak', signs: 'speak', numbers: 'speak', saved: 'speak', emergency: 'more', shadow: 'speak', quick: 'speak', qa: 'speak', sayit: 'speak', settings: 'more', stats: 'more', g: 'n3', gp: 'n3', gq: 'n3', v: 'n3', k: 'n3', r: 'n3', cards: 'review' };

/* ---- looks ---- */
const THEMES = { dark: ['#0e0f13', 'dark'], black: ['#000000', 'dark'], light: ['#f6f6f8', 'light'] };
function applyTheme() {
  const t = settings.get('theme'), [bg, scheme] = THEMES[t] || THEMES.dark, root = document.documentElement;
  root.dataset.theme = t; root.style.colorScheme = scheme; root.style.setProperty('--acc', settings.get('accent'));
  root.style.setProperty('--acc-fg', ['#f5b544', '#7bc47f', '#25c2c2'].includes(settings.get('accent')) ? '#111' : '#fff');
  const meta = $('meta[name="theme-color"]'); if (meta) meta.content = bg;
  applyFuri();
}
/* ---- the tab bar ---- */
const tabs = h('nav.tabs', { 'aria-label': 'Main' }, TABS.map(([href, ic, label, key]) => h('a.tab', { href: '#' + href, dataset: { key }, html: `${icon(ic, 23)}<span>${label}</span><i class="dot"></i>` })));

/* ---- routing ---- */
let cleanup = null, seq = 0;
async function route(info = {}) {
  const r = parse(), name = r.parts[0] || '', view = ROUTES[name] || home, my = ++seq;
  while (closeTopSheet()) { /* close any open sheet */ }
  document.querySelectorAll('.bigcard').forEach(x => x.remove());
  tts.stop();
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  const main = $('#view'), fresh = h('main.view#view', { dataset: { route: name || 'home' } });
  main.replaceWith(fresh);
  const tabKey = name in TAB_OF ? TAB_OF[name] : name;
  tabs.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.key === tabKey));
  scrollTo(0, 0);
  const ctx = { root: fresh, params: r.parts.slice(1), query: r.query, pop: !!info.pop, restore: () => { if (info.pop && my === seq) requestAnimationFrame(() => scrollTo(0, nav.savedScroll())); } };
  try { const c = await view.render(ctx); if (my === seq) cleanup = typeof c === 'function' ? c : null; else if (typeof c === 'function') c(); }
  catch (e) { console.error(e); if (my === seq) fresh.append(h('div.empty.err', h('h3', 'Something broke'), h('p', e.message))); }
}

/* ---- start ---- */
applyTheme();
document.body.append(tabs);
bus.on('settings', (k) => { if (['theme', 'accent', 'furi', 'romaji', 'showEn', '*'].includes(k)) applyTheme(); });
nav.init(route);
const ROOTS = ['', 'n3', 'review', 'speak', 'more'];
installGestures({ canBack: () => !ROOTS.includes(parse().parts[0] || ''), back: () => history.back(), refresh: () => route({}) });
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeTopSheet(); });
addEventListener('offline', () => toast('You are offline. Everything in Hanasou still works.'));

/* keep the app working offline, and tell you when a new version is ready */
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').then(reg => {
    reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) toast('A new version of Hanasou is ready', { label: 'Reload', run: () => location.reload() }); }); });
    setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
  }).catch(() => {});
}
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { /* fine */ }
maybeNudge();
