/* What Subs looks up (a Vercel Function). YouTube's feeds don't answer web pages directly, and this way neither YouTube
   nor SponsorBlock hears who is asking. Nothing is stored here.
     ?c=UC...          a channel's newest videos, without Shorts and live streams
     ?len=UC...        how long they are, because the feed doesn't say
     ?x=id,id,...      what the crowd knows about videos: parts to skip, honest titles, better pictures
     ?find=...         turns a link, a handle or a name into a channel or a video
     ?about=id&c=UC... one video's description
   Parts, titles and pictures: SponsorBlock and DeArrow, https://sponsor.ajay.app (CC BY-NC-SA 4.0). */
const UA = 'Mozilla/5.0 (compatible; Subs/1.0; personal feed reader; +https://github.com/franzxsu/burnware)';
const YT = 'https://www.youtube.com', SB = 'https://sponsor.ajay.app/api';
const CUTS = ['sponsor', 'selfpromo', 'interaction', 'intro', 'outro', 'preview', 'hook', 'filler', 'music_offtopic'];
const CHANNEL = /^UC[\w-]{22}$/, VIDEO = /^[\w-]{11}$/;

const json = (data, status = 200, cache = 'no-store') => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache } });
const shared = (fresh, late = fresh * 6) => `public, max-age=0, s-maxage=${fresh}, stale-while-revalidate=${late}`;
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const plain = (s) => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (m, h, d, n) => { const c = h ? parseInt(h, 16) : d ? Number(d) : 0; return c ? (c <= 0x10ffff ? String.fromCodePoint(c) : '') : NAMED[n?.toLowerCase()] ?? m; });

/** One request. Answers { status, text }, with status 0 when nobody answered. `until` is when the whole answer has to be ready. */
async function ask(url, until, most = 6000) {
  const ms = Math.min(most, until - Date.now()); if (ms < 200) return { status: 0, text: '', url };
  try {
    // the cookie says no to optional cookies, so YouTube doesn't answer with its question about them
    const r = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'en-US,en;q=0.9', ...(url.startsWith(YT) && { cookie: 'SOCS=CAI' }) }, signal: AbortSignal.timeout(ms) });
    return { status: r.status, text: await r.text(), url: r.url };
  } catch { return { status: 0, text: '', url }; }
}

