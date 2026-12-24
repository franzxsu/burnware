/* Banners, events and the big fights that are on now, with the moment they end. Three open places are asked at once, none needs a login:
   calendar  api.ennead.cc (github.com/torikushiii/hoyoverse-api) passes on HoYoLAB's own event calendar, with exact times
   notices   the game's notice board, the same one the game shows; it is asked for the right server
   robot     github.com/UIGF-org/CurrentBannerWatcher (MIT): the banners a robot reads from the notices, in one small file
   The first that answers is used, the others fill in what it doesn't know. If nobody answers there is no news, and nothing is made up. */
const CALENDAR = 'https://api.ennead.cc/mihoyo/genshin/calendar?lang=en-us', ROBOT = 'https://raw.githubusercontent.com/UIGF-org/CurrentBannerWatcher/main/banner-data.json';
const HOUR = 3600000, DAY = 24 * HOUR;
const HOURS = { asia: 8, europe: 1, america: -5, tw: 8 }, REGION = { asia: 'os_asia', europe: 'os_euro', america: 'os_usa', tw: 'os_cht' };
// The notice board wants the number of a player; this one belongs to nobody and all projects that read the board use one like it.
const board = (what, server) => `https://sg-hk4e-api.hoyoverse.com/common/hk4e_global/announcement/api/${what}?game=hk4e&game_biz=hk4e_global&lang=en&bundle_id=hk4e_global&platform=pc&region=${REGION[server]}&level=55&uid=100000000`;

/** '2026/12/15 14:59' or '2026-12-15 14:59:59' on a clock so many hours from UTC, as milliseconds. */
const moment = (text, hours) => { const m = /(\d{4})[/-](\d\d?)[/-](\d\d?) (\d\d?):(\d\d)/.exec(text ?? ''); return m ? Date.UTC(m[1], m[2] - 1, m[3], m[4] - hours, m[5]) : null; };

/** ennead's calendar: { events, banners, challenges } with seconds as times. */
export function fromCalendar(j, server = 'asia') {
  if (!Array.isArray(j?.banners) || !Array.isArray(j.events)) throw new Error('No calendar in the answer');
  // The times are those of one server, Asia until now. The Abyss and the Theater change at 04:00, which tells whose clock it is.
  const four = (j.challenges ?? []).find((c) => c.start_time), zone = four ? ((40 - new Date(four.start_time * 1000).getUTCHours()) % 24) - 12 : 8;
  // Everything follows each server's own clock, except a new version: it comes for everybody at once, at 07:00 in Asia in this calendar.
  const time = (s) => (!s ? null : zone === 8 && s % 86400 === 23 * 3600 ? s * 1000 : s * 1000 + (zone - HOURS[server]) * HOUR);
  const primos = (e) => [e.special_reward, ...(e.rewards ?? [])].reduce((sum, r) => sum + (r?.name === 'Primogem' ? r.amount || 0 : 0), 0);
  const who = ({ id, name, icon }) => ({ id, name, icon }), span = (x) => ({ from: time(x.start_time), until: time(x.end_time) });
  const FIGHT = { ActTypeTower: 'abyss', ActTypeRoleCombat: 'theater', ActTypeHardChallenge: 'onslaught' };
  return {
    banners: j.banners.map((b) => {
      const all = [...(b.characters ?? []), ...(b.weapons ?? [])], stars = (n) => all.filter((x) => x.rarity === n).map(who);
      return { kind: /chronicled|lightrace/i.test(b.name) ? 'choice' : b.characters?.length ? 'character' : 'weapon', title: null, version: b.version ?? null, five: stars(5), four: stars(4), ...span(b) };
    }),
    events: j.events.filter((e) => !FIGHT[e.type_name]).map((e) => ({ name: e.name, primos: primos(e), double: e.type_name === 'ActTypeDouble', ...span(e) })),
    fights: [...(j.challenges ?? []), ...j.events].filter((e) => FIGHT[e.type_name]).map((e) => ({ id: FIGHT[e.type_name], primos: primos(e), ...span(e) })),
  };
}

