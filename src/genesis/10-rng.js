/* ============================================================
   Genesis, part 1: seeded chance, and a made-up language.
   The same seed always rolls the same dice, so a seed IS a world:
   type it on any computer and you get the same one. Every seed
   also gets its own language (its own sounds and syllables), which
   names the world and the worlds that follow it.
   ============================================================ */
const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const q4 = (x) => Math.round(x * 1e4) / 1e4;   // numbers are rounded the same way for both programs

function xmur3(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^= h >>> 16) >>> 0; };
}
function Rng(seed) {
  seed = String(seed);
  const s = xmur3(seed); let a = s(), b = s(), c = s(), d = s();
  const next = () => {   // sfc32
    a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
    let t = (a + b) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); d = (d + 1) | 0; t = (t + d) | 0; c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
  for (let i = 0; i < 12; i++) next();
  const r = next;
  r.seed = seed;
  r.range = (lo, hi) => lo + (hi - lo) * next();
  r.int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  r.pick = (arr) => arr[Math.floor(next() * arr.length)];
  r.chance = (p) => next() < p;
  r.sign = () => (next() < 0.5 ? -1 : 1);
  r.weighted = (obj) => {
    let tot = 0; for (const k in obj) tot += Math.max(0, obj[k]);
    let x = next() * tot; for (const k in obj) { x -= Math.max(0, obj[k]); if (x <= 0 && obj[k] > 0) return k; }
    for (const k in obj) if (obj[k] > 0) return k;
    return Object.keys(obj)[0];
  };
  r.unit = () => { const z = r.range(-1, 1), t = r.range(0, TAU), k = Math.sqrt(1 - z * z); return [k * Math.cos(t), k * Math.sin(t), z]; };
  r.shuffle = (arr) => { const o = arr.slice(); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };
  r.fork = (tag) => Rng(seed + '\u0001' + tag);   // an independent stream: changing the shapes never changes the colours
  return r;
}

/* ---- every seed speaks its own language ---- */
const PHON = {
  C: ['b', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'm', 'n', 'p', 'r', 's', 't', 'v', 'w', 'z', 'th', 'sh', 'kh', 'ch', 'zh', 'gh', 'q', 'x', 'ng', 'tl', 'mb', 'nd', 'rr', 'll', 'dr', 'tr', 'sk', 'st', 'y'],
  V: ['a', 'e', 'i', 'o', 'u', 'y', 'aa', 'ae', 'ai', 'au', 'ei', 'ia', 'io', 'oa', 'ou', 'uu', 'ii', 'eo', 'ue', 'ö', 'å'],
};
function Language(r) {
  const C = r.shuffle(PHON.C).slice(0, r.int(5, 12)), V = r.shuffle(PHON.V.filter(v => r.chance(0.8) || v.length === 1)).slice(0, r.int(3, 6));
  if (!V.length) V.push('a');
  const shapes = r.shuffle(['CV', 'CVC', 'V', 'VC', 'CVV', 'CV', 'CVC', 'CV']).slice(0, r.int(2, 4));
  const finals = r.chance(0.55) ? r.shuffle(C).slice(0, r.int(1, 3)) : null;
  const apos = r.chance(0.14), dash = !apos && r.chance(0.08), longW = r.chance(0.3);
  /* words can be rolled from another stream (rr): same sounds, different words */
  const zipf = (arr, rr) => arr[Math.min(arr.length - 1, Math.floor(arr.length * Math.pow(rr(), 1.7)))];   // a few sounds are common, most are rare, like real languages
  const syl = (rr) => zipf(shapes, rr).split('').map(ch => (ch === 'C' ? zipf(C, rr) : zipf(V, rr))).join('');
  const word = (min = 1, max = 3, rr = r) => {
    const n = rr.int(min, max + (longW ? 1 : 0)); let w = '';
    for (let i = 0; i < n; i++) { w += syl(rr); if (i < n - 1 && apos && rr.chance(0.35)) w += "'"; if (i < n - 1 && dash && rr.chance(0.4)) w += '-'; }
    if (finals && rr.chance(0.6)) w += zipf(finals, rr);
    /* keep it sayable: no pile-ups of three consonants or three vowels */
    w = w.replace(/(.)\1\1+/g, '$1$1').replace(/([^aeiouyöå'-]{2})[^aeiouyöå'-]+/g, '$1').replace(/([aeiouyöå]{2})[aeiouyöå]+/g, '$1').replace(/^['-]+|['-]+$/g, '');
    if (w.length > 11) w = w.slice(0, 11).replace(/['-]+$/, '');
    if (w.length < 3) w += zipf(V, rr) + zipf(C, rr);
    return w[0].toUpperCase() + w.slice(1);
  };
  return { word, sounds: C.length + V.length, C, V };
}
/* a seed nobody typed: a word from a random language, for the Random button */
function randomSeed() {
  const r = Rng(String(Math.random()) + Date.now());
  const L = Language(r), w = L.word(2, 3).toLowerCase();
  return r.chance(0.3) ? w + ' ' + L.word(1, 2).toLowerCase() : r.chance(0.25) ? w + r.int(2, 99) : w;
}
