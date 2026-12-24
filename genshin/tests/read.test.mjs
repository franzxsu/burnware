// Reading artifacts: node --test genshin/tests/read.test.mjs
// Lines of text -> artifact, a drawn card, and the real engine on one line in a free font. No pictures of the game in here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import vm from 'node:vm';
import { find, read, understand, same, stepsOf, CHECK } from '../js/artifacts/read.js';
import { mainShown, subShown } from '../js/artifacts/shown.js';

const json = (f) => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url))).list, sets = json('sets'), characters = json('characters');
const FLOWER = { stars: 5, name: "Golden Song's Variation", slot: 'Flower of Life', main: 'HP', value: '4,780', level: '+20', subs: ['CRIT Rate+3.9%', 'CRIT DMG+21.8%', 'ATK+5.8%', 'HP+9.9%'], set: 'Golden Troupe:', on: 'Equipped: Furina' };
const GOLD = { set: 'GoldenTroupe', slot: 'flower', stars: 5, level: 20, main: 'hp', subs: [{ key: 'critRate_', value: 3.9 }, { key: 'critDMG_', value: 21.8 }, { key: 'atk_', value: 5.8 }, { key: 'hp_', value: 9.9 }], lock: false, on: 'Furina' };

test('the numbers are the ones the game shows', () => {
  assert.equal(mainShown('hp', 5)[20], '4780'); assert.equal(mainShown('pyro_dmg_', 5)[20], '46.6'); assert.equal(mainShown('physical_dmg_', 5)[20], '58.3'); assert.equal(mainShown('eleMas', 5)[20], '187'); assert.equal(mainShown('critRate_', 5)[20], '31.1'); assert.equal(mainShown('atk_', 4).length, 17);
  assert.deepEqual([...subShown('critRate_', 5)].filter(([, n]) => n.includes(1)).map(([v]) => v), ['2.7', '3.1', '3.5', '3.9']); assert.deepEqual(subShown('critRate_', 5).get('7.8'), [2]); assert.ok(!subShown('critRate_', 5).has('4.0'));
});

test('clean lines give the artifact and a sure answer', () => {
  const r = understand(FLOWER, sets, characters);
  assert.deepEqual(r.artifact, GOLD); assert.ok(r.sure > .85, `sure ${r.sure}`); assert.ok(r.parts.subs.every((s) => s.sure > CHECK));
});

test('typical slips of the network are put right', () => {
  const r = understand({ ...FLOWER, name: 'Golden Sang’s Variatian', slot: 'Flawer of Life', value: '4,78o', level: '+2o', subs: ['CRIT RateH3.9%', 'CRIT DMG+2I.8%', 'ATKt5.8%', 'HP+9.9%'], set: 'Golden Troupe', on: 'Equipped: Furlna' }, sets, characters);
  assert.deepEqual(r.artifact, GOLD);
});

test('a number the game cannot show is not passed on as sure', () => {
  // three single rolls and 21.0 (three rolls) make six, but a +20 piece has eight or nine
  const r = understand({ ...FLOWER, subs: ['CRIT Rate+3.9%', 'CRIT DMG+21.0%', 'ATK+5.8%', 'HP+5.8%'] }, sets, characters);
  assert.ok(!r || r.sure < CHECK);
});

test('new pieces: three lines, or a fourth that waits in grey', () => {
  const base = { stars: 5, name: 'Magnificent Tsuba', slot: 'Flower of Life', main: 'HP', value: '717', level: '+0', set: 'Emblem of Severed Fate:' }, three = ['CRIT Rate+3.9%', 'DEF+16', 'ATK+5.8%'];
  const a = understand({ ...base, subs: three }, sets).artifact, b = understand({ ...base, subs: [...three, 'Elemental Mastery+16 (unactivated)'] }, sets).artifact;
  assert.equal(a.subs.length, 3); assert.equal(a.pending, undefined); assert.equal(b.subs.length, 3); assert.deepEqual(b.pending, { key: 'eleMas', value: 16 });
});

