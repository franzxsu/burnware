/* Gift codes that work right now. Four public lists are asked at once and put together. No account is involved and no code is ever guessed:
   checked  hoyo-codes.seria.moe (github.com/seriaati/hoyo-codes) tries every code in the real game once a day and lists only the good ones
   listed   api.ennead.cc (github.com/torikushiii/hoyoverse-api) has working and ended codes with what they give
   wiki     the page "Promotional Code" of the Genshin wiki: the day a code was found, when it ends, and of which codes only one can be used
   copy     github.com/GachaPoint/GachaPoint-Data, a file that a robot renews every three hours: also has dates, and is there when the others aren't
   A list that doesn't answer, or looks different than expected, is left out. */
const LISTS = {
  checked: 'https://hoyo-codes.seria.moe/codes?game=genshin',
  listed: 'https://api.ennead.cc/mihoyo/genshin/codes',
  wiki: 'https://genshin-impact.fandom.com/api.php?action=parse&page=Promotional_Code&prop=wikitext&format=json',
  copy: 'https://raw.githubusercontent.com/GachaPoint/GachaPoint-Data/main/promocodes.json',
};
const LINK = 'https://genshin.hoyoverse.com/en/gift?code=', DAY = 86400000;
const CODE = /^[A-Z0-9]{6,24}$/, tidy = (code) => String(code ?? '').trim().toUpperCase();

