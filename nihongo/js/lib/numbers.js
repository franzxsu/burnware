/* Japanese numbers, said the way people say them: prices, counters, times and dates,
   with every sound change (さんびゃく, ろっぽん, よっか…). Used by the number drills;
   checked by tests/numbers.test.mjs. */

const ONES = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう'];
const HUND = ['', 'ひゃく', 'にひゃく', 'さんびゃく', 'よんひゃく', 'ごひゃく', 'ろっぴゃく', 'ななひゃく', 'はっぴゃく', 'きゅうひゃく'];
const THOU = ['', 'せん', 'にせん', 'さんぜん', 'よんせん', 'ごせん', 'ろくせん', 'ななせん', 'はっせん', 'きゅうせん'];

function under10k(n, lead) {   // 1..9999; lead: this group comes before まん/おく
  const th = Math.floor(n / 1000), hu = Math.floor(n / 100) % 10, te = Math.floor(n / 10) % 10, on = n % 10;
  let s = '';
  if (th) s += th === 1 && lead && n === 1000 ? 'いっせん' : THOU[th];
  if (hu) s += HUND[hu];
  if (te) s += (te === 1 ? '' : ONES[te]) + 'じゅう';
  if (on) s += ONES[on];
  return s;
}
/* the plain number: 3500 → さんぜんごひゃく */
export function num(n) {
  n = Math.floor(Math.abs(n));
  if (n === 0) return 'ゼロ';
  let s = '';
  const oku = Math.floor(n / 1e8), man = Math.floor(n / 1e4) % 1e4, rest = n % 1e4;
  if (oku) s += under10k(oku, true) + 'おく';
  if (man) s += under10k(man, true) + 'まん';
  if (rest) s += under10k(rest, false);
  return s;
}

/* Counters. one[1..10] = how 1–10 are said on their own; cmp[1..9] = the last digit inside a bigger
   number (11人 is じゅういちにん, not じゅうひとり). End: what happens when a bigger number ends in
   じゅう / ひゃく / せん / まん: 'p' = じゅっ+ぽん style (with the counter's p-form), 'k'/'s' = じゅっ+ the
   counter as is, '' = nothing changes. after-ん form for せん/まん endings: nb. */