test('fewer stars, long set names over two lines, the count on the character page', () => {
  const r = understand({ stars: 4, name: 'Guardian’s Clock', slot: 'Sands of Eon', main: 'Energy Recharge', value: '7.0%', level: '+0', subs: ['HP+4.7%', 'CRIT Rate+3.1%'], set: "Defender's Will:(2)" }, sets);
  assert.equal(r.artifact.set, 'DefendersWill'); assert.equal(r.artifact.main, 'enerRech_'); assert.equal(r.artifact.stars, 4);
  const p = sets.NighttimeWhispersInTheEchoingWoods.pieces.plume.split(' '), n = understand({ stars: 5, name2: p.slice(0, -1).join(' '), name: p.at(-1), slot: 'Plume of Death', main: 'ATK', value: '311', level: '+20', subs: ['CRIT Rate+3.9%', 'CRIT DMG+21.8%', 'ATK+5.8%', 'HP+9.9%'], set: 'Nighttime Whispers in the' }, sets);
  assert.equal(n.artifact.set, 'NighttimeWhispersInTheEchoingWoods'); assert.equal(n.artifact.slot, 'plume');
});

test('a weapon is not an artifact', () => assert.equal(understand({ stars: 5, name: 'Favonius Sword', slot: 'Sword', main: 'Base ATK', value: '454', level: 'Lv. 90', subs: ['Refinement Rank 1', 'Windfall'], set: null }, sets)?.sure > .01, false));

test('same: a repeat, one slip, and another piece', () => {
  const slip = structuredClone(GOLD); slip.subs[2].value = 5.3; const other = structuredClone(slip); other.subs[0].value = 3.5; const up = { ...GOLD, level: 16 };
  assert.ok(same(GOLD, structuredClone(GOLD))); assert.ok(same({ artifact: GOLD }, slip)); assert.ok(!same(GOLD, other)); assert.ok(!same(GOLD, up)); assert.ok(!same(null, GOLD));
});

/** A card of coloured rectangles, bars instead of words. k = pixels per game pixel. */
function drawn(w, h, X, Y, k, ground = [40, 60, 70]) {
  const d = new Uint8ClampedArray(w * h * 4).fill(255), box = (x0, y0, x1, y1, [r, g, b]) => { for (let y = Math.max(0, Math.round(Y + y0 * k)); y < Math.min(h, Math.round(Y + y1 * k)); y++) for (let x = Math.max(0, Math.round(X + x0 * k)); x < Math.min(w, Math.round(X + x1 * k)); x++) { const i = (y * w + x) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; } };
  const words = (x, base, cap, n, c) => { for (let i = 0; i < n; i++) box(x + i * 14, base - cap, x + i * 14 + 6, base, c); }, white = [255, 255, 255], ink = [73, 83, 102];
  for (let i = 0; i < w * h; i++) d.set(ground, i * 4);
  box(0, 0, 491, 58, [188, 105, 50]); box(0, 58, 491, 284, [125, 95, 85]); box(0, 284, 491, 840, [236, 229, 216]);
  words(29.5, 39.5, 24, 20, white); words(29.5, 90.5, 15.6, 12, white); words(29.5, 172.5, 15.7, 4, [190, 172, 166]); words(29, 218, 31, 5, white);
  for (let s = 0; s < 5; s++) box(33 + s * 33.6, 243, 50 + s * 33.6, 262, [255, 204, 50]);
  box(29.5, 309.5, 86, 337, [57, 67, 79]); words(35, 332.5, 17.8, 3, white); box(368, 302, 409, 343, [74, 83, 103]); box(378, 315, 399, 335, [255, 138, 117]);
  for (let i = 0; i < 4; i++) words(53, 383.8 + i * 38.6, 17.8, 12, ink); words(29.5, 538.2, 17.8, 14, [91, 177, 85]);
  box(0, 782.5, 491, 840, [255, 231, 187]); words(82, 819.5, 17.8, 14, ink);
  return d;
}

test('find: a drawn card at any place and size, nothing in an empty picture', () => {
  for (const [w, h, X, Y, k] of [[1920, 1080, 1308, 120, 1], [1280, 720, 872, 80, 2 / 3], [2560, 1440, 400, 90, 4 / 3], [900, 700, 300, 20, .6], [495, 845, 2, 2, 1]]) {
    const { box, scale } = find(drawn(w, h, X, Y, k), w, h) ?? {};
    assert.ok(box, `${w}x${h}: nothing found`); assert.ok(Math.abs(scale / k - 1) < .012, `scale ${scale} for ${k}`); assert.ok(Math.abs(box.x0 - X) < 3 && Math.abs(box.y0 - Y) < 4 && Math.abs(box.x1 - X - 491 * k) < 3, JSON.stringify(box));
  }
  assert.equal(find(new Uint8ClampedArray(640 * 360 * 4).fill(236), 640, 360), null);
});

