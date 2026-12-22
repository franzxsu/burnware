import test from 'node:test';
import assert from 'node:assert/strict';
import { GET, plain, readChannel, readExtra, readFeed, readInput, readPage } from '../../api/subs.mjs';

const ID = 'UCaaaaaaaaaaaaaaaaaaaaaa', entry = (v, t, p, kind = 'watch?v=') => `<entry><id>yt:video:${v}</id><yt:videoId>${v}</yt:videoId><yt:channelId>${ID}</yt:channelId><title>${t}</title><link rel="alternate" href="https://www.youtube.com/${kind}${v}"/><author><name>Test &amp; Co</name></author><published>${p}</published><media:group><media:title>${t}</media:title><media:description>About ${v}\n0:00 Start</media:description></media:group></entry>`;
const xml = (...e) => `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Videos</title><author><name>Test &amp; Co</name></author><published>2013-07-09T20:17:20+00:00</published>${e.join('')}</feed>`;
const lockup = (v, t, len, ago) => ({ lockupViewModel: { contentImage: { thumbnailViewModel: { overlays: [{ thumbnailBottomOverlayViewModel: { badges: [{ thumbnailBadgeViewModel: { text: len } }] } }] } }, metadata: { lockupMetadataViewModel: { title: { content: t }, metadata: { contentMetadataViewModel: { metadataRows: [{ metadataParts: [{ text: { content: '350 views' } }, { text: { content: ago } }] }] } } } }, contentId: v } });
const page = (o, head = '') => `<html><head>${head}</head><script nonce="a">var ytInitialData = ${JSON.stringify(o)};</script><script>var x = {};</script></html>`;

