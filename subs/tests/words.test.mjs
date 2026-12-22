import test from 'node:test';
import assert from 'node:assert/strict';
import { ago, calm, clock, day, long, piece } from '../js/titles.js';

test('shouting becomes talking', () => {
  for (const [a, b] of [
    ['I CAN’T BELIEVE THEY DID THIS…', 'I can’t believe they did this…'], ['I SPENT 24 HOURS IN TOKYO!!!', 'I spent 24 hours in Tokyo!'], ['RTX 5090 vs RX 9070 XT - WHICH ONE SHOULD YOU BUY?', 'RTX 5090 vs RX 9070 XT - which one should you buy?'],
    ['I tried the CHEAPEST hotel in TOKYO', 'I tried the cheapest hotel in Tokyo'], ['I Tried The CHEAPEST Hotel In Tokyo', 'I Tried The Cheapest Hotel In Tokyo'], ['GRABE ANG SARAP! 😱🔥', 'Grabe Ang Sarap!'], ['NASA’S NEW ROCKET EXPLODED', 'NASA’s new rocket exploded'],
    ['THE GPUS ARE BACK', 'The GPUs are back'], ['GTA VI: EVERYTHING WE KNOW', 'GTA VI: Everything we know'], ['I\'M QUITTING MY JOB', 'I\'m quitting my job'], ['THE US IS IN TROUBLE', 'The US is in trouble'], ['A.I. IS TAKING OVER', 'A.I. is taking over'], ['EP. 12: THE RETURN', 'Ep. 12: The return'],
  ]) assert.equal(calm(a), b);
});
test('titles that are fine stay as they are', () => { for (const t of ['You Will Only Like Half of This Video', 'AI Just Crossed the Terrifying Line - Now What?', 'CSS you can delete in 2026', '東京で一番安いホテル', 'iPhone 18 Pro Max', 'Linus', '😱😱😱', 'USB-C, HDMI and OLED', 'I ate at McDONALD\'S', '™ and ® stay']) assert.equal(calm(t), t); });
test('nothing in a title can break it', () => { for (const t of ['', ' ', '!!!', 'A', '🇯🇵', 'ß STRASSE GROSSE', '\u0301\u0301', 'İSTANBUL ÇOK GÜZEL']) assert.equal(typeof calm(t), 'string'); });
test('lengths and pieces', () => {
  assert.deepEqual([72, 3723, 0, 59.6].map(clock), ['1:12', '1:02:03', '0:00', '1:00']); assert.deepEqual([45, 660, 4948, 3600].map(long), ['45 sec', '11 min', '1 h 22 min', '1 h']);
  assert.deepEqual([[72, 'sponsor ad'], [8.2, 'intro'], [11, 'intro'], [18, 'intro'], [12, 'intro'], [80, 'ad'], [0.9, 'intro']].map(([s, w]) => piece(s, w)), ['a 1:12 sponsor ad', 'an 8-second intro', 'an 11-second intro', 'an 18-second intro', 'a 12-second intro', 'a 1:20 ad', 'a 1-second intro']);
});
test('days', () => {
  const now = new Date(2026, 11, 22, 10, 30).getTime(), at = (d, h = 9) => new Date(2026, 11, d, h).getTime();
  assert.deepEqual([at(22, 1), at(21, 23), at(19), at(15), at(14)].map((t) => day(t, now)), ['Today', 'Yesterday', 'Saturday', '15 December', '14 December']); assert.equal(day(new Date(2025, 2, 3).getTime(), now), '3 March 2025'); assert.equal(day(now + 3600e3, now), 'Today');
  assert.deepEqual([now - 1000, now - 600e3, now - 7200e3, now - 30 * 3600e3, now - 80 * 3600e3].map((t) => ago(t, now)), ['just now', '10 min ago', '2 h ago', 'yesterday', '3 days ago']);
});
