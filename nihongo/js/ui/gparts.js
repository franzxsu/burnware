/* Pieces the grammar screens share: an example sentence with the grammar part marked,
   and the body of a grammar point (how to make it, what it means, how it differs, examples). */
import { h, esc } from '../lib/dom.js';
import { rubyHTML, plain } from '../lib/ruby.js';
import { topbar, section, mixed, playBtn, badges } from './parts.js';

export const USE = { everyday: ['Everyday', 'everyday'], written: ['Mostly written', 'written'], polite: ['Polite / work', 'polite'], both: ['Spoken and written', 'both'] };
export const useBadge = (u) => { const x = USE[u] || USE.everyday; return h('span.gtag.' + x[1], x[0]); };
export const levelDot = (key) => h('i.gdot.' + key);

/* the sentence with the grammar part marked */
export const markedHTML = (x) => rubyHTML(x.pre) + '<mark class="g">' + rubyHTML(x.ans) + '</mark>' + rubyHTML(x.post);
export function exampleRow(x) {
  const el = h('div.gex', { dataset: { id: x.id } },
    h('div.gex-main', { on: { click: () => el.classList.toggle('peek') } },
      h('div.jp', { lang: 'ja', html: markedHTML(x) }), h('div.ro', x.r || ''), h('div.en', x.e, badges(x.tags))),
    h('div.gex-side', playBtn(x, { sm: true }), playBtn(x, { sm: true, slow: true, label: 'Play slowly' })));
  return el;
}
export function pointBody(p) {
  return [
    h('div.ghero', h('div.jp.gpat', { lang: 'ja', html: rubyHTML(p.p) }), h('div.gmean', p.m), h('div.gtags', useBadge(p.use), p.level && p.level !== 'N3' ? h('span.gtag', p.level) : null)),
    section('How to make it', null, h('div.gforms', p.form.map(f => mixed(f, 'gform'))), 'pen'),
    section('What it means', null, h('div.gexplain', p.explain.map(t => mixed(t, 'gpara'))), 'bulb'),
    p.compare.length ? section('Don’t mix it up', null, h('div.gcompare', p.compare.map(c => h('div.gcmp', h('div.jp', { lang: 'ja', html: rubyHTML(c.p) }), mixed(c.t, 'gpara')))), 'swap') : null,
    section('Examples', null, h('div.gexs', p.ex.map(exampleRow)), 'chat'),
  ].filter(Boolean);
}
export const patternText = (p) => plain(p.p);
export { esc, topbar };