const C = {
  yen:   { k: '円', en: 'yen', one: ['', 'いちえん', 'にえん', 'さんえん', 'よえん', 'ごえん', 'ろくえん', 'ななえん', 'はちえん', 'きゅうえん', 'じゅうえん'], c: 'えん', q: 'いくら' },
  tsu:   { k: 'つ', en: 'things (general)', one: ['', 'ひとつ', 'ふたつ', 'みっつ', 'よっつ', 'いつつ', 'むっつ', 'ななつ', 'やっつ', 'ここのつ', 'とお'], max: 10, q: 'いくつ' },
  nin:   { k: '人', en: 'people', one: ['', 'ひとり', 'ふたり', 'さんにん', 'よにん', 'ごにん', 'ろくにん', 'ななにん', 'はちにん', 'きゅうにん', 'じゅうにん'], cmp: ['', 'いちにん', 'ににん', 'さんにん', 'よにん', 'ごにん', 'ろくにん', 'ななにん', 'はちにん', 'きゅうにん'], c: 'にん', q: 'なんにん' },
  mei:   { k: '名', en: 'people (polite, restaurants)', one: ['', 'いちめい', 'にめい', 'さんめい', 'よんめい', 'ごめい', 'ろくめい', 'ななめい', 'はちめい', 'きゅうめい', 'じゅうめい'], c: 'めい', q: 'なんめい' },
  mai:   { k: '枚', en: 'flat things (tickets, bags, paper)', one: ['', 'いちまい', 'にまい', 'さんまい', 'よんまい', 'ごまい', 'ろくまい', 'ななまい', 'はちまい', 'きゅうまい', 'じゅうまい'], c: 'まい', q: 'なんまい' },
  hon:   { k: '本', en: 'long things (bottles, umbrellas)', one: ['', 'いっぽん', 'にほん', 'さんぼん', 'よんほん', 'ごほん', 'ろっぽん', 'ななほん', 'はっぽん', 'きゅうほん', 'じゅっぽん'], end: 'p', p: 'ぽん', nb: 'ぼん', c: 'ほん', q: 'なんぼん' },
  hai:   { k: '杯', en: 'cups, glasses, bowls', one: ['', 'いっぱい', 'にはい', 'さんばい', 'よんはい', 'ごはい', 'ろっぱい', 'ななはい', 'はっぱい', 'きゅうはい', 'じゅっぱい'], end: 'p', p: 'ぱい', nb: 'ばい', c: 'はい', q: 'なんばい' },
  hiki:  { k: '匹', en: 'small animals', one: ['', 'いっぴき', 'にひき', 'さんびき', 'よんひき', 'ごひき', 'ろっぴき', 'ななひき', 'はっぴき', 'きゅうひき', 'じゅっぴき'], end: 'p', p: 'ぴき', nb: 'びき', c: 'ひき', q: 'なんびき' },
  ko:    { k: '個', en: 'small objects', one: ['', 'いっこ', 'にこ', 'さんこ', 'よんこ', 'ごこ', 'ろっこ', 'ななこ', 'はっこ', 'きゅうこ', 'じゅっこ'], end: 'k', c: 'こ', q: 'なんこ' },
  satsu: { k: '冊', en: 'books', one: ['', 'いっさつ', 'にさつ', 'さんさつ', 'よんさつ', 'ごさつ', 'ろくさつ', 'ななさつ', 'はっさつ', 'きゅうさつ', 'じゅっさつ'], end: 's', c: 'さつ', q: 'なんさつ' },
  dai:   { k: '台', en: 'machines, cars', one: ['', 'いちだい', 'にだい', 'さんだい', 'よんだい', 'ごだい', 'ろくだい', 'ななだい', 'はちだい', 'きゅうだい', 'じゅうだい'], c: 'だい', q: 'なんだい' },
  kai:   { k: '回', en: 'times (how often)', one: ['', 'いっかい', 'にかい', 'さんかい', 'よんかい', 'ごかい', 'ろっかい', 'ななかい', 'はっかい', 'きゅうかい', 'じゅっかい'], end: 'k', c: 'かい', q: 'なんかい' },
  kaif:  { k: '階', en: 'floors', one: ['', 'いっかい', 'にかい', 'さんがい', 'よんかい', 'ごかい', 'ろっかい', 'ななかい', 'はっかい', 'きゅうかい', 'じゅっかい'], end: 'k', c: 'かい', q: 'なんがい' },
  haku:  { k: '泊', en: 'nights (hotel)', one: ['', 'いっぱく', 'にはく', 'さんぱく', 'よんぱく', 'ごはく', 'ろっぱく', 'ななはく', 'はっぱく', 'きゅうはく', 'じゅっぱく'], end: 'p', p: 'ぱく', nb: 'ぱく', c: 'はく', q: 'なんぱく' },
  sai:   { k: '歳', en: 'years old', one: ['', 'いっさい', 'にさい', 'さんさい', 'よんさい', 'ごさい', 'ろくさい', 'ななさい', 'はっさい', 'きゅうさい', 'じゅっさい'], end: 's', c: 'さい', q: 'なんさい', special: { 20: 'はたち' } },
  zen:   { k: '膳', en: 'pairs of chopsticks', one: ['', 'いちぜん', 'にぜん', 'さんぜん', 'よんぜん', 'ごぜん', 'ろくぜん', 'ななぜん', 'はちぜん', 'きゅうぜん', 'じゅうぜん'], c: 'ぜん', q: 'なんぜん' },
  bansen:{ k: '番線', en: 'platform (track) number', one: ['', 'いちばんせん', 'にばんせん', 'さんばんせん', 'よんばんせん', 'ごばんせん', 'ろくばんせん', 'ななばんせん', 'はちばんせん', 'きゅうばんせん', 'じゅうばんせん'], c: 'ばんせん', q: 'なんばんせん' },
  gousha:{ k: '号車', en: 'train car number', one: ['', 'いちごうしゃ', 'にごうしゃ', 'さんごうしゃ', 'よんごうしゃ', 'ごごうしゃ', 'ろくごうしゃ', 'ななごうしゃ', 'はちごうしゃ', 'きゅうごうしゃ', 'じゅうごうしゃ'], c: 'ごうしゃ', q: 'なんごうしゃ' },
  ban:   { k: '番', en: 'number (No. …)', one: ['', 'いちばん', 'にばん', 'さんばん', 'よんばん', 'ごばん', 'ろくばん', 'ななばん', 'はちばん', 'きゅうばん', 'じゅうばん'], c: 'ばん', q: 'なんばん' },
  fun:   { k: '分', en: 'minutes', one: ['', 'いっぷん', 'にふん', 'さんぷん', 'よんぷん', 'ごふん', 'ろっぷん', 'ななふん', 'はっぷん', 'きゅうふん', 'じゅっぷん'], end: 'p', p: 'ぷん', nb: 'ぷん', c: 'ふん', q: 'なんぷん' },
  jikan: { k: '時間', en: 'hours (how long)', one: ['', 'いちじかん', 'にじかん', 'さんじかん', 'よじかん', 'ごじかん', 'ろくじかん', 'ななじかん', 'はちじかん', 'くじかん', 'じゅうじかん'], c: 'じかん', q: 'なんじかん' },
  nen:   { k: '年', en: 'years', one: ['', 'いちねん', 'にねん', 'さんねん', 'よねん', 'ごねん', 'ろくねん', 'ななねん', 'はちねん', 'きゅうねん', 'じゅうねん'], c: 'ねん', q: 'なんねん' },
  shuukan: { k: '週間', en: 'weeks', one: ['', 'いっしゅうかん', 'にしゅうかん', 'さんしゅうかん', 'よんしゅうかん', 'ごしゅうかん', 'ろくしゅうかん', 'ななしゅうかん', 'はっしゅうかん', 'きゅうしゅうかん', 'じゅっしゅうかん'], end: 's', c: 'しゅうかん', q: 'なんしゅうかん' },
  kagetsu: { k: 'か月', en: 'months (how long)', one: ['', 'いっかげつ', 'にかげつ', 'さんかげつ', 'よんかげつ', 'ごかげつ', 'ろっかげつ', 'ななかげつ', 'はっかげつ', 'きゅうかげつ', 'じゅっかげつ'], end: 'k', c: 'かげつ', q: 'なんかげつ' },
  soku:  { k: '足', en: 'pairs of shoes or socks', one: ['', 'いっそく', 'にそく', 'さんぞく', 'よんそく', 'ごそく', 'ろくそく', 'ななそく', 'はっそく', 'きゅうそく', 'じゅっそく'], end: 's', c: 'そく', q: 'なんぞく' },
  chaku: { k: '着', en: 'pieces of clothing', one: ['', 'いっちゃく', 'にちゃく', 'さんちゃく', 'よんちゃく', 'ごちゃく', 'ろくちゃく', 'ななちゃく', 'はっちゃく', 'きゅうちゃく', 'じゅっちゃく'], end: 's', c: 'ちゃく', q: 'なんちゃく' },
};
export const COUNTERS = C;