const NUMBER = '\\d{1,3}(?:[ ,.\\u00a0\\u202f]\\d{3})+|\\d+', amount = (n) => Number(n.replace(/\D/g, ''));
/** What a code gives, from '60 Primogems, 5 Adventurer's Exp', 'Primogem*60;Mora*10000' or ['Primogem ×60']: [{ name, n }]. */
export function rewardsOf(what) {
  const parts = Array.isArray(what) ? what : String(what ?? '').split(/;|&|\band\b|,(?!\d{3}(?!\d))/);
  return parts.map((p) => String(p).replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '')).filter(Boolean).map((p) => {
    const front = new RegExp(`^[x×]?\\s?(${NUMBER})\\s?[x×*]?\\s(.+)$`, 'i').exec(p), back = new RegExp(`^(.+?)\\s?[x×*]\\s?(${NUMBER})$`, 'i').exec(p);
    const [name, n] = back ? [back[1].trim(), amount(back[2])] : front ? [front[2].trim(), amount(front[1])] : [p, null];
    // Only Mora comes in thousands. One list had "20000 Hero's Wit" in December 2026, so such an amount counts as unknown.
    return { name: name.replace(/^Primogems$/i, 'Primogem').replace(/^(Adventurer's Exp)\w*$/i, "Adventurer's Experience"), n: n >= 1000 && name !== 'Mora' ? null : n };
  });
}

/** hoyo-codes: { codes: [{ code, status: 'OK', rewards: 'text' }] } */
export function fromChecked(j) {
  if (!Array.isArray(j?.codes)) throw new Error('No codes in the answer');
  return { active: j.codes.filter((c) => (c.status ?? 'OK') === 'OK').map((c) => ({ code: tidy(c.code), rewards: rewardsOf(c.rewards) })), ended: [] };
}
/** ennead: { active: [{ code, rewards: ['Primogem ×60'] }], inactive: [...] } */
export function fromListed(j) {
  if (!Array.isArray(j?.active)) throw new Error('No codes in the answer');
  return { active: j.active.map((c) => ({ code: tidy(c.code), rewards: rewardsOf(c.rewards) })), ended: (j.inactive ?? []).map((c) => tidy(c.code)) };
}

const PLACE = { NA: 'america', EU: 'europe', SEA: 'asia', SAR: 'tw' };
/** The wiki: rows like {{Code Row|CODE1;CODE2|G|Primogem*60;Mora*10000|2026-12-16|unknown}}. Codes in one row: only one of them can be used. */
export function fromWiki(j) {
  const text = j?.parse?.wikitext?.['*'], active = [];
  if (typeof text !== 'string' || !text.includes('{{Code Row')) throw new Error('No codes on the page');
  const rows = text.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, '').split(/==\s*(?:Expired|Inactive|History)/i)[0].split(/\{\{\s*Code Row\s*\|/).slice(1);
  for (const row of rows) {
    const cells = row.split('}}')[0].split('|').map((c) => c.trim()), [code, server = '', gives, found, ends = ''] = cells.filter((c) => !/^\w+\s*=/.test(c));
    if (cells.some((c) => /^notacode\s*=\s*yes/i.test(c)) || /^exp/i.test(ends)) continue;
    const where = server.toUpperCase().split(/[^A-Z]+/).filter(Boolean), all = !where.length || where.some((w) => w === 'A' || w === 'G'), only = where.map((w) => PLACE[w]).filter(Boolean);
    if (!all && !only.length) continue; // China has codes of its own
    const d = /^(\d{4}-\d\d-\d\d)(?: (\d{1,2}:\d\d))?$/.exec(ends), codes = code.split(/[;,/]/).map(tidy).filter((c) => CODE.test(c));
    for (const c of codes) active.push({
      code: c, rewards: rewardsOf(gives?.split(';')), added: /^\d{4}-\d\d-\d\d$/.test(found) ? found : null,
      until: d ? Date.parse(`${d[1]}T${(d[2] ?? '23:59').padStart(5, '0')}Z`) : null, only: all ? null : only, group: codes.length > 1 ? codes[0] : null,
    });
  }
  return { active, ended: [] };
}
/** GachaPoint: { codes: [{ game_type: 0, code, is_active, status, rewards_description_en, created_at, expires_at, expiry_confidence }] } */
export function fromCopy(j) {
  if (!Array.isArray(j?.codes)) throw new Error('No codes in the file');
  const mine = j.codes.filter((c) => c.game_type === 0), on = (c) => c.is_active === true && c.status !== 'EXPIRED';
  return {
    active: mine.filter(on).map((c) => ({
      code: tidy(c.code), rewards: rewardsOf(c.rewards_description_en), added: c.created_at?.slice(0, 10) ?? null,
      until: c.expires_at && c.expiry_confidence === 'official' ? Date.parse(c.expires_at) : null, // the others are guesses
    })), ended: mine.filter((c) => !on(c)).map((c) => tidy(c.code)),
  };
}
const READ = { checked: fromChecked, listed: fromListed, wiki: fromWiki, copy: fromCopy };

/** One list of the working codes. `sure`: tried in the game, or (when that list doesn't answer) named by two lists that work apart from each other. */
export function merge(got, now, server) {
  const all = new Map(), ended = new Set(Object.values(got).flatMap((g) => g.ended));
  // The wiki's amounts are typed in by people who look at them, so they go first; the others are read from web pages by programs.
  for (const from of ['wiki', 'listed', 'checked', 'copy']) for (const c of got[from]?.active ?? []) {
    if (!CODE.test(c.code)) continue;
    const k = all.get(c.code) ?? { code: c.code, rewards: [], added: null, until: null, only: null, group: null, by: [] };
    if (!k.rewards.length) k.rewards = c.rewards;
    if (c.added && (!k.added || c.added < k.added)) k.added = c.added;
    k.until ??= c.until ?? null; k.only ??= c.only ?? null; k.group ??= c.group ?? null; k.by.push(from); all.set(c.code, k);
  }
  // The copy keeps codes long after they ended. If nobody else names one, only fresh ones count: a month, and four days for the big ones from livestreams.
  const primos = (c) => c.rewards.find((r) => r.name === 'Primogem')?.n ?? 0, old = (c) => c.by.join() === 'copy' && !(now - Date.parse(c.added ?? 0) < DAY * (primos(c) >= 100 ? 4 : 30));
  return [...all.values()].filter((c) => !old(c))
    .filter((c) => (c.until === null || c.until > now) && (c.by.includes('checked') || !ended.has(c.code)) && (!server || !c.only || c.only.includes(server)))
    .map(({ by, ...c }) => ({ ...c, primos: primos(c), sure: by.includes('checked') || (!got.checked && by.includes('wiki') && by.includes('listed')) }))
    .sort((a, b) => b.sure - a.sure || (b.added ?? '').localeCompare(a.added ?? '') || a.code.localeCompare(b.code));
}

async function ask(fetch, url) {
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; gift-code-list/1.0)', accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`);
  return r.json();
}
/** ?do=codes[&server=asia|europe|america|tw] gives { at, from: the lists that answered, link, codes: [{ code, rewards: [{ name, n }], primos,
 *  added: 'YYYY-MM-DD' or null, until (ms) or null, only: servers or null, group: only one code of a group can be used, sure }] } */
export async function codes(query, fetch, now = Date.now()) {
  const names = Object.keys(LISTS), got = {};
  (await Promise.allSettled(names.map(async (n) => READ[n](await ask(fetch, LISTS[n]))))).forEach((r, i) => { if (r.status === 'fulfilled') got[names[i]] = r.value; });
  const from = Object.keys(got);
  if (!from.length) return { status: 503, body: { error: 'The lists with codes do not answer right now' }, cache: 'no-store' };
  const keep = from.length === names.length ? 1800 : 300; // with a list missing, ask again sooner
  return { status: 200, body: { at: now, from, link: LINK, codes: merge(got, now, query?.get('server')) }, cache: `public, max-age=300, s-maxage=${keep}, stale-while-revalidate=${DAY / 1000}` };
}