const ELEMENT = 'Pyro|Hydro|Anemo|Electro|Dendro|Cryo|Geo', WEAPON = 'Sword|Claymore|Polearm|Bow|Catalyst';
/** The words of a notice, line by line. Times look like <t class="t_lc">...</t>: t_lc is the clock of the server, t_gl (here marked @8) is UTC+8 for all. */
const words = (html) => String(html ?? '')
  .replace(/(?:&lt;|<)t class="(t_\w+)"[^>&]*(?:&gt;|>)([^<&]*)(?:&lt;|<)\/t(?:&gt;|>)/g, (_, kind, time) => (kind === 't_gl' ? `${time}@8` : time))
  .replace(/<\/(?:p|td|tr|div|li|h\d)>|<br[^>]*>/gi, '\n').replace(/<[^>]*>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&quot;|[“”]/g, '"').replace(/&#39;|’/g, "'").replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').replace(/ ?\n\s*/g, '\n').trim();
const TIME = '\\d{4}/\\d\\d?/\\d\\d? \\d\\d?:\\d\\d(?:@8)?', SPAN = new RegExp(`(After the Version [\\d.]+ update|${TIME})\\s*[–—-]\\s*(${TIME})`);

/** The game's notice board: the list says what a notice is, the contents have the times in their text. */
export function fromNotices(list, contents, server = 'asia') {
  if (!Array.isArray(list?.data?.list) || !Array.isArray(contents?.data?.list)) throw new Error('No notices in the answer');
  const text = new Map(contents.data.list.map((c) => [c.ann_id, words(c.content)])), read = (t) => moment(t, /@8/.test(t) ? 8 : HOURS[server]);
  const banners = [], events = [], fights = [];
  for (const a of list.data.list.filter((g) => g.type_id === 1).flatMap((g) => g.list)) { // 1: wishes and events
    const body = text.get(a.ann_id) ?? '', at = body.search(/Duration/), m = at < 0 ? null : SPAN.exec(body.slice(at, at + 400)), title = words(a.title);
    const from = m ? read(m[1]) : null, until = m ? read(m[2]) : moment(a.end_time, list.data.timezone ?? HOURS[server]);
    if (/^Event Wish/i.test(title)) {
      const table = body.split(/[●※]/)[0], named = (of) => [...table.matchAll(new RegExp(`^(?:"[^"]*" ?)?([^"(\\n]+?) ?\\((?:${of})\\)`, 'gm'))].map((x) => ({ name: x[1].trim() }));
      const people = named(ELEMENT), arms = named(WEAPON), kind = /Chronicled|Lightrace/i.test(title) ? 'choice' : people.length ? 'character' : 'weapon', first = { character: 1, weapon: 2 }[kind] ?? Infinity;
      const all = [...people, ...arms]; if (all.length) banners.push({ kind, title: /"([^"]+)"/.exec(title)?.[1] ?? null, version: /Version ([\d.]+) update/.exec(body)?.[1] ?? null, five: all.slice(0, first), four: all.slice(first), from, until });
    } else if (/^Stygian Onslaught/i.test(title)) fights.push({ id: 'onslaught', primos: null, from, until });
    else if (!/bundle|top-?up|battle pass|bequeathed bounty/i.test(title)) events.push({ name: words(a.subtitle) || title, primos: null, double: /double/i.test(title), from, until });
  }
  return { banners, events, fights };
}

/** The robot's file: { number: { UIGF_pool_type, UpOrangeList: [ids], start_time, end_time, version_number, order_number, 'en-us': { banner_name } } } */
export function fromRobot(j, server = 'asia') {
  const KIND = { 301: 'character', 400: 'character', 302: 'weapon', 500: 'choice' }, ids = (l) => (l ?? []).map((id) => ({ id }));
  const all = Object.values(j ?? {}).filter((b) => KIND[b?.UIGF_pool_type]);
  if (!all.length) throw new Error('No banners in the file');
  return {
    banners: all.map((b) => ({ // the first banners of a version start with the update, at one moment for everybody
      kind: KIND[b.UIGF_pool_type], title: b['en-us']?.banner_name ?? null, version: b.version_number ?? null, five: ids(b.UpOrangeList), four: ids(b.UpPurpleList),
      from: moment(b.start_time, b.order_number === 1 ? 8 : HOURS[server]), until: moment(b.end_time, HOURS[server]),
    })), events: [], fights: [],
  };
}

const same = (a, b) => (a.title && a.title === b.title) || a.five.some((x) => b.five.some((y) => (x.id && x.id === y.id) || (x.name && x.name === y.name)));
/** Puts the answers together and leaves out what is over. */
export function merge(got, now) {
  const on = (x) => x.until === null || x.until > now, lists = [got.calendar, got.notices, got.robot].filter(Boolean);
  const banners = (lists.map((l) => l.banners.filter(on)).find((l) => l.length) ?? []).map((b) => {
    const twins = lists.flatMap((l) => l.banners).filter((o) => o !== b && o.kind === b.kind && same(b, o));
    const more = (k) => b[k] ?? twins.find((o) => o[k])?.[k] ?? null;
    return { ...b, title: more('title'), version: more('version'), from: more('from') };
  });
  const known = new Map((got.notices?.events ?? []).map((e) => [e.name.toLowerCase(), e]));
  const events = (got.calendar ? got.calendar.events.map((e) => { // an event that hasn't started has no times in the calendar, but often a notice
    const n = known.get(e.name.toLowerCase()); return e.until === null && n ? { ...e, from: n.from, until: n.until } : e;
  }) : got.notices?.events.filter((e) => e.until - now < 60 * DAY) ?? []).filter(on); // longer: things for new players
  return { banners, events: events.sort((a, b) => (a.until ?? Infinity) - (b.until ?? Infinity)), fights: (got.calendar?.fights ?? got.notices?.fights ?? []).filter(on) };
}

async function ask(fetch, url) {
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; event-calendar/1.0)', accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`);
  return r.json();
}
/** ?do=news[&server=asia|europe|america|tw] gives { at, server, from: who answered, version, banners: [{ kind: 'character'|'weapon'|'choice', title,
 *  version, five: [{ id, name, icon }], four, from, until }], events: [{ name, primos, double, from, until }], fights: [{ id: 'abyss'|'theater'|'onslaught',
 *  primos, from, until }] }. Times are milliseconds; null = not known yet. From `robot` alone only ids are known, not names. The answer
 *  can be a few hours old, so the app has to compare `until` with its own clock. */
export async function news(query, fetch, now = Date.now()) {
  const want = query?.get('server'), server = Object.hasOwn(HOURS, want ?? '') ? want : 'asia', got = {};
  const ways = {
    calendar: async () => fromCalendar(await ask(fetch, CALENDAR), server),
    notices: async () => fromNotices(...(await Promise.all(['getAnnList', 'getAnnContent'].map((w) => ask(fetch, board(w, server))))), server),
    robot: async () => fromRobot(await ask(fetch, ROBOT), server),
  };
  await Promise.all(Object.entries(ways).map(async ([k, way]) => { try { got[k] = await way(); } catch { /* left out */ } }));
  const from = Object.keys(ways).filter((k) => got[k]);
  if (!from.length) return { status: 503, body: { error: 'Nobody who knows the banners answers right now' }, cache: 'no-store' };
  const all = merge(got, now), version = all.banners.find((b) => b.version)?.version ?? null;
  return { status: 200, body: { at: now, server, from, version, ...all }, cache: `public, max-age=300, s-maxage=${got.calendar ? 3600 : 600}, stale-while-revalidate=${DAY / 1000}` };
}