test('a feed is read, newest first, and Shorts stay out', () => {
  const f = readFeed(xml(entry('aaaaaaaaaaa', 'Old', '2026-12-01T10:00:00+00:00'), entry('bbbbbbbbbbb', 'Short', '2026-12-03T10:00:00+00:00', 'shorts/'), entry('ccccccccccc', 'Q&amp;A &#39;26 &#x1F600;', '2026-12-02T10:00:00+00:00')));
  assert.equal(f.name, 'Test & Co'); assert.deepEqual(f.videos.map((v) => [v.v, v.t, new Date(v.p).toISOString()]), [['ccccccccccc', "Q&A '26 😀", '2026-12-02T10:00:00.000Z'], ['aaaaaaaaaaa', 'Old', '2026-12-01T10:00:00.000Z']]); assert.match(f.about.get('ccccccccccc'), /0:00 Start/);
  assert.equal(readFeed('<!DOCTYPE html><title>Error 404</title>'), null); assert.equal(readFeed(''), null); assert.equal(plain('&nope; &#0; &amp;lt;'), '&nope; &#0; &lt;');
});
test('lengths are read from a channel’s page, in the new shape and the old one', () => {
  const now = Date.UTC(2026, 11, 22), p = readPage(page({ contents: [{ a: lockup('aaaaaaaaaaa', 'One', '1:22:28', '3 days ago') }, { videoRenderer: { videoId: 'bbbbbbbbbbb', title: { runs: [{ text: 'Two' }] }, lengthText: { simpleText: '9:05' }, publishedTimeText: { simpleText: '1 hour ago' } } }, { a: lockup('ccccccccccc', 'Live now', 'LIVE', '') }] }), now);
  assert.deepEqual(p.videos, [{ v: 'aaaaaaaaaaa', t: 'One', len: 4948, p: now - 3 * 864e5 }, { v: 'bbbbbbbbbbb', t: 'Two', len: 545, p: now - 36e5 }]); assert.equal(readPage('<html>no data</html>'), null);
});
test('a channel’s name, picture and handle', () => {
  const c = readChannel(page({ metadata: { channelMetadataRenderer: { title: 'He said "hi"', externalId: ID } }, header: { pageHeaderRenderer: { content: { pageHeaderViewModel: { metadata: { rows: [{ text: { content: '@hi.there' } }, { text: { content: '1.09m subscribers' } }] } } } } } }, '<meta property="og:title" content="He said &quot;hi&quot;"><meta property="og:image" content="https://yt3.googleusercontent.com/abc=s900-c-k">'));
  assert.deepEqual(c, { id: ID, name: 'He said "hi"', pic: 'https://yt3.googleusercontent.com/abc=s176-c-k', handle: '@hi.there', subs: '1.09M' }); assert.equal(readChannel('<html></html>'), null); assert.equal(readChannel(page({ externalId: ID }, '<meta property="og:image" content="https://evil.example/x.png">')).pic, undefined);
});
test('what the crowd knows', () => {
  const seg = (a, b, category, actionType = 'skip', videoDuration = 600.4) => ({ segment: [a, b], category, actionType, videoDuration, UUID: 'x', votes: 1, locked: 0 });
  const x = readExtra([seg(100, 160.123, 'sponsor'), seg(0, 8, 'intro'), seg(90, 90, 'poi_highlight', 'poi'), seg(0, 0, 'exclusive_access', 'full'), seg(5, 5.2, 'interaction'), seg(1, 2, 'chapter', 'chapter'), seg(300, 303, 'sponsor', 'mute')], { titles: [{ title: '>iPhone review by >NASA', original: false, votes: 0, locked: false }], thumbnails: [{ timestamp: 12.34567, original: false, votes: 2 }], videoDuration: 600 });
  assert.deepEqual(x, { len: 600, hi: 90, full: 'exclusive_access', s: [[0, 8, 'intro', 0, 600], [100, 160.12, 'sponsor', 0, 600], [300, 303, 'sponsor', 1, 600]], t: 'iPhone review by NASA', th: 12.346 });
  assert.deepEqual(readExtra([], { titles: [{ title: 'Spam', votes: -1, locked: false }], thumbnails: [{ timestamp: null, original: true, votes: 0 }], videoDuration: null }), { th: -1 }); assert.deepEqual(readExtra([], { titles: [{ title: 'Same', original: true, votes: 1 }], thumbnails: [] }), { own: 1 }); assert.deepEqual(readExtra([], []), {});
});
test('whatever somebody types or pastes', () => {
  for (const [s, w] of [['https://www.youtube.com/@LinusTechTips', { path: '@LinusTechTips' }], ['youtube.com/@LinusTechTips/videos?si=abc', { path: '@LinusTechTips' }], ['https://youtu.be/PXbVn-f_wuM?si=xx&t=90', { video: 'PXbVn-f_wuM', at: 90 }], ['https://www.youtube.com/watch?v=PXbVn-f_wuM&t=75s', { video: 'PXbVn-f_wuM', at: 75 }], ['look https://m.youtube.com/shorts/b1EMX3wyqCY wow', { video: 'b1EMX3wyqCY', at: undefined }], [`https://youtube.com/channel/${ID}`, { path: `channel/${ID}` }], [ID, { path: `channel/${ID}` }], ['@mkbhd', { path: '@mkbhd' }], ['Linus Tech Tips', { guess: 'linustechtips' }], ['Café Society & Co.', { guess: 'cafesocietyandco' }], ['ジョマ', { guess: 'ジョマ' }], ['https://www.youtube.com/LinusTechTips', { path: 'LinusTechTips' }], ['https://www.youtube.com/user/Kurzgesagt', { path: 'user/Kurzgesagt' }], ['https://example.com/x', null], ['https://www.youtube.com/playlist?list=PL1', null], ['https://www.youtube.com/', null], ['', null], ['!!!', null]]) assert.deepEqual(readInput(s), w, s);
});

