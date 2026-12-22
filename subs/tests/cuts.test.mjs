import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, KINDS, at, cutTime, plan } from '../js/cuts.js';

const x = { s: [[100, 160, 'sponsor', 0, 600], [0, 8.2, 'intro', 0, 600], [158, 180, 'selfpromo', 0, 600], [300, 310, 'filler', 0, 600], [400, 405, 'sponsor', 1, 600], [590, 601, 'outro', 0, 600]] };
test('parts are put in order and joined when they touch', () => {
  const p = plan(x, DEFAULTS, 600); assert.deepEqual(p.map((c) => [c.a, c.b, c.kinds.join('+'), c.mute]), [[0, 8.2, 'intro', false], [100, 180, 'sponsor+selfpromo', false], [400, 405, 'sponsor', true], [590, 600, 'outro', false]]);
  assert.equal(Math.round(cutTime(p) * 10) / 10, 98.2);
});
test('only what is switched on is cut', () => { assert.equal(plan(x, {}, 600).length, 0); assert.deepEqual(plan(x, { filler: true }, 600).map((c) => c.a), [300]); assert.deepEqual(plan(null, DEFAULTS), []); });
test('parts for an older cut of the video are not used', () => { assert.equal(plan(x, DEFAULTS, 580).length, 0); assert.equal(plan(x, DEFAULTS, 602).length, 4); assert.equal(plan(x, DEFAULTS, 0).length, 4); assert.equal(plan({ s: [[10, 20, 'sponsor']] }, DEFAULTS, 580).length, 1); });
test('what to do at a moment', () => {
  const p = plan(x, DEFAULTS, 600); assert.equal(at(p, 0).skip, p[0]); assert.deepEqual([at(p, 50).skip, at(p, 50).next, at(p, 50, 2).next], [undefined, 50, 25]); assert.equal(at(p, 170).skip, p[1]); assert.equal(at(p, 179.9).skip, undefined, 'the last moment is not worth a jump');
  assert.equal(at(p, 402).mute, true); assert.equal(at(p, 402).skip, undefined); p[1].off = true; assert.equal(at(p, 120).skip, undefined, 'somebody wanted to see it'); assert.equal(at(p, 595).skip, p[3]); p[3].off = true; assert.equal(at(p, 595).next, Infinity);
});
test('every kind has a name', () => assert.deepEqual(Object.keys(KINDS).sort(), Object.keys(DEFAULTS).sort()));