test('read: cuts the lines, asks for them in one go and puts them together', async () => {
  const w = 1920, h = 1080, lines = [FLOWER.name, FLOWER.slot, FLOWER.main, FLOWER.value, FLOWER.level, FLOWER.set, FLOWER.on, ...FLOWER.subs], calls = [];
  const r = await read(drawn(w, h, 1308, 120, 1), w, h, async (strips) => { calls.push(strips); assert.ok(strips.every((s) => s.h === 36 && s.data.length === s.w * 36)); return strips.map((_, i) => stepsOf(lines[i])); }, sets, characters);
  assert.equal(calls[0].length, lines.length); assert.deepEqual(r.artifact, { ...GOLD, lock: true }); assert.equal(calls.length, 1);
  assert.ok(r.parts.subs[1].box.y0 > r.parts.subs[0].box.y0 && r.parts.set.box.x1 > r.parts.set.box.x0);
  assert.equal(await read(new Uint8ClampedArray(640 * 360 * 4), 640, 360, () => assert.fail('nothing to read'), sets), null);
});

// "CRIT DMG+21.8%" in DejaVu, 36 pixels high, packed
const WIDE = 247, STRIP = 'eNrtl0uCxCAIRD1SXb7O5+Tjp0BMOulezEIWM5OMAZ4gYM5LlixZsmTJkiVL/rcQSAkAuT2kLsD5//ackayg6dCvaN+1NeVrqtlmN/asrNEFMHY7Q5KF+1N3A6Hq4smxtOrl+b66WF5lwBgGnDv7ZxS3LObwtPMS8nJ0za+g2+7+FuLmrrp+g1A7FE6xlfsBdvOhx9sEm4NZKjYkO7b/IHtHEEVbIoXDLJomhsFWJbTY+RabIbboPJ0sUMntI/qXU2y3mlvmBtgsm1sMsGKfkZ9keDfqsLsBm4jx6eprutLtgLW1FGxrljPs0OAFdj5/K/Y8xdPM/7fYuR2/7WcDhP4dmP0C2yW5YMcpfqUjSvIX2HXxHtI0buhvsEs5rkW5n+042DldYLOH5CF2C+a2rGrZy0LSDf0cm0MbRLxGonRWck56RLrJGH6NXd4fDlxiYzIRfGJdok3t20fKwzX+O/t98QvsmuQlVkdBDbB7H55i07p9X9KytgjTw+/Ptim2X5ztApuo2LZtXmPTGQus90HC+MnzjJ2n69NKTjdpPMRmw0bSYAyVnEbbcLbhM/QOW3XVWQgu3HTzoplNuo73fbs+wmCr2UtsorXQx9gswQuwzcL74fQzbJ3SLjoi7rEpRTWcK897T5jkrHseYZsg4Sfjis7kMKcznMkvsKmnPbKuQ6kzUFp2fLb1BlZ3FmMqPsC2NzAMfYODWVOoX2H7G5gL4ljJ9eJLd7ludyZbXeH9uL5vY2Dw921Ox5URG7bUE3rDNvsnB2Hs20uWLFmyZMmSJf9V/gAYOeYX';

test('the real engine reads a line (worker.js with its files)', async () => {
  const dir = new URL('../lib/tesseract/', import.meta.url), out = [], wait = []; let api;
  const box = vm.createContext({ console, URL, TextEncoder, TextDecoder, WebAssembly, performance, setTimeout, self: { location: { href: dir.href } }, WorkerGlobalScope: 1, fetch: async (f) => new Response(readFileSync(new URL(f, dir))), importScripts: (f) => vm.runInContext(readFileSync(new URL(f, dir), 'utf8'), box), postMessage: (m) => { if (m.part == null) wait.shift()?.(m); else out.push(m.part); } });
  vm.runInContext(readFileSync(new URL('worker.js', dir), 'utf8'), box); const ask = (m) => new Promise((ok) => { wait.push(ok); box.onmessage({ data: { id: 1, ...m } }); });
  assert.equal((await ask({ start: true })).wrong, undefined); assert.equal(out.at(-1), 1);
  const strip = { data: new Uint8Array(inflateSync(Buffer.from(STRIP, 'base64'))), w: WIDE, h: 36 }, { out: [steps] } = await ask({ strips: [strip] });
  assert.ok(steps.length > 20);
  const r = understand({ ...FLOWER, subs: [FLOWER.subs[0], [JSON.parse(JSON.stringify(steps))], ...FLOWER.subs.slice(2)] }, sets, characters);
  assert.deepEqual(r.artifact.subs[1], { key: 'critDMG_', value: 21.8 }); assert.ok(r.parts.subs[1].sure > CHECK);
});