/* n with a counter: count(3, 'hon') → さんぼん */
export function count(n, key) {
  const c = C[key]; if (!c) throw new Error('No counter ' + key);
  if (c.special && c.special[n]) return c.special[n];
  if (n >= 1 && n <= 10) return c.one[n];
  if (c.max && n > c.max) return null;
  const d = n % 10;
  if (d) return num(n - d) + (c.cmp || c.one)[d];
  const base = num(n);   // ends in じゅう / ひゃく(びゃく, ぴゃく) / せん(ぜん) / まん / おく
  if (c.end === 'p' || c.end === 'k' || c.end === 's') {
    const form = c.end === 'p' ? c.p : c.c;
    if (/じゅう$/.test(base)) return base.replace(/じゅう$/, 'じゅっ') + form;
    if (/[ひびぴ]ゃく$/.test(base)) return base.replace(/く$/, 'っ') + form;
    if (/ん$/.test(base)) return base + (c.end === 'p' ? c.nb : c.c);
  }
  return base + c.c;
}

/* clock times: time(14, 5) → じゅうよじごふん ; half past: time(8, 30, true) → はちじはん */
const HOURS = ['れいじ', 'いちじ', 'にじ', 'さんじ', 'よじ', 'ごじ', 'ろくじ', 'しちじ', 'はちじ', 'くじ', 'じゅうじ', 'じゅういちじ', 'じゅうにじ', 'じゅうさんじ', 'じゅうよじ', 'じゅうごじ', 'じゅうろくじ', 'じゅうしちじ', 'じゅうはちじ', 'じゅうくじ', 'にじゅうじ', 'にじゅういちじ', 'にじゅうにじ', 'にじゅうさんじ', 'にじゅうよじ'];
export const hour = (h) => HOURS[h];
export function time(h, m = 0, han = false) {
  if (!m) return HOURS[h];
  if (m === 30 && han) return HOURS[h] + 'はん';
  return HOURS[h] + count(m, 'fun');
}
/* 12-hour clock with ごぜん / ごご: time12(14, 5) → ごごにじごふん */
export function time12(h, m = 0, han = false) { const pm = h >= 12, hh = h % 12 || 12; return (pm ? 'ごご' : 'ごぜん') + time(hh === 12 && !pm ? 0 : hh, m, han).replace(/^れいじ/, 'れいじ'); }

