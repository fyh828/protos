import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, gaitKind } from '../js/logic.js';
import { L, layout } from './helpers.mjs';

const cat = (lv, map) => evaluate(lv, layout(lv, map)).category;

test('L1 table: 16 success, 8 idle', () => {
  assert.equal(cat(L.L1, { s1: ['gear_z16'] }), 'success');
  assert.equal(cat(L.L1, { s1: ['gear_z8'] }), 'idle');
});

test('L2 table: 24/8 success, 8/24 and 16/16 run wrong, 16/8 idle', () => {
  assert.equal(cat(L.L2, { p0: ['gear_z24'], o0: ['gear_z8'] }), 'success');
  assert.equal(cat(L.L2, { p0: ['gear_z8'], o0: ['gear_z24'] }), 'runsWrong');
  assert.equal(cat(L.L2, { p0: ['gear_z16'], o0: ['gear_z16'] }), 'runsWrong');
  assert.equal(cat(L.L2, { p0: ['gear_z16'], o0: ['gear_z8'] }), 'idle');
});

test('L3 table: far path success, near path wrong direction, both jam, s2 only idles', () => {
  assert.equal(cat(L.L3, { s2: ['gear_z12'], s3: ['gear_z12'] }), 'success');
  const near = evaluate(L.L3, layout(L.L3, { s1: ['gear_z8'] }));
  assert.equal(near.category, 'runsWrong');
  assert.ok(near.omega.O < 0); // clockwise = same as the crank
  assert.equal(cat(L.L3, { s1: ['gear_z8'], s2: ['gear_z12'], s3: ['gear_z12'] }), 'jam');
  assert.equal(cat(L.L3, { s2: ['gear_z12'] }), 'runsWrong'); // s2 spins, dial still
});

test('L4 table: medium crank any rotation success, short crank wrong, gear idle', () => {
  for (const r of [0, 90, 180, 270]) assert.equal(cat(L.L4, { k0: ['crank_m', r] }), 'success');
  assert.equal(cat(L.L4, { k0: ['crank_s', 0] }), 'runsWrong');
  assert.equal(cat(L.L4, { k0: ['gear_z12'] }), 'idle');
});

test('L5 gaits', () => {
  const ev = (map) => evaluate(L.L5, layout(L.L5, map));
  const kind = (map) => gaitKind(ev(map).traces, ['legL', 'legR']);
  const base = { l0: ['gear_z16'] };
  assert.equal(ev({ ...base, l1: ['crank_m', 0], l2: ['crank_m', 180] }).category, 'success');
  assert.equal(ev({ ...base, l1: ['crank_m', 90], l2: ['crank_m', 270] }).category, 'success');
  assert.equal(kind({ ...base, l1: ['crank_m', 0], l2: ['crank_m', 180] }), 'walk');
  assert.equal(kind({ ...base, l1: ['crank_m', 0], l2: ['crank_m', 0] }), 'hop');
  assert.equal(kind({ ...base, l1: ['crank_m', 0], l2: ['crank_m', 90] }), 'stagger');
  assert.equal(kind({ ...base, l1: ['crank_m', 0], l2: ['crank_s', 180] }), 'limp');
  assert.equal(kind({ ...base, l1: ['crank_m', 0] }), 'single');
  assert.equal(kind({ ...base }), 'none');
  assert.equal(kind({ l0: ['gear_z8'], l1: ['crank_m', 0], l2: ['crank_m', 180] }), 'still');
  assert.equal(ev({ l0: ['gear_z8'], l1: ['crank_m', 0], l2: ['crank_m', 180] }).category, 'idle');
  assert.equal(ev({ ...base, l1: ['crank_m', 0], l2: ['crank_m', 0] }).category, 'runsWrong');
});

test('L6 table', () => {
  assert.equal(cat(L.L6, { p0: ['gear_z12'], c0: ['gear_z12'], c1: ['cam_double', 0] }), 'runsWrong'); // initial
  assert.equal(cat(L.L6, { p0: ['gear_z8'], c0: ['gear_z16'], c1: ['cam_dwell', 0] }), 'success');
  const egg = evaluate(L.L6, layout(L.L6, { p0: ['gear_z8'], c0: ['gear_z16'], c1: ['cam_egg', 0] }));
  assert.deepEqual(egg.preds.map((p) => p.ok), [true, true, false]); // count ok, peak ok, dwell 20%
  assert.ok(Math.abs(egg.preds[2].measured - 0.205) < 0.01);
  const small = evaluate(L.L6, layout(L.L6, { p0: ['gear_z8'], c0: ['gear_z16'], c1: ['cam_dwell_small', 0] }));
  assert.equal(small.preds[1].ok, false); // only half open
  const fast = evaluate(L.L6, layout(L.L6, { p0: ['gear_z16'], c0: ['gear_z8'], c1: ['cam_dwell', 0] }));
  assert.equal(fast.preds[0].measured, 4);
  const sol = evaluate(L.L6, layout(L.L6, { p0: ['gear_z8'], c0: ['gear_z16'], c1: ['cam_dwell', 0] }));
  assert.ok(Math.abs(sol.preds[2].measured - 0.40) < 0.01);
});

test('L7 table', () => {
  const sol = { a0: ['gear_z16'], a1: ['gear_z8'], s1: ['gear_z16'], s2: ['gear_z16'], m2: ['gear_z8'] };
  assert.equal(cat(L.L7, sol), 'success');
  const e = evaluate(L.L7, layout(L.L7, { ...sol, a1: ['gear_z12'], s1: ['gear_z12'] }));
  assert.ok(Math.abs(Math.abs(e.omega.S) - 0.5) < 1e-9 && Math.abs(Math.abs(e.omega.Mo) - 1) < 1e-9);
  const r = evaluate(L.L7, layout(L.L7, { ...sol, s2: ['gear_z8'], m2: ['gear_z16'] }));
  assert.ok(Math.abs(Math.abs(r.omega.Mo) - 0.125) < 1e-9);
});

test('L8 free goal: any moving flower without a jam', () => {
  assert.equal(cat(L.L8, { p0: ['gear_z16'], c0: ['gear_z8'], c1: ['cam_egg', 90] }), 'success');
  assert.equal(cat(L.L8, { c1: ['cam_egg', 0] }), 'idle');
});
