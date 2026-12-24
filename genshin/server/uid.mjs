/* His characters by UID. Enka.Network reads the public Character Showcase of the game, nobody has to sign in anywhere.
   Its rules and error codes: https://github.com/EnkaNetwork/API-docs (api.md and docs/gi/api.md). Say who is asking (user-agent), don't ask again
   before `ttl` seconds are over, slow down after a 429. The answer keeps Enka's own names, but only the few fields js/characters/import.js reads. */
const UA = 'GenshinCompanion/1.0 (+https://github.com/franzxsu/burnware)', SITE = 'https://enka.network/api/uid/';
const SHOW = 'In the game open the Paimon menu, choose Edit Profile, then Edit Showcase. Add your characters, turn on "Show Character Details" and save. Then try again in a few minutes.';
/** What went wrong, in plain words: [status, text, seconds to wait before asking again]. */
const TROUBLE = {
  wrong_uid: [400, 'This is not a UID. It has 9 or 10 digits, you find it in the bottom right corner of the game.', 0],
  not_found: [404, 'No player has this UID. Compare it with the number in the bottom right corner of the game.', 60],
  profile_unavailable: [404, `The game does not show this profile, and no characters are on display. ${SHOW}`, 60],
  maintenance: [424, 'The game is down for maintenance or was just updated, so profiles cannot be read. Try again in a few hours.', 600],
  upstream_busy: [429, 'Too many people are asking right now. Wait a minute, then try again.', 60],
  upstream_fail: [500, 'Enka.Network, the site that reads profiles, could not read this one. Try again in a few minutes.', 60],
  down: [503, 'Enka.Network, the site that reads profiles, is not working right now. Try again later.', 60],
  upstream_timeout: [504, 'The game did not answer in time. Try again in a few minutes.', 60],
};
const BY_STATUS = { 400: 'wrong_uid', 404: 'not_found', 424: 'maintenance', 429: 'upstream_busy', 500: 'upstream_fail', 504: 'upstream_timeout' };

/** Answers of the last minutes, for as long as asking again would bring the same: UID -> { until, answer }. '*' holds back everybody after a 429. */
const recent = new Map();
const left = (key) => Math.ceil(((recent.get(key)?.until ?? 0) - Date.now()) / 1000);
function keep(key, seconds, answer) {
  if (recent.size > 300) recent.clear();
  recent.set(key, { until: Date.now() + seconds * 1000, answer });
  return answer;
}
function sorry(code, key, seconds) {
  const [status, error, wait] = TROUBLE[code], s = seconds ?? wait, answer = { status, body: { error, code, wait: s }, cache: 'no-store' };
  return s ? keep(key, s, answer) : answer;
}

const fields = (from, names) => Object.fromEntries(names.filter((n) => from?.[n] != null).map((n) => [n, from[n]]));
const item = (e) => (e.weapon ? { itemId: e.itemId, weapon: fields(e.weapon, ['level', 'promoteLevel', 'affixMap']) } : {
  itemId: e.itemId, reliquary: fields(e.reliquary, ['level']),
  // answers from before 2025 have no setId, there it stands in the name of the picture: UI_RelicIcon_15032_4
  flat: { setId: Number(/_(\d+)_\d+$/.exec(e.flat?.icon ?? '')?.[1]), ...fields(e.flat, ['setId', 'rankLevel', 'equipType', 'reliquaryMainstat', 'reliquarySubstats']) },
});
const character = (a) => ({
  ...fields(a, ['avatarId', 'skillDepotId', 'talentIdList', 'skillLevelMap']),
  propMap: Object.fromEntries([1002, 4001].map((k) => [k, fields(a.propMap?.[k], ['val'])])), equipList: (a.equipList ?? []).map(item),
});

/** ?uid=800000000 -> { uid, region, playerInfo, avatarInfoList, hint? }. hint: what to do when the showcase has nothing to read. */
export async function uid(q, fetch) {
  const id = (q.get('uid') ?? '').replace(/\s/g, '');
  if (!/^[1-9]\d{8,9}$/.test(id)) return sorry('wrong_uid');
  if (left('*') > 0) return sorry('upstream_busy', '*', left('*'));
  if (left(id) > 0) { const { answer } = recent.get(id), s = left(id); return answer.status === 200 ? { ...answer, cache: fresh(s) } : { ...answer, body: { ...answer.body, wait: s } }; }
  let r, j;
  try {
    r = await fetch(SITE + id, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
    j = await r.json().catch(() => null); // a 429 or an error of the web server comes without JSON
  } catch { return sorry('down', id); }
  if (r.status === 429) return sorry('upstream_busy', '*', Math.min(900, Math.max(60, Number(r.headers.get('retry-after')) || 0)));
  if (!r.ok) return sorry(TROUBLE[j?.code] ? j.code : BY_STATUS[r.status] ?? 'down', id);
  if (!j?.playerInfo && !j?.avatarInfoList) return sorry('upstream_fail', id);

  const list = (j.avatarInfoList ?? []).map(character), known = !j.profileUnavailable; // Enka fills in a made-up player when the game hides the real one
  const hint = list.length ? undefined : j.playerInfo?.showAvatarInfoList?.length ? `Your characters are on display, but their details are hidden. ${SHOW}` : `Your showcase is empty. ${SHOW}`;
  const ttl = Math.min(3600, Math.max(5, Number(j.ttl) || 60));
  return keep(id, ttl, { status: 200, body: { uid: id, region: j.region, playerInfo: known ? fields(j.playerInfo, ['nickname', 'level', 'worldLevel']) : {}, avatarInfoList: list, hint }, cache: fresh(ttl) });
}
/** Vercel and the browser keep the answer until Enka would have a new one. */
function fresh(s) { return `public, max-age=${s}, s-maxage=${s}`; }
