// node --test genshin/tests/bag.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { together, put, wear } from '../js/artifacts/bag.js';

const a = (id, more = {}) => ({ id, set: 'GoldenTroupe', slot: 'sands', stars: 5, level: 0, main: 'hp_', subs: [{ key: 'critRate_', value: 3.5 }, { key: 'atk', value: 16 }, { key: 'def', value: 19 }], lock: false, on: '', ...more });

test('both copies of the list become one', () => {
  const mine = { list: [a('1'), a('2'), a('3')], copied: ['1', '2', '3'], full: true };
  // the import put 1 on Furina, removed 2 and brought 4
  const out = together(mine, [a('1', { on: 'Furina', level: 20 }), a('3'), a('4')]); assert.deepEqual(out.map((x) => x.id).sort(), ['1', '3', '4']); assert.equal(out.find((x) => x.id === '1').on, 'Furina'); assert.equal(out.find((x) => x.id === '1').level, 20);
  // no room for a full copy: nothing is lost only because it is missing there
  assert.deepEqual(together({ list: [a('1'), a('2')], copied: [], full: false }, [a('1', { on: 'Furina' })]).map((x) => [x.id, x.on]), [['1', 'Furina'], ['2', '']]);
  assert.deepEqual(together({ list: [], copied: [], full: false }, [a('9')]).map((x) => x.id), ['9']); assert.deepEqual(together(mine, []), []);
});

test('put: a new piece, the same again, and the same levelled up', () => {
  const list = []; const { how, piece } = put(list, a('', { pending: { key: 'enerRech_', value: 5.2 } })); assert.equal(how, 'new'); assert.match(piece.id, /^\w{6}$/); piece.on = 'Furina'; piece.lock = true;
  assert.equal(put(list, a('', { pending: { key: 'enerRech_', value: 5.2 } })).how, 'known'); assert.equal(list.length, 1);
  const up = put(list, a('', { level: 4, subs: [...a('').subs, { key: 'enerRech_', value: 5.2 }] })); assert.equal(up.how, 'levelled'); assert.equal(list.length, 1); assert.deepEqual([up.piece.on, up.piece.lock, up.piece.level, up.piece.pending], ['Furina', true, 4, undefined]);
  assert.equal(put(list, a('', { main: 'atk_' })).how, 'new'); assert.equal(list.length, 2); assert.notEqual(list[0].id, list[1].id);
});

test('wear: only one piece per slot', () => {
  const list = [a('1', { on: 'Furina' }), a('2'), a('3', { on: 'Furina', slot: 'goblet' })]; wear(list, list[1], 'Furina'); assert.deepEqual(list.map((x) => x.on), ['', 'Furina', 'Furina']); wear(list, list[1], ''); assert.deepEqual(list.map((x) => x.on), ['', '', 'Furina']);
});
