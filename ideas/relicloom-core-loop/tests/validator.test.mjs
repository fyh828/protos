import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateLevel, compareCounts, enumerateAssignments, poolOf } from '../js/logic.js';
import { data, L } from './helpers.mjs';

for (const lv of data.levels) {
  test(`${lv.id} matches expected.json and its extra assertions`, () => {
    const r = validateLevel(lv);
    assert.deepEqual(compareCounts(r.counts, data.expected[lv.id]), []);
    assert.equal(r.solutionOk, true, 'solution is a success');
    assert.equal(r.initialOk, true, 'initial layout is not a success');
    assert.equal(r.distractorOk, true, 'a runsWrong layout uses a distractor part');
  });
}

test('enumeration respects part counts (L5 has two medium cranks, one of everything else)', () => {
  assert.deepEqual(poolOf(L.L5), { gear_z16: 1, gear_z8: 1, crank_m: 2, crank_s: 1, crank_l: 1 });
  for (const a of enumerateAssignments(L.L5)) {
    const n = a.filter((x) => x && x.part === 'crank_m').length;
    assert.ok(n <= 2);
  }
});

test('initial parts join the pool (L6 has 12-tooth gears only from the preassembled layout)', () => {
  assert.equal(poolOf(L.L6).gear_z12, 2);
  assert.equal(poolOf(L.L6).cam_double, 1);
});
