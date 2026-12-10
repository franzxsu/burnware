/* The reader's own menus: how to read this title, and the chapter list. */
import { h, sheet, segmented, toggle, slider, icon, esc } from '../lib/dom.js';
import { settings } from '../lib/store.js';
import { chLabel } from '../lib/md.js';
import { ascending } from '../lib/order.js';

export const titleMode = (mangaId) => (settings.get('titleModes') || {})[mangaId] || null;
export const setTitleMode = (mangaId, mode) => { const all = { ...(settings.get('titleModes') || {}) }; if (mode) all[mangaId] = mode; else delete all[mangaId]; settings.set('titleModes', all); };
export function autoMode(m) {
  const tags = (m.tags || []).map(t => (t.name || t).toLowerCase());
  if (tags.includes('long strip') || tags.includes('web comic') && m.lang !== 'ja') return 'vertical';
  if (m.lang === 'ja') return 'rtl';
  return 'ltr';
}
export function readerSettings(R) {
  const S = (k) => settings.get(k), set = (k, then) => (v) => { settings.set(k, v); then && then(v); };
  /* the rows depend on the mode, so redraw them when the mode changes */
  const body = h('div.rsettings'), paint = () => body.replaceChildren(...rows().filter(Boolean));
  const rows = () => [
    h('div.row.col', h('span.row-text', h('span', 'Reading mode'), h('small', 'Remembered for this title')), segmented([{ value: 'rtl', label: 'Manga', icon: 'arrowL' }, { value: 'ltr', label: 'Comic', icon: 'arrowR' }, { value: 'vertical', label: 'Webtoon', icon: 'strip' }], R.mode, (v) => { setTitleMode(R.m.id, v); R.rebuild(); paint(); })),
    h('div.row.col', h('span.row-text', h('span', 'Fit')), segmented([{ value: 'screen', label: 'Screen' }, { value: 'width', label: 'Width' }], S('fit') === 'width' ? 'width' : 'screen', set('fit', () => R.rebuild()))),
    h('div.row.col', h('span.row-text', h('span', 'Background')), segmented([{ value: 'black', label: 'Black' }, { value: 'gray', label: 'Grey' }, { value: 'white', label: 'White' }], S('bg'), set('bg', (v) => { R.el.dataset.bg = v; }))),
    h('div.row.col', h('span.row-text', h('span', 'Page filter'), h('small', 'For night reading. Dark turns white pages black')), segmented([{ value: 'none', label: 'Off' }, { value: 'warm', label: 'Warm' }, { value: 'sepia', label: 'Sepia' }, { value: 'dark', label: 'Dark' }, { value: 'gray', label: 'Gray' }], S('pageFilter') || 'none', set('pageFilter', (v) => R.filter(v)))),
    slider('Brightness', 30, 100, 5, S('brightness'), set('brightness', (v) => R.bright(v)), (v) => v + '%'),
    R.mode === 'vertical' ? slider('Auto-scroll speed', 10, 300, 10, S('autoScroll'), set('autoScroll', () => R.autoRestart()), (v) => v + ' px/s') : null,
    R.mode === 'vertical' ? toggle('Non-stop: next chapter keeps going below', S('continuous') !== false, set('continuous', () => R.rebuild())) : null,
    R.mode === 'vertical' ? toggle('Gap between pages', S('gap'), set('gap', () => R.rebuild())) : toggle('Two pages side by side in landscape', S('dbl') !== 'never', (v) => { settings.set('dbl', v ? 'auto' : 'never'); R.rebuild(); }),
    R.mode !== 'vertical' ? toggle('Trim white borders', S('crop'), set('crop', () => R.rebuild())) : null,
    R.mode !== 'vertical' ? toggle('Swap tap sides', S('tapInvert'), set('tapInvert', () => R.rebuild())) : null,
    toggle('Data saver (smaller pages)', S('dataSaver'), set('dataSaver', () => R.reload())),
    toggle('Keep the screen on', S('keepAwake'), set('keepAwake', (v) => R.wake(v))),
    toggle('Show page number', S('showPage'), set('showPage', (v) => R.el.classList.toggle('nopage', !v))),
    toggle('Incognito', S('incognito'), set('incognito'), 'Not saved to History, Stats or AniList. Your place in the chapter is still kept.')];
  paint();
  return sheet({ title: 'Reader', body, cls: 'dark' });
}
export function chapterSheet(R) {
  const asc = ascending(R.chs), list = settings.get('chapterSort') === 'asc' ? asc : asc.slice().reverse();
  const body = h('div.chsheet', list.map(c => {
    const p = R.prog.get(c.id) || {};
    return h('button.ch' + (c.id === R.c.id ? '.cur' : '') + (p.read ? '.read' : ''), { type: 'button', on: { click: () => { s.close(); R.open(c); } } }, h('div.ch-text', h('b', chLabel(c, true) + (c.title ? ' · ' + c.title : '')), h('small', (c.groups[0] || {}).name || '')), c.ext ? h('span.dlstate', { html: icon('external', 16) }) : null);
  }));
  const s = sheet({ title: R.m.title, body, tall: true, cls: 'dark' });
  setTimeout(() => { const cur = body.querySelector('.cur'); if (cur) cur.scrollIntoView({ block: 'center' }); }, 60);
  return s;
}
