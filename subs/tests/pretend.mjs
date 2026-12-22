// A made-up YouTube and SponsorBlock, with made-up channels, for trying the app without internet. POST-free, like the real ones.
const HOUR = 36e5, start = Date.now(), id = (n) => `UC${String(n).padStart(2, '0')}${'abcdefghijklmnopqrst'}`, vid = (c, k) => `v${String(c).padStart(2, '0')}${String(k).padStart(3, '0')}xYz_-`;
// name, handle, [hours ago, title, seconds, cuts, honest title, thumbnail second, whole-video label, highlight, kind]
const CHANNELS = [
  ['Bench Notes', 'benchnotes', [[2, 'I CAN’T BELIEVE THEY DID THIS…', 662, [[96, 168, 'sponsor'], [420, 452, 'selfpromo'], [648, 662, 'outro']], 'RTX 5070 Ti tested in 12 games', 201.5, null, 214], [30, 'THIS $40 KEYBOARD IS BETTER!!', 815, [[0, 9, 'intro'], [300, 361, 'sponsor']], null, null], [75, 'We need to talk about power supplies', 1240, [], null, null]]],
  ['Pan & Flame', 'panandflame', [[5, 'Fried rice, three ways', 684, [[30, 90, 'sponsor'], [88, 141, 'interaction'], [600, 604, 'interaction']], null, 60], [54, 'You’ve been cooking onions WRONG your whole life 🧅😱', 545, [], 'How to brown onions evenly', 122]]],
  ['Line Nine', 'linenine', [[7, 'Why this train line loops back on itself', 1080, [], null, null], [101, 'The station nobody uses', 1512, [[700, 760, 'sponsor']], null, null]]],
  ['Night Compiler', 'nightcompiler', [[9, 'CSS you can delete in 2026', 561, [[40, 85, 'sponsor']], null, null], [33, 'I rewrote the same app four times', 2210, [[100, 190, 'sponsor'], [1500, 1530, 'selfpromo'], [2000, 2060, 'filler']], null, null, null, 890]]],
  ['Small Repairs', 'smallrepairs', [[26, 'A lamp from 1962', 930, [], null, null], [28, 'This company sent me a drill', 640, [], null, null, 'sponsor']]],
  ['Daily Brief', 'dailybrief', Array.from({ length: 9 }, (_, k) => [3 + k * 2.4, ['Morning news in four minutes', 'Typhoon signal lowered in the north', 'Peso closes stronger', 'New bridge opens to traffic', 'Exam results are out', 'What the budget means for rice', 'Airport adds night trains', 'Evening news in four minutes', 'Weather for the weekend'][k], 240 + k * 7, [], null, null])],
  ['フィルムと路地', 'filmtoroji', [[31, '雨の商店街を35mmで撮る', 1330, [[0, 12, 'intro']], null, null]]],
];
const all = CHANNELS.flatMap(([, , l], c) => l.map((v, k) => ({ v: vid(c, k), c, h: v[0], t: v[1], len: v[2], cuts: v[3], honest: v[4], th: v[5], full: v[6], hi: v[7] }))), by = new Map(all.map((v) => [v.v, v]));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'), clock = (s) => `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${String(Math.floor(s / 60) % 60).padStart(s >= 3600 ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`;
const about = (v) => `${v.t}\n\nNotes and parts: https://example.com/notes/${v.v}\n\n0:00 Start\n${clock(Math.round(v.len * 0.2))} The first test\n${clock(Math.round(v.len * 0.55))} What went wrong\n${clock(Math.round(v.len * 0.85))} Would I buy it?\n\nMusic is my own. Filmed in one afternoon, see 1:30 for the spill.`;
const entry = (v, short) => `<entry><yt:videoId>${v.v}</yt:videoId><title>${esc(v.t)}</title><link rel="alternate" href="https://www.youtube.com/${short ? 'shorts/' : 'watch?v='}${v.v}"/><published>${new Date(start - v.h * HOUR).toISOString()}</published><media:group><media:description>${esc(about(v))}</media:description></media:group></entry>`;
export const world = { down: false, slow: 0, asked: [] }; // switches for the tests
const res = (status, text) => ({ status, ok: status === 200, text: async () => text, json: async () => JSON.parse(text) });

export async function pretend(url) {
  const u = new URL(url), q = u.searchParams; world.asked.push(url); if (world.slow) await new Promise((ok) => setTimeout(ok, world.slow)); if (world.down) throw new TypeError('no answer');
  if (u.pathname === '/feeds/videos.xml') {
    const key = q.get('channel_id')?.slice(2) ?? q.get('playlist_id')?.slice(4), c = CHANNELS.findIndex((_, k) => id(k).slice(2) === key); if (c < 0) return res(404, 'Error 404');
    return res(200, `<?xml version="1.0"?><feed><title>Videos</title><author><name>${esc(CHANNELS[c][0])}</name></author>${all.filter((v) => v.c === c).map((v) => entry(v)).join('')}</feed>`);
  }
  if (u.pathname === '/oembed') { const v = by.get(new URL(q.get('url')).searchParams.get('v')); return v ? res(200, JSON.stringify({ title: v.t, author_name: CHANNELS[v.c][0], author_url: `https://www.youtube.com/@${CHANNELS[v.c][1]}` })) : res(404, 'Not Found'); }
  if (u.pathname.endsWith('/skipSegments')) { const v = by.get(q.get('videoID')); if (!v || !(v.cuts.length || v.full || v.hi)) return res(404, 'Not Found'); const s = (segment, category, actionType) => ({ segment, category, actionType, videoDuration: v.len, UUID: 'x', votes: 1, locked: 0 }); return res(200, JSON.stringify([...v.cuts.map(([a, b, c]) => s([a, b], c, 'skip')), ...(v.full ? [s([0, 0], v.full, 'full')] : []), ...(v.hi ? [s([v.hi, v.hi], 'poi_highlight', 'poi')] : [])])); }
  if (u.pathname.endsWith('/branding')) { const v = by.get(q.get('videoID')); return v ? res(v.honest || v.th ? 200 : 404, JSON.stringify({ titles: v.honest ? [{ title: v.honest, original: false, votes: 1, locked: false }] : [], thumbnails: v.th ? [{ timestamp: v.th, original: false, votes: 1, locked: false }] : [], randomTime: 0.4, videoDuration: v.len })) : res(404, '{}'); }
  const m = /^\/(?:@|c\/|user\/|channel\/)([^/]+)(\/videos)?$/.exec(decodeURIComponent(u.pathname)), c = m ? CHANNELS.findIndex(([, h], k) => h === m[1].toLowerCase() || id(k) === m[1]) : -1; if (c < 0) return res(404, '<html>404</html>');
  const list = all.filter((v) => v.c === c).map((v) => ({ lockupViewModel: { contentImage: { badge: { text: clock(v.len) } }, metadata: { lockupMetadataViewModel: { title: { content: v.t } } }, contentId: v.v } }));
  return res(200, `<html><head><meta property="og:title" content="${esc(CHANNELS[c][0])}"></head><script>var ytInitialData = ${JSON.stringify({ contents: m[2] ? list : [], metadata: { channelMetadataRenderer: { title: CHANNELS[c][0], externalId: id(c) } }, header: { pageHeaderViewModel: { a: { content: `@${CHANNELS[c][1]}` }, b: { content: `${(c + 1) * 37}K subscribers` } } } })};</script></html>`);
}
export const channels = CHANNELS.map(([name, handle], k) => ({ id: id(k), name, handle }));
