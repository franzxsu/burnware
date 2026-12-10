/* Saved pages: the pages you kept from the reader, newest first. Tap one to see it whole,
   share it, open its chapter at that page, or delete it. */
import { h, icon, btn, sheet, toast, ask, fmtBytes } from '../lib/dom.js';
import { saved } from '../lib/saved.js';
import { bus } from '../lib/store.js';
import { nav } from '../lib/nav.js';
import { topbar, empty, when } from './parts.js';

export async function render(ctx) {
  const { root } = ctx;
  const body = h('div.savedbody');
  root.append(topbar({ title: 'Saved pages', back: '/more' }), body);
  let urls = [];
  /* pictures load as they scroll into view */
  const io = new IntersectionObserver((es) => es.forEach(async (x) => {
    if (!x.isIntersecting) return; io.unobserve(x.target);
    const img = x.target.querySelector('img'), b = await saved.blob(x.target.dataset.id);
    if (!b) { x.target.classList.add('gone'); return; }
    const u = URL.createObjectURL(b); urls.push(u); img.src = u;
  }), { rootMargin: '400px' });

  async function paint() {
    const list = await saved.list();
    io.disconnect(); urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
    if (!list.length) { body.replaceChildren(empty('heart', 'No saved pages yet', 'While reading, hold your finger on a page, or tap the heart at the bottom of the reader. The page lands here: good for favourite panels and memes.')); return; }
    const size = list.reduce((a, e) => a + (e.size || 0), 0);
    const tiles = list.map(e => h('button.savedit', { type: 'button', dataset: { id: e.id }, 'aria-label': `${e.title}, ${e.label}, page ${e.page + 1}`, on: { click: () => view(e) } },
      h('img', { alt: '', decoding: 'async' }), h('span', h('b', e.title), h('small', `${e.label} · p${e.page + 1}`))));
    body.replaceChildren(h('p.savedsum', `${list.length} page${list.length === 1 ? '' : 's'} · ${fmtBytes(size)} on this phone`), h('div.savedgrid', tiles));
    tiles.forEach(t => io.observe(t));
  }

  async function view(e) {
    const b = await saved.blob(e.id), u = b ? URL.createObjectURL(b) : null;
    const s = sheet({ title: e.title, tall: true, cls: 'savedview', onClose: () => { if (u) URL.revokeObjectURL(u); }, body: h('div',
      h('p.savedmeta', `${e.label} · page ${e.page + 1}${e.pages ? ' of ' + e.pages : ''} · saved ${when(e.at)}`),
      h('div.row-btns.wrap',
        btn('btn primary', icon('book', 18) + 'Open chapter', () => { s.close(); nav.go(`/read/${e.chId}?p=${e.page}`); }),
        b ? btn('btn ghost', icon('share', 18) + 'Share', () => saved.share(e, b).catch(err => toast(err.message))) : null,
        btn('btn ghost', icon('trash', 18) + 'Delete', async () => {
          if (!(await ask('Delete this saved page?', 'Only the saved copy goes. The chapter stays where it is.', 'Delete', true))) return;
          await saved.remove(e.id); s.close(); toast('Deleted');
        })),
      u ? h('img.savedfull', { src: u, alt: `${e.title}, ${e.label}, page ${e.page + 1}` })
        : h('p.savedmeta', 'The picture is not on this phone (this entry came from a backup). You can still open the chapter.')) });
  }

  const off = bus.on('saved', paint);
  await paint(); ctx.restore();
  return () => { off(); io.disconnect(); urls.forEach(u => URL.revokeObjectURL(u)); };
}
