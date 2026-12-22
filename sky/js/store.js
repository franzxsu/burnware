// Small things kept on this phone. If the phone won't keep them, the app still works.
const PRE = 'sky.';
export function kept(k, other = null) { try { const v = localStorage.getItem(PRE + k); return v == null ? other : JSON.parse(v); } catch { return other; } }
export function keep(k, v) { try { localStorage.setItem(PRE + k, JSON.stringify(v)); } catch { /* full or turned off */ } }

export const set = { feet: true, camera: true, stars: true, lines: true, fov: 69, trimUp: 0, ...kept('settings', {}) };
export const change = (o) => { Object.assign(set, o); keep('settings', set); };
