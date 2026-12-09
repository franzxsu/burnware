/* The Download menu for one title, used on the manga page and in the library:
   the next chapters after the furthest one you finished, stop, or delete. */
import { menu, toast } from '../lib/dom.js';
import { dl } from '../lib/offline.js';

export async function downloadMenu(m, pre = {}) {
  const left = dl.pending(m.id), saved = (await dl.forManga(m.id)).length;
  let todo = null, why = '';
  try { todo = await dl.plan(m, 0, pre); } catch (e) { why = navigator.onLine ? 'Could not get the chapter list: ' + e.message : 'You are offline. Connect to download more.'; }
  const go = async (n) => {
    const { list } = await dl.plan(m, n, pre);
    const added = dl.add(list, m);
    toast(added ? `Downloading ${added} chapter${added === 1 ? '' : 's'} · see More → Downloads` : 'Nothing left to download');
  };
  const n = todo ? todo.left : 0;
  menu('Download', [
    { icon: 'download', label: 'Next chapter', hidden: !n, run: () => go(1) },
    { icon: 'download', label: 'Next 5 chapters', hidden: n < 2, run: () => go(5) },
    { icon: 'download', label: 'Next 10 chapters', hidden: n < 6, run: () => go(10) },
    { icon: 'download', label: `All remaining (${n})`, hint: 'Every chapter after the last one you finished', hidden: !n, run: () => go(0) },
    { icon: todo ? 'check' : 'offline', label: todo ? 'Nothing left to download' : why, hint: todo ? 'Everything after your last read chapter is saved or on its way' : '', hidden: !!n || (!todo && !why), run: () => {} },
    { icon: 'x', label: `Stop downloading (${left} left)`, hint: 'Chapters already saved stay saved', hidden: !left, run: () => { dl.stop(m.id); toast('Stopped downloading'); } },
    { icon: 'trash', label: 'Delete all downloads', hint: `${saved} saved` + (left ? ` · also stops the ${left} still downloading` : ''), danger: true, hidden: !saved && !left,
      run: async () => { dl.stop(m.id); for (const d of await dl.forManga(m.id)) await dl.remove(d.id); toast('Deleted all downloads for this title'); } },
  ]);
}
