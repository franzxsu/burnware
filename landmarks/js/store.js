// Small things kept on this phone. If the phone won't keep them, the app still works.
const PRE = 'landmarks.';
export function kept(k, other = null) { try { const v = localStorage.getItem(PRE + k); return v == null ? other : JSON.parse(v); } catch { return other; } }
export function keep(k, v) { try { localStorage.setItem(PRE + k, JSON.stringify(v)); } catch { /* full or turned off */ } }

const feet = /-(US|LR|MM)$/.test(globalThis.navigator?.language ?? '');
export const set = { feet, camera: true, hills: true, houses: true, towns: true, hidden: 'auto', fov: 69, wide: false, lag: 60, trimUp: 0, ...kept('settings', {}) };
export const change = (o) => { Object.assign(set, o); keep('settings', set); };

const nf = new Intl.NumberFormat('en'), n = (v) => nf.format(Math.round(v)), FT = 0.3048, MILE = 1609.344;
/** A height or length: "541 m" or "1,775 ft". */
export const tall = (m) => (set.feet ? `${n(m / FT)} ft` : `${n(m)} m`);
/** A distance, rounded to what makes sense: "350 m", "2.4 km", "98 km". */
export function far(m) {
  if (set.feet) { const ft = m / FT, mi = m / MILE; return ft < 1000 ? `${n(Math.round(ft / 50) * 50 || 50)} ft` : mi < 9.95 ? `${mi.toFixed(1)} mi` : `${n(mi)} mi`; }
  return m < 95 ? `${n(Math.round(m / 5) * 5 || 5)} m` : m < 995 ? `${n(Math.round(m / 10) * 10)} m` : m < 9950 ? `${(m / 1000).toFixed(1)} km` : `${n(m / 1000)} km`;
}
