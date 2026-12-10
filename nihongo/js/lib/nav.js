/* Navigation with real history entries (so the phone's back gesture works), (copied from Shiori)
   and scroll positions remembered for each step back. */
let idx = (history.state && history.state.i) || 0;
const scrolls = {};
let onRoute = () => {};
export function parse(hash = location.hash) {
  const raw = (hash || '').replace(/^#/, '') || '/';
  const [path, qs] = raw.split('?');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  return { path, parts, query: Object.fromEntries(new URLSearchParams(qs || '')), raw };
}
export const nav = {
  init(fn) {
    onRoute = fn;
    if (!history.state || history.state.i == null) history.replaceState({ i: 0 }, '', location.hash || '#/');
    addEventListener('popstate', (e) => { scrolls[idx] = scrollY; idx = (e.state && e.state.i) || 0; onRoute({ pop: true }); });
    addEventListener('hashchange', () => { if (!history.state || history.state.i == null) { history.replaceState({ i: ++idx }, '', location.hash); onRoute({}); } });
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="#/"]'); if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
      e.preventDefault(); nav.go(a.getAttribute('href').slice(1));
    });
    onRoute({ first: true });
  },
  go(path, { replace = false } = {}) {
    scrolls[idx] = scrollY;
    if (replace) history.replaceState({ i: idx }, '', '#' + path);
    else history.pushState({ i: ++idx }, '', '#' + path);
    delete scrolls[idx];
    onRoute({ replace });
  },
  back(fallback = '/') { if (idx > 0) history.back(); else nav.go(fallback, { replace: true }); },
  canBack: () => idx > 0,
  savedScroll: () => scrolls[idx] || 0,
};
