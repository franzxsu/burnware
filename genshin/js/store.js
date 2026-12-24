// What stays on this device. If the browser won't keep things, the app still works, it only forgets.
const PRE = 'genshin.';
export function kept(k, other = null) { try { const v = localStorage.getItem(PRE + k); return v == null ? other : JSON.parse(v); } catch { return other; } }
export function keep(k, v) { try { if (v == null) localStorage.removeItem(PRE + k); else localStorage.setItem(PRE + k, JSON.stringify(v)); return true; } catch { return false; } }

/** Settings with their first values. */
export const set = { sound: true, auto: true, floatOpen: false, zoom: 1.35, server: 'asia', ...kept('settings', {}) };
export const change = (o) => { Object.assign(set, o); keep('settings', set); };
