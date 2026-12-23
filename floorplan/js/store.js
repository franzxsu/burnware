// What is kept, all of it on this device. A plan only ever leaves it when you share it.
import { newId } from './shape.js';
const mem = {};
const keep = {
  get(k, other) { try { const v = localStorage.getItem(`floorplan.${k}`); return v == null ? mem[k] ?? other : JSON.parse(v); } catch { return mem[k] ?? other; } },
  set(k, v) { mem[k] = v; try { localStorage.setItem(`floorplan.${k}`, JSON.stringify(v)); return true; } catch { return false; } },
};
export const S = { plans: keep.get('plans', []), set: { feet: false, height: null, heightEl: null, heightAt: 0, fov: 69, late: 0.06, seen: false, ...keep.get('set', {}) } };
export const saveSet = (more = {}) => { Object.assign(S.set, more); keep.set('set', S.set); };
export const savePlans = () => keep.set('plans', S.plans);
export const blank = (name = '') => ({ id: newId(), name, made: Date.now(), at: Date.now(), rooms: [], things: [] });
export const planOf = (id) => S.plans.find((p) => p.id === id);
/** Checks something that came from a link or a file, so a broken one can't break the app. */
export function clean(p) {
  const n = (v, a, b, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d), t = (v, l = 60) => (typeof v === 'string' ? v.slice(0, l) : '');
  if (!p || !Array.isArray(p.rooms)) return null;
  const rooms = p.rooms.slice(0, 40).map((r) => { const pts = Array.isArray(r?.pts) ? r.pts.slice(0, 60).map((q) => [n(q?.[0], -500, 500, 0), n(q?.[1], -500, 500, 0)]) : []; return pts.length < 3 ? null : { id: newId(), name: t(r.name) || 'Room', pts, x: n(r.x, -500, 500, 0), y: n(r.y, -500, 500, 0), turn: n(r.turn, -100, 100, 0), roof: r.roof == null ? null : n(r.roof, 1, 20, null), holes: (Array.isArray(r.holes) ? r.holes : []).slice(0, 40).map((h) => ({ id: newId(), kind: ['door', 'window', 'gap'].includes(h?.kind) ? h.kind : 'door', wall: n(h?.wall, 0, pts.length - 1, 0) | 0, at: n(h?.at, 0, 500, 0), w: n(h?.w, 0.2, 20, 0.8), h: n(h?.h, 0.1, 10, 2), sill: n(h?.sill, 0, 10, 0), flip: !!h?.flip, away: !!h?.away, style: h?.style === 'slide' ? 'slide' : undefined })) }; }).filter(Boolean);
  const things = (Array.isArray(p.things) ? p.things : []).slice(0, 300).map((o) => ({ id: newId(), kind: t(o?.kind, 20) || 'box', name: t(o?.name) || undefined, x: n(o?.x, -500, 500, 0), y: n(o?.y, -500, 500, 0), turn: n(o?.turn, -100, 100, 0), w: n(o?.w, 0.05, 20, 1), d: n(o?.d, 0.05, 20, 1), h: n(o?.h, 0.01, 10, 0.5), flip: !!o?.flip, ...(o?.real === true && { real: true }) }));
  return { ...blank(t(p.name)), rooms, things };
}
