import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkLegality } from '../js/logic.js';
import { L, layout, synthLevel } from './helpers.mjs';

const types = (v) => [...new Set(v.map((x) => x.type))].sort();

test('meshing gears are legal (L1 s1 = 16 teeth)', () => {
  assert.deepEqual(checkLegality(L.L1, layout(L.L1, { s1: ['gear_z16'] })), []);
});

test('gears that do not reach each other are legal (L1 s1 = 8 teeth)', () => {
  assert.deepEqual(checkLegality(L.L1, layout(L.L1, { s1: ['gear_z8'] })), []);
});

test('tooth tips colliding is illegal (L1 s1 = 24 teeth also hits the shafts)', () => {
  const v = checkLegality(L.L1, layout(L.L1, { s1: ['gear_z24'] }));
  assert.deepEqual(types(v), ['shaft', 'teeth']);
});

test('tooth collision without shaft contact (L2 p0 24 / o0 16)', () => {
  const v = checkLegality(L.L2, layout(L.L2, { p0: ['gear_z24'], o0: ['gear_z16'] }));
  assert.deepEqual(types(v), ['teeth']);
});

test('swept circle collision (L5 l0 = long crank hits the power gear)', () => {
  const v = checkLegality(L.L5, layout(L.L5, { l0: ['crank_l', 0] }));
  assert.deepEqual(types(v), ['sweep']);
});

test('part touching another shaft (synthetic)', () => {
  const lv = synthLevel({ shafts: { P: [0, 0], A: [2, 0] }, slots: [{ id: 'a', shaft: 'A', layer: 0 }] });
  // 12 teeth: R = 1.75, 1.75 + 0.15 + 0.05 = 1.95 < 2 -> clear
  assert.deepEqual(checkLegality(lv, layout(lv, { a: ['gear_z12'] })), []);
  // 16 teeth: R = 2.25 > 2 -> hits shaft P
  const v = checkLegality(lv, layout(lv, { a: ['gear_z16'] }));
  assert.deepEqual(v.map((x) => [x.type, x.shaft]), [['shaft', 'P']]);
});

test('occupied slot (same shaft, same layer)', () => {
  const lv = synthLevel({ shafts: { P: [0, 0] }, fixed: [{ part: 'gear_z8', shaft: 'P', layer: 0 }], slots: [{ id: 'p', shaft: 'P', layer: 0 }] });
  assert.deepEqual(types(checkLegality(lv, layout(lv, { p: ['gear_z8'] }))), ['occupied']);
});

test('non-cam part on the follower layer of the cam shaft pushes the follower (L6 c1 = gear)', () => {
  const v = checkLegality(L.L6, layout(L.L6, { p0: ['gear_z8'], c0: ['gear_z16'], c1: ['gear_z12'] }));
  assert.deepEqual(types(v), ['follower']);
});

test('cam with lift above the follower travel is illegal (overlift)', () => {
  const lv = synthLevel({
    shafts: { P: [0, 0], C: [3, 0] },
    slots: [{ id: 'c1', shaft: 'C', layer: 1 }],
    drivens: [{ type: 'follower', id: 'stem', shaft: 'C', layer: 1, axisDeg: 90, d0: 1.0, travel: 0.9 }],
    extraParts: { cam_big: { name: 'big', kind: 'cam', profile: 'egg', rb: 1.0, h: 1.0 } },
  });
  assert.deepEqual(types(checkLegality(lv, layout(lv, { c1: ['cam_big', 0] }))), ['overlift']);
  assert.deepEqual(checkLegality(lv, layout(lv, { c1: ['cam_egg', 0] })), []);
});

test('part on another shaft too close to the follower segment', () => {
  const lv = synthLevel({
    shafts: { P: [0, 0], C: [3, 0], X: [4.5, 2.5] },
    slots: [{ id: 'x1', shaft: 'X', layer: 1 }],
    drivens: [{ type: 'follower', id: 'stem', shaft: 'C', layer: 1, axisDeg: 90, d0: 1.0, travel: 0.9 }],
  });
  // X is 1.5 from the follower segment (x = 3, y 1..2.9); a 12-tooth gear (R 1.75) reaches it
  const v = checkLegality(lv, layout(lv, { x1: ['gear_z12'] }));
  assert.deepEqual(types(v), ['follower']);
  // an 8-tooth gear (R 1.25 + 0.1 < 1.5) does not
  assert.deepEqual(checkLegality(lv, layout(lv, { x1: ['gear_z8'] })), []);
});

test('parts on different layers never collide (L7 solution)', () => {
  const v = checkLegality(L.L7, layout(L.L7, { a0: ['gear_z16'], a1: ['gear_z8'], s1: ['gear_z16'], s2: ['gear_z16'], m2: ['gear_z8'] }));
  assert.deepEqual(v, []);
});

test('onlyIndex limits the report to one candidate', () => {
  const placed = layout(L.L2, { p0: ['gear_z24'], o0: ['gear_z16'] });
  const idx = placed.findIndex((p) => p.slot === 'o0');
  const v = checkLegality(L.L2, placed, idx);
  assert.ok(v.length > 0 && v.every((x) => x.a === idx || x.b === idx));
});
