/* Shiori: start-up, the tab bar, themes, routing, offline support. */
import { h, icon, $, toast, closeTopSheet } from './lib/dom.js';
import { nav, parse } from './lib/nav.js';
import { settings, bus } from './lib/store.js';
import { updates, badge } from './lib/update.js';
import { maybeNudge } from './install.js';
import { dl } from './lib/offline.js';
import * as home from './ui/home.js';
import * as search from './ui/search.js';
import * as libraryV from './ui/library.js';
import * as updatesV from './ui/updates.js';
import * as historyV from './ui/history.js';
import * as downloads from './ui/downloads.js';
import * as more from './ui/more.js';
import * as list from './ui/list.js';
import * as settingsV from './ui/settings.js';
import * as statsV from './ui/stats.js';
import * as manga from './ui/manga.js';
import * as reader from './reader/reader.js';
import * as wrapped from './ui/wrapped.js';
import * as saved from './ui/saved.js';
import * as tiers from './ui/tier.js';
import * as achievements from './ui/achieve.js';
import { watchAchievements } from './lib/achieve.js';
import { installQuick } from './ui/quick.js';
import { installGestures } from './lib/gestures.js';
import { forgetCache } from './lib/md.js';

const ROUTES = { '': home, search, library: libraryV, updates: updatesV, history: historyV, downloads, more, list, settings: settingsV, stats: statsV, manga, read: reader, wrapped, saved, tiers, achievements };
const TABS = [['/', 'home', 'Home', ''], ['/search', 'search', 'Search', 'search'], ['/library', 'library', 'Library', 'library'], ['/updates', 'bell', 'Updates', 'updates'], ['/more', 'dots', 'More', 'more']];
const TAB_OF = { history: 'more', downloads: 'more', settings: 'more', stats: 'more', wrapped: 'more', saved: 'more', tiers: 'more', achievements: 'more', list: '', manga: null, read: null };

/* ---- looks ---- */
const THEMES = { dark: ['#0e0f13', 'dark'], black: ['#000000', 'dark'], light: ['#f6f6f8', 'light'], sepia: ['#f3ead7', 'light'] };
function applyTheme() {
  const t = settings.get('theme'), [bg, scheme] = THEMES[t] || THEMES.dark, root = document.documentElement;
  root.dataset.theme = t; root.style.colorScheme = scheme; root.style.setProperty('--acc', settings.get('accent')); root.style.setProperty('--cols', settings.get('cols'));
  root.style.setProperty('--acc-fg', ['#f5b544', '#7bc47f', '#25c2c2'].includes(settings.get('accent')) ? '#111' : '#fff');
  const meta = $('meta[name="theme-color"]'); if (meta && !document.body.classList.contains('reading')) meta.content = bg;
}
/* ---- the tab bar ---- */
const tabs = h('nav.tabs', { 'aria-label': 'Main' }, TABS.map(([href, ic, label, key]) => h('a.tab', { href: '#' + href, dataset: { key }, html: `${icon(ic, 23)}<span>${label}</span><i class="dot"></i>` })));
async function paintBadge() { const n = await updates.unseen(); const d = tabs.querySelector('[data-key="updates"] .dot'); d.textContent = n > 99 ? '99+' : n || ''; d.classList.toggle('on', n > 0); }

/* ---- routing ---- */
let cleanup = null, seq = 0, refresher = null;
async function route(info = {}) {
  const r = parse(), name = r.parts[0] || '', view = ROUTES[name] || home, my = ++seq;
  while (closeTopSheet()) { /* close any open sheet */ }
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  const main = $('#view'), fresh = h('main.view#view', { dataset: { route: name || 'home' } });
  main.replaceWith(fresh);
  document.body.classList.toggle('reading', name === 'read');
  const tabKey = name in TAB_OF ? TAB_OF[name] : name;
  tabs.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.key === tabKey));
  scrollTo(0, 0); refresher = null;
  const ctx = { root: fresh, params: r.parts.slice(1), query: r.query, pop: !!info.pop, onRefresh: (fn) => { if (my === seq) refresher = fn; }, restore: () => { if (info.pop && my === seq) requestAnimationFrame(() => scrollTo(0, nav.savedScroll())); } };
  try { const c = await view.render(ctx); if (my === seq) cleanup = typeof c === 'function' ? c : null; else if (typeof c === 'function') c(); }
  catch (e) { console.error(e); if (my === seq) fresh.append(h('div.empty.err', h('h3', 'Something broke'), h('p', e.message))); }
  if (name !== 'read') applyTheme();
}

/* ---- start ---- */
applyTheme();
document.body.append(tabs);
bus.on('settings', (k) => { if (k === 'theme' || k === 'accent' || k === 'cols' || k === '*') applyTheme(); if (k === 'incognito' || k === '*') paintIncognito(); });
function paintIncognito() { document.body.classList.toggle('incog', !!settings.get('incognito')); }
paintIncognito();
bus.on('updates', paintBadge); paintBadge(); badge();
nav.init(route);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !closeTopSheet() && document.body.classList.contains('reading')) nav.back('/'); });

/* check the library for new chapters now and then, while the app is open */
const due = () => settings.get('autoUpdate') && navigator.onLine && Date.now() - settings.get('lastUpdate') > settings.get('updateHours') * 3.6e6;
const autoCheck = () => { if (due()) updates.check().then(n => { if (n) toast(`${n} new chapter${n === 1 ? '' : 's'} in your library`, { label: 'See', run: () => nav.go('/updates') }); }).catch(() => {}); };
setTimeout(autoCheck, 4000); setInterval(autoCheck, 15 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(autoCheck, 1500); });
addEventListener('offline', () => toast('You are offline. Downloads still work.'));

installQuick();   // long-press any cover for quick actions
watchAchievements();   // a toast when you earn a badge
/* swipe in from the left edge to go back, pull down to refresh */
const ROOTS = ['', 'search', 'library', 'updates', 'more'];
installGestures({
  canBack: () => !ROOTS.includes(parse().parts[0] || ''),
  back: () => { const n = parse().parts[0] || ''; nav.back('/' + (TAB_OF[n] || '')); },
  refresh: async () => { forgetCache(); if (refresher) await refresher(); else await route({ refresh: true }); },
});
/* keep the app working offline, and tell you when a new version is ready */
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').then(reg => {
    reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) toast('A new version of Shiori is ready', { label: 'Reload', run: () => location.reload() }); }); });
    setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
  }).catch(() => {});
}
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { /* fine */ }
setTimeout(() => dl.sweep().catch(() => {}), 8000);   // tidy pages from downloads cut off last time
maybeNudge();