// ---------- the feed ----------
/** Reads YouTube's feed. Shorts are recognised by their address, for when the list without Shorts isn't available. */
export function readFeed(xml) {
  const head = xml.split('<entry>')[0], one = (s, tag) => { const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(s); return m ? plain(m[1]).trim() : ''; };
  if (!/<feed[\s>]/.test(head)) return null;
  const videos = [], about = new Map();
  for (const e of xml.split('<entry>').slice(1)) {
    const v = one(e, 'yt:videoId'), p = Date.parse(one(e, 'published'));
    if (!VIDEO.test(v) || !p || /<link rel="alternate" href="[^"]*\/shorts\//.test(e)) continue;
    videos.push({ v, t: one(e, 'title') || one(e, 'media:title'), p }); about.set(v, one(e, 'media:description'));
  }
  return { name: one(head, 'name') || one(head, 'title'), videos: videos.sort((a, b) => b.p - a.p), about };
}
const AGE = { second: 1, minute: 60, hour: 3600, day: 86400, week: 604800, month: 2629800, year: 31557600 };
/** Reads the list out of a channel's own page: lengths, and roughly when. It looks for the shape of the data, not for one exact path. */
export function readPage(html, now = Date.now()) {
  const m = /(?:var ytInitialData|window\["ytInitialData"\])\s*=\s*(\{[\s\S]*?\});\s*<\/script>/.exec(html); let data; try { data = JSON.parse(m ? m[1] : html); } catch { return null; }
  const videos = [], had = new Set(), clock = /^\d{1,3}(:\d\d){1,2}$/;
  const texts = (o, out = [], deep = 0) => { if (deep > 12 || out.length > 60) return out; if (Array.isArray(o)) for (const x of o) texts(x, out, deep + 1); else if (o && typeof o === 'object') for (const [k, x] of Object.entries(o)) { if (typeof x === 'string') { if (['content', 'simpleText', 'text', 'lengthSeconds'].includes(k)) out.push(k === 'lengthSeconds' ? `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}` : x); } else if (!/onTap|command|Endpoint|menu|avatar|logging|tracking|accessib/i.test(k)) texts(x, out, deep + 1); } return out; };
  const walk = (o) => {
    if (Array.isArray(o)) { for (const x of o) walk(x); return; } if (!o || typeof o !== 'object') return;
    const v = typeof o.contentId === 'string' ? o.contentId : typeof o.videoId === 'string' && (o.title || o.lengthText) ? o.videoId : '';
    if (VIDEO.test(v) && !had.has(v)) {
      const all = texts(o), len = all.find((s) => clock.test(s.trim())), ago = all.map((s) => /(\d+)\s+(second|minute|hour|day|week|month|year)s?\s+ago/i.exec(s)).find(Boolean);
      const t = o.metadata?.lockupMetadataViewModel?.title?.content ?? o.title?.runs?.map((r) => r.text).join('') ?? o.title?.simpleText ?? '';
      if (len) { had.add(v); videos.push({ v, t, len: len.trim().split(':').reduce((a, n) => a * 60 + Number(n), 0), p: ago ? now - Number(ago[1]) * AGE[ago[2].toLowerCase()] * 1000 : 0 }); }
      return;
    }
    for (const x of Object.values(o)) walk(x);
  };
  walk(data); return { videos };
}
/** Name, picture and number from a channel's page. */
export function readChannel(html) {
  const tag = (p) => { const m = new RegExp(`<(?:meta|link)[^>]*(?:property|name|rel|itemprop)="${p}"[^>]*>`, 'i').exec(html)?.[0] ?? '', c = /(?:content|href)="([^"]*)"/i.exec(m); return c ? plain(c[1]) : ''; };
  const id = /"(?:externalId|channelId|externalChannelId)":"(UC[\w-]{22})"/.exec(html)?.[1] ?? /channel\/(UC[\w-]{22})/.exec(tag('canonical'))?.[1] ?? /channel_id=(UC[\w-]{22})/.exec(html)?.[1];
  if (!id) return null;
  let own = ''; try { own = JSON.parse(/"channelMetadataRenderer":\{"title":("(?:[^"\\]|\\.)*")/.exec(html)?.[1] ?? '""'); } catch { /* the page's title, then */ }
  const name = own || tag('og:title') || plain(/<title>([^<]*)<\/title>/i.exec(html)?.[1] ?? '').replace(/ - YouTube$/, ''), pic = tag('og:image') || (/"channelMetadataRenderer":[\s\S]{0,6000}?"avatar":\{"thumbnails":\[\{"url":"([^"]+)"/.exec(html)?.[1] ?? '');
  const i = html.indexOf('"pageHeaderViewModel":'), top = i < 0 ? '' : html.slice(i, i + 14000); // other channels are named further down
  return { id, name, pic: /^https:\/\/yt\d?\.(googleusercontent|ggpht)\.com\//.test(pic) ? pic.replace(/=s\d+/, '=s176') : undefined, handle: /"content":"(@[^"\s]+)"/.exec(top)?.[1], subs: /"content":"([\d.,]+[KMB]?) subscribers?"/i.exec(top)?.[1]?.toUpperCase() };
}

const feeds = new Map(); // the newest answer for each channel, to read descriptions from and to fall back on
async function feed(id, until) {
  const lists = [`playlist_id=UULF${id.slice(2)}`, `channel_id=${id}`]; let got = null, gone = 0;
  // the first list has no Shorts and no live streams; sometimes YouTube's feeds are away for a moment, so everything is tried twice
  for (const [i, q] of [lists[0], lists[1], lists[0], lists[1]].entries()) {
    if (i === 2) await wait(350);
    const r = await ask(`${YT}/feeds/videos.xml?${q}`, until, 3500); if (r.status === 404) gone++;
    got = r.status === 200 ? readFeed(r.text) : null; if (got) break;
  }
  if (!got) { const r = await ask(`${YT}/channel/${id}/videos`, until), p = r.status === 200 ? readPage(r.text) : null; if (p?.videos.length) got = { ...p, name: readChannel(r.text)?.name ?? '', about: new Map() }; else if (r.status === 404 && gone) return null; }
  if (!got) throw new Error('busy');
  got.at = Date.now(); feeds.set(id, got); if (feeds.size > 300) feeds.delete(feeds.keys().next().value); return got;
}

// ---------- what the crowd knows ----------
export function readExtra(cuts, brand) {
  const x = {}, s = [];
  for (const c of Array.isArray(cuts) ? cuts : []) {
    const [a, b] = c.segment ?? []; if (!(a >= 0) || !(b >= a)) continue; if (c.videoDuration > 0) x.len ??= Math.round(c.videoDuration);
    if (c.actionType === 'poi') x.hi ??= Math.round(a); else if (c.actionType === 'full') x.full ??= c.category; else if (CUTS.includes(c.category) && b - a >= 0.8) s.push([Math.round(a * 100) / 100, Math.round(b * 100) / 100, c.category, c.actionType === 'mute' ? 1 : 0, Math.round(c.videoDuration) || 0]);
  }
  if (s.length) x.s = s.sort((p, q) => p[0] - q[0]);
  // only what somebody else agreed with, or a trusted person locked
  const ok = (l) => { const f = l?.[0]; return f && (f.locked || f.votes >= 0) ? f : null; }, t = ok(brand?.titles), th = ok(brand?.thumbnails);
  if (t) { if (t.original) x.own = 1; else x.t = t.title.replace(/(^|\s)>(?=\S)/g, '$1').trim().slice(0, 300); }
  if (th) x.th = th.original ? -1 : Math.round(th.timestamp * 1000) / 1000;
  if (brand?.videoDuration > 0) x.len ??= Math.round(brand.videoDuration);
  return x;
}
async function extra(v, until) {
  const q = (o) => encodeURIComponent(JSON.stringify(o)), parse = (r) => { if (r.status === 404) return []; if (r.status !== 200) return null; try { return JSON.parse(r.text); } catch { return null; } };
  const [a, b] = (await Promise.all([ask(`${SB}/skipSegments?videoID=${v}&categories=${q([...CUTS, 'poi_highlight', 'exclusive_access'])}&actionTypes=${q(['skip', 'mute', 'full', 'poi'])}`, until), ask(`${SB}/branding?videoID=${v}`, until)])).map(parse);
  return a && b ? readExtra(a, b) : null;
}

// ---------- finding a channel ----------
/** What somebody typed or pasted: a video, a channel's address, a handle, or just a name. */
export function readInput(text) {
  const s = String(text ?? '').trim().slice(0, 400); if (!s) return null;
  if (CHANNEL.test(s)) return { path: `channel/${s}` };
  const link = /(?:https?:\/\/)?(?:[\w-]+\.)?(youtube\.com|youtube-nocookie\.com|youtu\.be)\/([^\s]*)/i.exec(s);
  if (link) {
    let u; try { u = new URL(`https://${link[1].toLowerCase()}/${link[2]}`); } catch { return null; }
    const [a, b] = u.pathname.split('/').filter(Boolean), v = link[1].toLowerCase() === 'youtu.be' ? a : a === 'watch' ? u.searchParams.get('v') : /^(shorts|live|embed|v)$/.test(a ?? '') ? b : null;
    if (v && VIDEO.test(v)) return { video: v, at: Number(/^(\d+)s?$/.exec(u.searchParams.get('t') ?? u.searchParams.get('start') ?? '')?.[1]) || undefined };
    if (a === 'channel' && CHANNEL.test(b ?? '')) return { path: `channel/${b}` }; if (/^(c|user)$/.test(a ?? '') && b) return { path: `${a}/${b}` };
    if (a?.startsWith('@') || decodeURIComponent(a ?? '').startsWith('@')) return { path: a }; return a && !/^(watch|playlist|feed|results|shorts|live|embed|v|channel|c|user)$/.test(a) ? { path: a } : null;
  }
  if (/^https?:/i.test(s) || /^[\w-]+(\.[\w-]+)+\//.test(s)) return null;
  if (/^@\S+$/.test(s)) return { path: `@${encodeURIComponent(s.slice(1))}` };
  const name = s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase().replace(/&/g, 'and').replace(/[^\p{L}\p{N}._-]+/gu, '').replace(/^[._-]+|[._-]+$/g, ''); return name ? { guess: name } : null;
}
async function channel(path, until) { const r = await ask(`${YT}/${path}`, until); return r.status === 200 ? readChannel(r.text) : r.status === 404 ? undefined : null; }
async function find(text, until) {
  const w = readInput(text); if (!w) return json({ error: 'link' }, 400);
  if (w.video) {
    const r = await ask(`${YT}/oembed?format=json&url=${encodeURIComponent(`${YT}/watch?v=${w.video}`)}`, until); let o = null; try { o = JSON.parse(r.text); } catch { /* below */ }
    if (r.status === 0 || r.status >= 500 || r.status === 429) return json({ error: 'busy' }, 503); // 401 and 403 are private or not for other sites, 400 and 404 don't exist
    if (!o?.title) return json({ error: r.status === 401 || r.status === 403 ? 'private' : 'none' }, 404);
    const path = /youtube\.com\/((?:@|channel\/|c\/|user\/)[^?#]+)/.exec(o.author_url ?? '')?.[1], c = path ? await channel(path, until) : null;
    return json({ video: { v: w.video, t: o.title, by: o.author_name, at: w.at }, channels: c ? [c] : [] }, 200, shared(3600));
  }
  // a name is tried as a handle, and as the older kinds of addresses, which many big channels still have
  const l = await Promise.all((w.path ? [w.path] : [`@${encodeURIComponent(w.guess)}`, `c/${encodeURIComponent(w.guess)}`, `user/${encodeURIComponent(w.guess)}`]).map((p) => channel(p, until))), all = [...new Map(l.filter((c) => c?.name).map((c) => [c.id, c])).values()]; // closed channels have a page without a name
  if (all.length) return json({ channels: all }, 200, shared(86400));
  return l.every((x) => x !== null) ? json({ error: 'none' }, 404) : json({ error: 'busy' }, 503);
}

export async function GET(req) {
  if (req.headers.get('sec-fetch-site') === 'cross-site') return json({ error: 'Only for the Subs app' }, 403);
  const until = Date.now() + 8500, q = new URL(req.url, 'http://x').searchParams, c = q.get('c') ?? '', len = q.get('len') ?? '';
  try {
    if (q.has('about')) {
      const v = q.get('about'); if (!VIDEO.test(v) || !CHANNEL.test(c)) return json({ error: 'id' }, 400);
      const f = feeds.get(c)?.about.has(v) ? feeds.get(c) : await feed(c, until); return json({ d: f?.about.get(v) ?? '' }, 200, shared(1800));
    }
    if (q.has('c')) {
      if (!CHANNEL.test(c)) return json({ error: 'id' }, 400); const f = await feed(c, until); if (!f) return json({ error: 'gone' }, 404, shared(600));
      return json({ id: c, name: f.name, videos: f.videos.map(({ v, t, p, len: l }) => ({ v, t, p, len: l })) }, 200, shared(480, 3600));
    }
    if (q.has('len')) {
      if (!CHANNEL.test(len)) return json({ error: 'id' }, 400); const r = await ask(`${YT}/channel/${len}/videos`, until), p = r.status === 200 ? readPage(r.text) : null;
      return p ? json(Object.fromEntries(p.videos.map((x) => [x.v, x.len])), 200, shared(3600, 86400)) : json({ error: 'busy' }, 503);
    }
    if (q.has('x')) {
      const ids = [...new Set((q.get('x') ?? '').split(','))].filter((v) => VIDEO.test(v)).slice(0, 12), out = {}; if (!ids.length) return json({ error: 'id' }, 400);
      const todo = [...ids], lane = async () => { for (let v; (v = todo.shift());) { const x = await extra(v, until); if (x) out[v] = x; } }; await Promise.all([lane(), lane(), lane(), lane()]);
      return json(out, Object.keys(out).length ? 200 : 503, Object.keys(out).length === ids.length ? shared(600, 3600) : 'no-store');
    }
    if (q.has('find')) return await find(q.get('find'), until);
    return json({ error: 'nothing asked' }, 400);
  } catch { return json({ error: 'busy' }, 503); }
}
