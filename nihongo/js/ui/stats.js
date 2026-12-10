/* Stats: your streak, minutes, what you've practiced, how accurate you are in each area,
   and your weak spots (lines you miss more than you get), with a button to drill them.
   #/stats */
import { h, icon, btn, esc } from '../lib/dom.js';
import { nav } from '../lib/nav.js';
import { activity } from '../lib/activity.js';
import { marks, log } from '../lib/store.js';
import { trip, allTrip, load } from '../lib/data.js';
import { topbar, section, jtext, playBtn } from './parts.js';
import { grammar } from '../lib/grammar.js';
import { rubyHTML } from '../lib/ruby.js';

const AREAS = { rp: 'Role-play answers', hear: 'Understanding staff', say: 'Say it in Japanese', quick: 'Quick response', qa: 'Answering questions', sign: 'Signs', num: 'Numbers', grammar: 'Grammar', vocab: 'Vocabulary', kanji: 'Kanji', reading: 'Reading', listening: 'Listening', mock: 'Mock test' };

export async function render(ctx) {
  const { root } = ctx;
  const bar = topbar({ title: 'Stats', back: '/more' });
  root.append(bar);
  const s = await activity.summary();
  root.append(h('div.tiles', h('div.tile', h('b', String(s.streak)), h('span', 'day streak')), h('div.tile', h('b', String(s.best)), h('span', 'best streak')), h('div.tile', h('b', String(Math.round(s.tot.ms / 60000))), h('span', 'minutes in all'))),
    h('div.tiles', h('div.tile', h('b', String(s.tot.speak)), h('span', 'lines said out loud')), h('div.tile', h('b', String(s.tot.items)), h('span', 'answers given')), h('div.tile', h('b', s.tot.ok + s.tot.bad ? Math.round(s.tot.ok / (s.tot.ok + s.tot.bad) * 100) + '%' : '–'), h('span', 'right overall'))));
  /* minutes per day, last 30 days */
  const max = Math.max(5, ...s.last30.map(d => d.ms / 60000));
  const W = 300, H = 90, bw = W / 30;
  const bars = s.last30.map((d, k) => { const v = d.ms / 60000, hh = Math.max(v ? 2 : 0, v / max * (H - 16)); return `<rect x="${k * bw + 1}" y="${H - 12 - hh}" width="${bw - 2}" height="${hh}" rx="1.5"></rect>`; }).join('');
  const labels = [0, 10, 20, 29].map(k => `<text x="${k * bw + bw / 2}" y="${H - 2}" text-anchor="middle">${s.last30[k].d.slice(5).replace('-', '/')}</text>`).join('');
  root.append(section('Minutes a day (last 30 days)', null, h('div.chart', { html: `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Minutes studied each day">${bars}${labels}</svg>` }), 'chart'));
  /* accuracy by area */
  const all = await log.all(), by = {};
  for (const e of all) { const k = e.kind || 'other'; (by[k] = by[k] || { ok: 0, n: 0 }); by[k].n++; if (e.ok) by[k].ok++; }
  const rows = Object.entries(by).filter(([k]) => AREAS[k]).sort((a, b) => a[1].ok / a[1].n - b[1].ok / b[1].n);
  root.append(section('How you’re doing, by area', null, rows.length ? h('div.hbars', rows.map(([k, v]) => { const p = Math.round(v.ok / v.n * 100); return h('div.hbar', h('span', AREAS[k]), h('i', { style: { width: p + '%', background: p < 60 ? '#e5484d' : p < 80 ? '#f5b544' : 'var(--acc)' } }), h('b', p + '%')); })) : h('p.hint', 'Answer some drills and your accuracy shows up here. The weakest area is listed first.'), 'target'));
  /* trip progress: role-plays finished per situation */
  const idx = await trip.index(), mk = await marks.all();
  const doneRp = new Set(mk.filter(m => m.kind === 'rp' && m.ok).map(m => m.id));
  /* grammar points you keep missing */
  const gweak = mk.filter(m => m.kind === 'grammar' && m.bad > m.ok).sort((a, b) => (b.bad - b.ok) - (a.bad - a.ok)).slice(0, 10);
  if (gweak.length) {
    const gp = new Map((await grammar.all()).map(p => [p.id, p]));
    root.append(section('Grammar to look at again', null, h('div.glist', gweak.map(w => gp.get(w.id)).filter(Boolean).map(p => h('a.grow', { href: '#/gp/' + p.id }, h('div', h('div.jp', { lang: 'ja', html: rubyHTML(p.p) }), h('small', p.m)), h('span', { html: icon('chevR', 16) })))), 'book'));
  }
  root.append(section('Role-plays finished (Out and about)', null, h('div.hbars', idx.map(sit => { const n = sit.n.rp, d = [...Array(n).keys()].filter(k => doneRp.has(`${sit.id}.rp${k}`)).length; return h('a.hbar', { href: `#/sit/${sit.id}?t=rp` }, h('span', sit.title), h('i', { style: { width: Math.max(2, d / n * 100) + '%', opacity: d ? 1 : .25 } }), h('b', `${d}/${n}`)); })), 'plane'));
  /* weak spots */
  const weak = mk.filter(m => m.bad > m.ok && ['trip', 'quick', 'sign'].includes(m.kind)).sort((a, b) => (b.bad - b.ok) - (a.bad - a.ok)).slice(0, 12);
  if (weak.length) {
    const lines = new Map([...(await allTrip()), ...(await load('speak/quick.json').catch(() => []))].map(x => [x.id, x]));
    const signs = await load('signs.json').catch(() => []); signs.forEach(c => c.items.forEach(x => lines.set(x.id, x)));
    const found = weak.map(w => lines.get(w.id)).filter(Boolean);
    root.append(section('Your weak spots', null, h('div', h('p.hint', 'Lines you’ve missed more often than you got right.'), h('div.wlist2', found.map(x => h('div.wrow', h('div', jtext(x.j), h('div.en', x.e)), playBtn(x, { sm: true })))),
      h('div.cta-row', btn('btn primary', icon('mic', 18) + 'Practice: say them', () => nav.go('/sayit')), btn('btn ghost', icon('bolt', 18) + 'Quick response', () => nav.go('/quick')))), 'alert'));
  }
  root.append(h('p.foot', esc('Everything here is counted on this phone only.')));
  ctx.restore();
}
