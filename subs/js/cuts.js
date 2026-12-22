// Which parts of a video get left out, and what they're called.

/** key: [name in the settings, what it means, "Skipped a 1:12 ..."] */
export const KINDS = {
  sponsor: ['Sponsor ads', 'Paid ads inside the video', 'sponsor ad'],
  selfpromo: ['Their own stuff', 'Plugs for merch, courses and other channels', 'plug for their own stuff'],
  interaction: ['“Like and subscribe”', 'Reminders to like, subscribe or comment', 'reminder to subscribe'],
  intro: ['Intros', 'Logo animations and pauses without content', 'intro'],
  outro: ['Endings', 'Credits and end cards', 'ending'],
  music_offtopic: ['Talking in music videos', 'Parts of a music video without music', 'part without music'],
  preview: ['Previews and recaps', 'Clips of what’s coming or what happened before', 'preview'],
  hook: ['Openings and greetings', 'The teaser before the video really starts', 'opening'],
  filler: ['Side stories and jokes', 'Not needed to follow along, but often the fun part', 'side story'],
};
export const DEFAULTS = { sponsor: true, selfpromo: true, interaction: true, intro: true, outro: true, music_offtopic: true, preview: false, hook: false, filler: false };
export const WHOLE = { sponsor: 'The whole video is an ad', selfpromo: 'The whole video is for their own stuff', exclusive_access: 'They got it free or early' };

/** The parts to leave out, in order, with parts that touch or overlap joined into one. Parts made for an older cut of the video are dropped. */
export function plan(extra, wanted, length = 0) {
  const l = (extra?.s ?? []).filter(([a, b, c, , d]) => wanted[c] && b > a && !(d && length && Math.abs(d - length) > 3) && !(length && a >= length - 0.5)).sort((x, y) => x[0] - y[0]), out = [];
  for (const [a, b, c, mute] of l) {
    const end = length ? Math.min(b, length) : b, last = out.at(-1);
    if (last && !mute && !last.mute && a <= last.b + 0.6) { if (end > last.b) last.b = end; if (!last.kinds.includes(c)) last.kinds.push(c); } else out.push({ a, b: end, kinds: [c], mute: !!mute });
  }
  return out;
}
export const cutTime = (p) => p.reduce((s, c) => s + (c.mute ? 0 : c.b - c.a), 0);
/** What to do at this moment: skip something, or look again in so many seconds. */
export function at(p, t, rate = 1) {
  const now = p.find((c) => !c.off && !c.mute && t >= c.a - 0.03 && t < c.b - 0.35); if (now) return { skip: now };
  const next = p.find((c) => !c.off && !c.mute && c.a > t); return { mute: p.some((c) => c.mute && !c.off && t >= c.a && t < c.b), next: next ? (next.a - t) / rate : Infinity };
}