/** Runs the function with a pretend internet. */
async function run(q, net, headers = {}) { const real = globalThis.fetch, seen = []; globalThis.fetch = async (u) => { seen.push(String(u)); const r = net(String(u), seen); if (r instanceof Error) throw r; const [status, text] = Array.isArray(r) ? r : [r ? 200 : 404, r || '']; return { status, url: String(u), text: async () => text }; }; try { const r = await GET(new Request(`https://x.test/api/subs?${q}`, { headers })); return { status: r.status, cache: r.headers.get('cache-control'), body: await r.json(), seen }; } finally { globalThis.fetch = real; } }
const good = xml(entry('aaaaaaaaaaa', 'One', '2026-12-01T10:00:00+00:00'));
test('the list without Shorts is asked first, then the whole feed, then the page', async () => {
  let r = await run(`c=${ID}`, (u) => (u.includes('UULFaaaa') ? good : '')); assert.deepEqual([r.status, r.body.name, r.body.videos.length, r.seen.length], [200, 'Test & Co', 1, 1]); assert.match(r.cache, /s-maxage=480/);
  r = await run(`c=${ID}`, (u) => (u.includes('channel_id=') ? xml(entry('aaaaaaaaaaa', 'One', '2026-12-01T10:00:00+00:00'), entry('bbbbbbbbbbb', 'Short', '2026-12-02T10:00:00+00:00', 'shorts/')) : '')); assert.deepEqual(r.body.videos.map((v) => v.v), ['aaaaaaaaaaa']);
  r = await run(`c=${ID}`, (u, s) => (s.length > 2 && u.includes('UULF') ? good : [500, ''])); assert.equal(r.status, 200, 'a feed that comes back is found'); assert.equal(r.seen.length, 3);
  r = await run(`c=${ID}`, (u) => (u.endsWith('/videos') ? page({ a: lockup('ddddddddddd', 'From the page', '4:00', '2 hours ago'), channelMetadataRenderer: { title: 'Test', externalId: ID } }) : [500, ''])); assert.deepEqual([r.status, r.body.name, r.body.videos[0].len], [200, 'Test', 240]);
  r = await run(`c=${ID}`, () => ''); assert.deepEqual([r.status, r.body.error], [404, 'gone']); r = await run(`c=${ID}`, () => new Error('down')); assert.deepEqual([r.status, r.body.error, r.cache], [503, 'busy', 'no-store']);
});
test('finding channels and videos', async () => {
  const ch = (n, id = ID) => page({ channelMetadataRenderer: { title: n, externalId: id } });
  let r = await run('find=Test+Kitchen', (u) => (/\/(@|c\/)testkitchen$/.test(u) ? ch('Test Kitchen') : '')); assert.deepEqual(r.body.channels.map((c) => c.name), ['Test Kitchen']); assert.equal(r.seen.length, 3);
  r = await run('find=nobody', () => ''); assert.deepEqual([r.status, r.body.error], [404, 'none']); r = await run('find=x', () => [429, '']); assert.equal(r.status, 503); r = await run('find=', () => ''); assert.equal(r.status, 400);
  r = await run(`find=${encodeURIComponent('https://youtu.be/PXbVn-f_wuM?t=5')}`, (u) => (u.includes('/oembed') ? JSON.stringify({ title: 'A video', author_name: 'Test', author_url: 'https://www.youtube.com/@test' }) : ch('Test'))); assert.deepEqual(r.body.video, { v: 'PXbVn-f_wuM', t: 'A video', by: 'Test', at: 5 }); assert.equal(r.body.channels[0].id, ID);
  r = await run('find=youtu.be/PXbVn-f_wuM', () => [401, 'Unauthorized']); assert.deepEqual([r.status, r.body.error], [404, 'private']); r = await run('find=closed', () => page({ externalId: ID })); assert.equal(r.status, 404, 'a closed channel has no name');
});
test('extras, lengths and descriptions', async () => {
  let r = await run('x=aaaaaaaaaaa,bbbbbbbbbbb,junk', (u) => (u.includes('aaaaaaaaaaa') ? (u.includes('/branding') ? JSON.stringify({ titles: [{ title: 'Calm', votes: 1 }], thumbnails: [] }) : [404, 'Not Found']) : new Error('down'))); assert.deepEqual([r.status, r.body, r.cache], [200, { aaaaaaaaaaa: { t: 'Calm' } }, 'no-store'], 'a video nobody could answer for is left out, so it is asked again');
  r = await run('x=aaaaaaaaaaa', () => [404, 'Not Found']); assert.deepEqual(r.body, { aaaaaaaaaaa: {} }); assert.match(r.cache, /s-maxage=600/); r = await run(`len=${ID}`, () => page(lockup('aaaaaaaaaaa', 'One', '3:34', '1 day ago'))); assert.deepEqual(r.body, { aaaaaaaaaaa: 214 });
  r = await run(`about=aaaaaaaaaaa&c=${ID}`, () => good); assert.match(r.body.d, /^About aaaaaaaaaaa/); r = await run(`about=aaaaaaaaaaa&c=${ID}`, () => { throw new Error('should not be needed'); }); assert.match(r.body.d, /^About/, 'it is remembered');
});
test('only this app can use it, and only for YouTube', async () => { const r = await run(`c=${ID}`, () => good, { 'sec-fetch-site': 'cross-site' }); assert.equal(r.status, 403); for (const q of ['c=../../x', 'len=1', 'x=', 'about=1&c=2', '']) assert.equal((await run(q, () => { throw new Error('no request'); })).status, 400, q); });
