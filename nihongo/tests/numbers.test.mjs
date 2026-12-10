/* node tests/numbers.test.mjs — every reading here was checked by hand against standard usage */
import { num, count, time, time12, date, days, year, yen, fmt } from '../js/lib/numbers.js';
const cases = [
  [num(0), 'ゼロ'], [num(1), 'いち'], [num(4), 'よん'], [num(7), 'なな'], [num(9), 'きゅう'], [num(10), 'じゅう'], [num(14), 'じゅうよん'],
  [num(100), 'ひゃく'], [num(300), 'さんびゃく'], [num(600), 'ろっぴゃく'], [num(800), 'はっぴゃく'], [num(1000), 'せん'], [num(3000), 'さんぜん'], [num(8000), 'はっせん'],
  [num(3500), 'さんぜんごひゃく'], [num(1280), 'せんにひゃくはちじゅう'], [num(10000), 'いちまん'], [num(10800), 'いちまんはっぴゃく'], [num(100000), 'じゅうまん'],
  [num(1000000), 'ひゃくまん'], [num(10000000), 'いっせんまん'], [num(15000000), 'せんごひゃくまん'], [num(123456), 'じゅうにまんさんぜんよんひゃくごじゅうろく'],
  [yen(4), 'よえん'], [yen(9), 'きゅうえん'], [yen(108), 'ひゃくはちえん'], [yen(104), 'ひゃくよえん'], [yen(3500), 'さんぜんごひゃくえん'], [yen(298), 'にひゃくきゅうじゅうはちえん'], [yen(2024), 'にせんにじゅうよえん'],
  [count(1, 'hon'), 'いっぽん'], [count(3, 'hon'), 'さんぼん'], [count(4, 'hon'), 'よんほん'], [count(6, 'hon'), 'ろっぽん'], [count(8, 'hon'), 'はっぽん'], [count(10, 'hon'), 'じゅっぽん'],
  [count(11, 'hon'), 'じゅういっぽん'], [count(13, 'hon'), 'じゅうさんぼん'], [count(20, 'hon'), 'にじゅっぽん'], [count(100, 'hon'), 'ひゃっぽん'], [count(300, 'hon'), 'さんびゃっぽん'], [count(1000, 'hon'), 'せんぼん'],
  [count(3, 'hai'), 'さんばい'], [count(1, 'hai'), 'いっぱい'], [count(6, 'hiki'), 'ろっぴき'], [count(3, 'hiki'), 'さんびき'],
  [count(1, 'nin'), 'ひとり'], [count(2, 'nin'), 'ふたり'], [count(4, 'nin'), 'よにん'], [count(11, 'nin'), 'じゅういちにん'], [count(12, 'nin'), 'じゅうににん'], [count(14, 'nin'), 'じゅうよにん'], [count(20, 'nin'), 'にじゅうにん'],
  [count(1, 'tsu'), 'ひとつ'], [count(4, 'tsu'), 'よっつ'], [count(10, 'tsu'), 'とお'], [count(11, 'tsu'), null],
  [count(1, 'ko'), 'いっこ'], [count(10, 'ko'), 'じゅっこ'], [count(20, 'ko'), 'にじゅっこ'], [count(6, 'ko'), 'ろっこ'],
  [count(3, 'kaif'), 'さんがい'], [count(3, 'kai'), 'さんかい'], [count(1, 'kaif'), 'いっかい'], [count(10, 'kaif'), 'じゅっかい'],
  [count(1, 'haku'), 'いっぱく'], [count(2, 'haku'), 'にはく'], [count(3, 'haku'), 'さんぱく'], [count(4, 'haku'), 'よんぱく'], [count(6, 'haku'), 'ろっぱく'],
  [count(1, 'fun'), 'いっぷん'], [count(3, 'fun'), 'さんぷん'], [count(4, 'fun'), 'よんぷん'], [count(5, 'fun'), 'ごふん'], [count(10, 'fun'), 'じゅっぷん'], [count(15, 'fun'), 'じゅうごふん'], [count(20, 'fun'), 'にじゅっぷん'], [count(45, 'fun'), 'よんじゅうごふん'], [count(33, 'fun'), 'さんじゅうさんぷん'],
  [count(20, 'sai'), 'はたち'], [count(1, 'sai'), 'いっさい'], [count(8, 'sai'), 'はっさい'], [count(30, 'sai'), 'さんじゅっさい'], [count(21, 'sai'), 'にじゅういっさい'],
  [count(4, 'bansen'), 'よんばんせん'], [count(9, 'gousha'), 'きゅうごうしゃ'], [count(2, 'zen'), 'にぜん'], [count(3, 'zen'), 'さんぜん'],
  [count(1, 'shuukan'), 'いっしゅうかん'], [count(10, 'shuukan'), 'じゅっしゅうかん'], [count(6, 'kagetsu'), 'ろっかげつ'], [count(3, 'soku'), 'さんぞく'], [count(1, 'chaku'), 'いっちゃく'],
  [count(4, 'jikan'), 'よじかん'], [count(9, 'jikan'), 'くじかん'], [count(14, 'jikan'), 'じゅうよじかん'],
  [time(4), 'よじ'], [time(7), 'しちじ'], [time(9), 'くじ'], [time(14, 5), 'じゅうよじごふん'], [time(8, 30, true), 'はちじはん'], [time(10, 10), 'じゅうじじゅっぷん'], [time(19, 46), 'じゅうくじよんじゅうろっぷん'],
  [time12(14, 5), 'ごごにじごふん'], [time12(9, 0), 'ごぜんくじ'], [time12(12, 0), 'ごごじゅうにじ'], [time12(0, 30, true), 'ごぜんれいじはん'],
  [date(1, 1), 'いちがつついたち'], [date(4, 4), 'しがつよっか'], [date(7, 7), 'しちがつなのか'], [date(9, 9), 'くがつここのか'], [date(12, 24), 'じゅうにがつにじゅうよっか'], [date(12, 20), 'じゅうにがつはつか'], [date(12, 31), 'じゅうにがつさんじゅういちにち'], [date(1, 14), 'いちがつじゅうよっか'], [date(1, 19), 'いちがつじゅうくにち'],
  [days(1), 'いちにち'], [days(3), 'みっか'], [year(2026), 'にせんにじゅうろくねん'], [year(2027), 'にせんにじゅうななねん'], [year(2024), 'にせんにじゅうよねん'],
  [fmt(3500), '3,500'], [fmt(1234567), '1,234,567'],
];
let bad = 0;
cases.forEach(([got, want], i) => { if (got !== want) { bad++; console.log('FAIL', i, JSON.stringify(got), '≠', want); } });
console.log(`${cases.length - bad}/${cases.length} number readings correct`);
process.exit(bad ? 1 : 0);
