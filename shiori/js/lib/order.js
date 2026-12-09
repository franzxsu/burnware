/* Reading order: chapters sorted from first to last, with several groups'
   versions of the same chapter kept together, and "what comes next". */
import { chNum } from './md.js';

const volNum = (c) => { const v = parseFloat(c.vol); return isNaN(v) ? 1e9 : v; };
export function ascending(chs) {
  return chs.slice().sort((a, b) => {
    const na = chNum(a), nb = chNum(b);
    if (na !== nb) return (na < 0 ? -0.5 : na) - (nb < 0 ? -0.5 : nb) || volNum(a) - volNum(b);
    return volNum(a) - volNum(b) || Date.parse(a.at) - Date.parse(b.at);
  });
}
/* the same chapter number (and volume, for series that restart numbering) */
const same = (a, b) => { const na = chNum(a), nb = chNum(b); if (na < 0 || nb < 0) return a.id === b.id; return na === nb && (!a.vol || !b.vol || a.vol === b.vol); };
export function neighbors(chs, cur) {
  const asc = ascending(chs.filter(c => !c.ext || c.id === cur.id));
  const groupOf = (c) => (c.groups[0] || {}).id;
  const pickNear = (cands) => cands.find(c => groupOf(c) === groupOf(cur)) || cands[0] || null;
  let i = asc.findIndex(c => c.id === cur.id);
  if (i < 0) return { prev: null, next: null };
  let j = i + 1; while (j < asc.length && same(asc[j], cur)) j++;
  const nextNum = asc[j]; const next = nextNum ? pickNear(asc.filter(c => same(c, nextNum))) : null;
  let k = i - 1; while (k >= 0 && same(asc[k], cur)) k--;
  const prevNum = asc[k]; const prev = prevNum ? pickNear(asc.filter(c => same(c, prevNum))) : null;
  return { prev, next };
}
/* how many distinct chapters you have not read */
export function unreadCount(chs, prog) {
  const seen = new Map();
  for (const c of chs) { const k = chNum(c) >= 0 ? (c.vol || '') + ':' + chNum(c) : c.id; const r = prog.get(c.id); seen.set(k, (seen.get(k) || false) || !!(r && r.read)); }
  let n = 0; for (const v of seen.values()) if (!v) n++; return n;
}
/* where to start: the chapter in your history, else the first one you have not read */
export function resumePoint(chs, prog, hist) {
  const asc = ascending(chs.filter(c => !c.ext));
  if (hist) { const c = asc.find(x => x.id === hist.chapterId); if (c) { const r = prog.get(c.id); if (!(r && r.read)) return { c, label: 'Continue', page: hist.page }; const n = neighbors(chs, c).next; if (n) return { c: n, label: 'Continue', page: 0 }; return { c, label: 'Read again', page: 0 }; } }
  const first = asc.find(c => { const r = prog.get(c.id); return !(r && r.read); });
  if (first) return { c: first, label: asc.indexOf(first) === 0 ? 'Start reading' : 'Continue', page: 0 };
  return asc[0] ? { c: asc[0], label: 'Read again', page: 0 } : null;
}
/* several groups' versions of one chapter as one entry: { key, rep, alts, all, read }.
   rep is the version to show: the one you opened last, else one from the group you read
   last, else from the group that has done the most chapters here, else the newest upload. */
export function byNumber(chs, prog) {
  const asc = ascending(chs), out = [], gid = (c) => (c.groups[0] || {}).id;
  for (const c of asc) { const g = out[out.length - 1]; if (g && same(g.all[0], c)) g.all.push(c); else out.push({ all: [c] }); }
  let last = null; for (const c of chs) { const r = prog.get(c.id); if (r && (!last || (r.at || 0) > (last.at || 0))) last = { at: r.at, c }; }
  const fav = last ? gid(last.c) : null, count = new Map();
  for (const c of chs) { const g = gid(c); if (g) count.set(g, (count.get(g) || 0) + 1); }
  for (const g of out) {
    const opened = g.all.filter(c => prog.get(c.id)).sort((a, b) => (prog.get(b.id).at || 0) - (prog.get(a.id).at || 0));
    g.rep = opened[0] || (fav && g.all.find(c => gid(c) === fav)) || g.all.slice().sort((a, b) => (count.get(gid(b)) || 0) - (count.get(gid(a)) || 0) || Date.parse(b.at) - Date.parse(a.at))[0];
    g.alts = g.all.filter(c => c !== g.rep); g.read = g.all.some(c => (prog.get(c.id) || {}).read); g.key = g.rep.id;
  }
  return out;
}