const DAYS = ['', 'ついたち', 'ふつか', 'みっか', 'よっか', 'いつか', 'むいか', 'なのか', 'ようか', 'ここのか', 'とおか',
  'じゅういちにち', 'じゅうににち', 'じゅうさんにち', 'じゅうよっか', 'じゅうごにち', 'じゅうろくにち', 'じゅうしちにち', 'じゅうはちにち', 'じゅうくにち', 'はつか',
  'にじゅういちにち', 'にじゅうににち', 'にじゅうさんにち', 'にじゅうよっか', 'にじゅうごにち', 'にじゅうろくにち', 'にじゅうしちにち', 'にじゅうはちにち', 'にじゅうくにち', 'さんじゅうにち', 'さんじゅういちにち'];
const MONTHS = ['', 'いちがつ', 'にがつ', 'さんがつ', 'しがつ', 'ごがつ', 'ろくがつ', 'しちがつ', 'はちがつ', 'くがつ', 'じゅうがつ', 'じゅういちがつ', 'じゅうにがつ'];
export const WEEKDAYS = [['日', 'にちようび', 'Sunday'], ['月', 'げつようび', 'Monday'], ['火', 'かようび', 'Tuesday'], ['水', 'すいようび', 'Wednesday'], ['木', 'もくようび', 'Thursday'], ['金', 'きんようび', 'Friday'], ['土', 'どようび', 'Saturday']];
export const day = (d) => DAYS[d];
export const month = (m) => MONTHS[m];
export const date = (m, d) => MONTHS[m] + DAYS[d];
/* how many days (1日 as a length is いちにち, not ついたち) */
export const days = (n) => (n === 1 ? 'いちにち' : DAYS[n] || num(n) + 'にち');
export const year = (y) => count(y, 'nen');
export const yen = (n) => count(n, 'yen');

/* how a number is written on a price tag: 3500 → 3,500 */
export const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/* believable prices for listening drills: konbini snacks to hotel nights */
export function randomPrice(rnd = Math.random) {
  const bands = [[100, 1000, 10, [8, 0]], [100, 2000, 10, [0, 8]], [500, 5000, 10, [0]], [1000, 20000, 100, [0]], [3000, 60000, 100, [0]]];
  const [lo, hi, step] = bands[Math.floor(rnd() * bands.length)];
  let n = Math.round((lo + rnd() * (hi - lo)) / step) * step;
  if (rnd() < 0.35 && n > 200) n = n - (n % 100) + [80, 98, 50][Math.floor(rnd() * 3)];   // ¥298, ¥1,280 style
  return Math.max(10, n);
}
