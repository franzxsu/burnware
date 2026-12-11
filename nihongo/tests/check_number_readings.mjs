/* Checks every reading written over a number in the lessons (e.g. {758円|ななひゃくごじゅうはちえん})
   against js/lib/numbers.js. Usage: node tests/check_number_readings.mjs pairs.json */
import { readFileSync } from 'fs';
import { num, count, yen, time, hour, date, day, days, month } from '../js/lib/numbers.js';
const pairs = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const SPECIAL = { '110番': ['ひゃくとおばん'], '8階': ['はちかい', 'はっかい'] };
const rules = [
  [/^(\d+)円$/, m => [yen(+m[1])]],
  [/^(\d+)時(\d+)分$/, m => [time(+m[1], +m[2])]],
  [/^(\d+)時半$/, m => [time(+m[1], 30, true)]],
  [/^(\d+)時$/, m => [hour(+m[1])]],
  [/^(\d+)分$/, m => [count(+m[1], 'fun')]],
  [/^(\d+)月(\d+)日$/, m => [date(+m[1], +m[2])]],
  [/^(\d+)月$/, m => [month(+m[1])]],
  [/^(\d+)日間$/, m => [days(+m[1]) + 'かん']],
  [/^(\d+)日$/, m => [day(+m[1]), days(+m[1])]],
  [/^(\d+)番線$/, m => [count(+m[1], 'bansen')]],
  [/^(\d+)番$/, m => [count(+m[1], 'ban')]],
  [/^(\d+)人$/, m => [count(+m[1], 'nin')]],
  [/^(\d+)名様$/, m => [count(+m[1], 'mei') + 'さま']],
  [/^(\d+)名$/, m => [count(+m[1], 'mei')]],
  [/^(\d+)泊(\d+)日$/, m => [count(+m[1], 'haku') + days(+m[2]), (count(+m[1], 'haku').replace(/ぱく$/, 'はく')) + days(+m[2])]],
  [/^(\d+)泊$/, m => [count(+m[1], 'haku')]],
  [/^(\d+)枚$/, m => [count(+m[1], 'mai')]],
  [/^(\d+)回$/, m => [count(+m[1], 'kai')]],
  [/^(\d+)時間$/, m => [count(+m[1], 'jikan')]],
  [/^(\d+)週間$/, m => [count(+m[1], 'shuukan')]],
  [/^(\d+)個$/, m => [count(+m[1], 'ko')]],
  [/^(\d+)年$/, m => [count(+m[1], 'nen')]],
  [/^地下(\d+)階$/, m => ['ちか' + count(+m[1], 'kaif')]],
  [/^(\d+)階$/, m => [count(+m[1], 'kaif')]],
  [/^(\d+)つ$/, m => [count(+m[1], 'tsu')]],
  [/^(\d+)度$/, m => [num(+m[1]) + 'ど']],
  [/^(\d+)号室$/, m => [num(+m[1]) + 'ごうしつ']],
  [/^(\d+)割引$/, m => [num(+m[1]) + 'わりびき']],
  [/^(\d+)$/, m => [num(+m[1])]],
];
let bad = 0, seen = new Set();
for (const [surf, reading] of pairs) {
  const key = surf + '|' + reading; if (seen.has(key)) continue; seen.add(key);
  let want = SPECIAL[surf];
  if (!want) for (const [re, f] of rules) { const m = re.exec(surf); if (m) { want = f(m); break; } }
  if (!want) { console.log('NO RULE  ', surf, reading); bad++; continue; }
  if (!want.includes(reading)) { console.log('MISMATCH ', surf, reading, '→ expected', want.join(' / ')); bad++; }
}
console.log(`${seen.size - bad}/${seen.size} distinct number readings match numbers.js`);
process.exit(bad ? 1 : 0);
