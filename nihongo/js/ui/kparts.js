/* Pieces shared by the vocabulary and kanji screens: stroke-order animation (KanjiVG), and the
   back of a word card or a kanji card. */
import { h, icon, btn, sheet, frag } from '../lib/dom.js';
import { rubyHTML, plain } from '../lib/ruby.js';
import { kanji } from '../lib/vocab.js';
import { playBtn, badges } from './parts.js';

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

/* KanjiVG strokes on a 109×109 grid: a faint copy of the kanji, then each stroke drawn in order */
export function strokeView(data, { size = 150, numbers = true } = {}) {
  const svg = svgEl('svg', { viewBox: '0 0 109 109', width: size, height: size, class: 'kstroke', role: 'img', 'aria-label': 'Stroke order' });
  svg.append(svgEl('line', { x1: 54.5, y1: 2, x2: 54.5, y2: 107, class: 'kguide' }), svgEl('line', { x1: 2, y1: 54.5, x2: 107, y2: 54.5, class: 'kguide' }));
  const ghost = data.d.map(d => svgEl('path', { d, class: 'kghost' }));
  const ink = data.d.map(d => svgEl('path', { d, class: 'kink' }));
  const nums = numbers ? data.t.map(([x, y], i) => { const t = svgEl('text', { x, y, class: 'knum' }); t.textContent = String(i + 1); return t; }) : [];
  svg.append(...ghost, ...ink, ...nums);
  let run = 0;
  const hide = () => ink.forEach((p, i) => { const L = p.getTotalLength ? p.getTotalLength() : 100; p.style.transition = 'none'; p.style.strokeDasharray = L; p.style.strokeDashoffset = L; if (nums[i]) nums[i].classList.add('off'); });
  const show = () => ink.forEach((p, i) => { p.style.transition = 'none'; p.style.strokeDasharray = 'none'; p.style.strokeDashoffset = 0; if (nums[i]) nums[i].classList.remove('off'); });
  async function play() {
    const me = ++run;
    hide();
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    for (let i = 0; i < ink.length; i++) {
      if (me !== run) return;
      const p = ink[i], L = p.getTotalLength ? p.getTotalLength() : 100, ms = Math.round(260 + L * 6);
      if (nums[i]) nums[i].classList.remove('off');
      p.style.transition = `stroke-dashoffset ${ms}ms linear`;
      p.style.strokeDashoffset = 0;
      await new Promise(r => setTimeout(r, ms + 90));
    }
  }
  show();
  const wrap = h('div.kstroke-wrap', svg, h('div.row-btns', btn('btn ghost sm', icon('play', 16) + 'Stroke order', () => play())));
  return { el: wrap, play, stop: () => { run++; show(); } };
}

/* open a kanji in a sheet (from a word card, or anywhere) */
export async function kanjiSheet(c) {
  const k = await kanji.get(c);
  if (!k) return;
  const st = await kanji.strokes(c);
  sheet({ title: c, body: frag(...kanjiBack(k, st)), tall: true, cls: 'ksheet' });
}

export function wordFront(w) {
  return [h('div.vfront.jp', { lang: 'ja' }, plain(w.w)), w.pos && w.pos.length ? h('div.vpos', w.pos.slice(0, 2).join(' · ')) : null].filter(Boolean);
}
export function wordBack(w, exs = []) {
  const hasKanji = /\{/.test(w.w);
  return [
    h('div.vback',
      h('div.vword.jp.peek', { lang: 'ja', html: rubyHTML(w.w) }),
      hasKanji ? h('div.vkana.jp', { lang: 'ja' }, w.k) : null,
      h('div.vmean', w.e),
      h('div.row-btns', playBtn({ j: w.w }, { sm: true }), ...(w.kj || []).map(c => btn('kchip', c, () => kanjiSheet(c), { lang: 'ja', 'aria-label': 'Kanji ' + c })))),
    exs.length ? h('div.vexs', exs.map(x => h('div.vex', h('div', h('div.jp', { lang: 'ja', html: rubyHTML(x.j) }), h('div.ro', x.r || ''), h('div.en', x.e, badges(x.tags))), playBtn(x, { sm: true })))) : null,
  ].filter(Boolean);
}
export function kanjiFront(k) { return [h('div.kfront.jp', { lang: 'ja' }, k.c), h('div.vpos', `${k.lv} kanji · ${k.n} strokes`)]; }
export function kanjiBack(k, strokes) {
  const sv = strokes ? strokeView(strokes) : null;
  return [
    h('div.kback',
      sv ? sv.el : null,
      h('div.kinfo',
        h('div.kmean', k.m.join(', ')),
        k.on.length ? h('div.kread', h('small', 'On'), h('span.jp', { lang: 'ja' }, k.on.join('・'))) : null,
        k.kun.length ? h('div.kread', h('small', 'Kun'), h('span.jp', { lang: 'ja' }, k.kun.join('・'))) : null,
        h('div.kread', h('small', 'Strokes'), h('span', String(k.n || '')), h('small', k.lv)))),
    k.w.length ? h('div.kwords', k.w.map(w => h('div.kword', h('span.jp', { lang: 'ja', html: rubyHTML(w.w) }), h('small', w.e), playBtn({ j: w.w }, { sm: true })))) : null,
  ].filter(Boolean);
}
