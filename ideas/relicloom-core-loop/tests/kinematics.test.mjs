import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solve, conflictLoop, traceDrivens, sliderX, followerLift, camF } from '../js/logic.js';
import { L, layout, synthLevel } from './helpers.mjs';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

test('power shaft turns clockwise (-1 per input revolution)', () => {
  const s = solve(L.L1, layout(L.L1, {}));
  assert.equal(s.omega.P, -1);
  assert.equal(s.jam, false);
});

test('one mesh reverses direction, ratio = -z_a / z_b (L2 24 -> 8 gives x3, CCW)', () => {
  const s = solve(L.L2, layout(L.L2, { p0: ['gear_z24'], o0: ['gear_z8'] }));
  near(s.omega.O, 3);
});

test('L2 8 -> 24 gives x1/3', () => {
  const s = solve(L.L2, layout(L.L2, { p0: ['gear_z8'], o0: ['gear_z24'] }));
  near(s.omega.O, 1 / 3);
});

test('idler keeps ratio, restores direction (L1 16-tooth idler)', () => {
  const s = solve(L.L1, layout(L.L1, { s1: ['gear_z16'] }));
  near(s.omega.S1, 0.5);
  near(s.omega.O, -1);
});

test('three meshes reverse direction (L3 far path)', () => {
  const s = solve(L.L3, layout(L.L3, { s2: ['gear_z12'], s3: ['gear_z12'] }));
  near(s.omega.O, 1);
  assert.equal(s.jam, false);
});

test('unconnected shafts stay still (L1 8-tooth leaves a gap)', () => {
  const s = solve(L.L1, layout(L.L1, { s1: ['gear_z8'] }));
  assert.deepEqual(Object.keys(s.omega), ['P']);
});

test('two paths asking for opposite directions jam (L3 all three slots)', () => {
  const s = solve(L.L3, layout(L.L3, { s1: ['gear_z8'], s2: ['gear_z12'], s3: ['gear_z12'] }));
  assert.equal(s.jam, true);
  for (const k of s.reached) assert.equal(s.omega[k], 0);
  const loop = conflictLoop(s);
  assert.deepEqual([...loop.shafts].sort(), ['O', 'P', 'S1', 'S2', 'S3']);
});

test('odd ring of gears jams', () => {
  const h = 3 * Math.sqrt(3) / 2;
  const lv = synthLevel({
    shafts: { P: [0, 0], A: [3, 0], B: [1.5, h] },
    fixed: [
      { part: 'gear_z12', shaft: 'P', layer: 0 },
      { part: 'gear_z12', shaft: 'A', layer: 0 },
      { part: 'gear_z12', shaft: 'B', layer: 0 },
    ],
  });
  const s = solve(lv, layout(lv, {}));
  assert.equal(s.jam, true);
  assert.equal(conflictLoop(s).shafts.size, 3);
});

test('even ring of equal gears does not jam', () => {
  const lv = synthLevel({
    shafts: { P: [0, 0], A: [3, 0], B: [3, 3], C: [0, 3] },
    fixed: ['P', 'A', 'B', 'C'].map((s) => ({ part: 'gear_z12', shaft: s, layer: 0 })),
  });
  const s = solve(lv, layout(lv, {}));
  assert.equal(s.jam, false);
  near(s.omega.B, -1);
});

test('compound gears multiply (L7 solution: sun x1/4 same dir, moon x1/2)', () => {
  const s = solve(L.L7, layout(L.L7, { a0: ['gear_z16'], a1: ['gear_z8'], s1: ['gear_z16'], s2: ['gear_z16'], m2: ['gear_z8'] }));
  near(s.omega.S, -0.25);
  near(s.omega.Mo, 0.5);
});

test('crank slider stroke: medium crank 2.0-4.0, short crank 2.5-3.5 (L4)', () => {
  const dv = L.L4.drivens[0];
  let tr = traceDrivens(L.L4, layout(L.L4, { k0: ['crank_m', 0] }), { P: -1 }, 2).hammer;
  near(tr.min, 2.0, 1e-6); near(tr.max, 4.0, 1e-6);
  tr = traceDrivens(L.L4, layout(L.L4, { k0: ['crank_s', 90] }), { P: -1 }, 2).hammer;
  near(tr.min, 2.5, 1e-6); near(tr.max, 3.5, 1e-6);
  // rot 0, angle 0: crank points up, slider at sqrt(L^2 - rc^2)
  near(sliderX(dv, L.L4.parts.crank_m, 0, 0), Math.sqrt(8));
  // no crank: rod hangs, hammer rests at x = L
  tr = traceDrivens(L.L4, layout(L.L4, { k0: ['gear_z12'] }), { P: -1 }, 2).hammer;
  assert.equal(tr.moves, false); assert.equal(tr.max, 3.0);
});

test('cam profiles: lobes per revolution and dwell fractions', () => {
  // count rises above 0.5 over one revolution
  const rises = (profile) => {
    let c = 0, prev = camF(profile, 0) > 0.5;
    for (let i = 1; i <= 720; i++) { const cur = camF(profile, i / 720) > 0.5; if (cur && !prev) c++; prev = cur; }
    return c;
  };
  assert.equal(rises('egg'), 1);
  assert.equal(rises('double'), 2);
  assert.equal(rises('dwell'), 1);
  const frac = (profile, above) => { let c = 0; for (let i = 0; i < 720; i++) if (camF(profile, i / 720) >= above) c++; return c / 720; };
  assert.ok(Math.abs(frac('dwell', 0.9) - 0.40) < 0.01); // 30% plateau + the top of both flanks
  assert.ok(Math.abs(frac('egg', 0.9) - 0.205) < 0.01);
  near(camF('dwell', 0.3), 1); near(camF('dwell', 0.9), 0);
});

test('follower lift follows the cam and the shaft angle (L6 solution)', () => {
  const dv = L.L6.drivens[0], cam = L.L6.parts.cam_dwell;
  // follower at 90°: at shaft angle 0 it reads the cam at u = 0.25 (top of the rise)
  near(followerLift(dv, cam, 0, 0), 0.8);
  const tr = traceDrivens(L.L6, layout(L.L6, { p0: ['gear_z8'], c0: ['gear_z16'], c1: ['cam_dwell', 0] }), { P: -1, C: 0.5 }, 2).stem;
  near(tr.cycles, 0.5); near(tr.max, 0.8, 1e-9); near(tr.min, 0, 1e-9);
});
