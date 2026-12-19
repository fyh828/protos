// Level validator (plan 6.9). Enumerates every configuration of every level, classifies it
// and compares the counts with data/expected.json. Exit code 0 = every level matches.
//
//   node tools/validate.mjs          summary for all levels
//   node tools/validate.mjs L6       one level, with illegal reasons and the solutions found
import { loadAll } from './load-data.mjs';
import { validateLevel, compareCounts, configHash } from '../js/logic.js';

const { levels, expected } = loadAll();
const only = process.argv[2];
let allOk = true;

for (const lv of levels) {
  if (only && lv.id !== only) continue;
  const r = validateLevel(lv);
  const exp = expected[lv.id];
  const diff = exp ? compareCounts(r.counts, exp) : [{ key: 'expected', got: 'missing', expected: '?' }];
  const ok = diff.length === 0 && r.solutionOk && r.initialOk && r.distractorOk;
  allOk &&= ok;
  const c = r.counts;
  const row = `${c.configs} / ${c.legal} / ${c.success} / ${c.runsWrong} / ${c.idle} / ${c.jam}`;
  let line = `${lv.id.padEnd(3)} ${row.padEnd(34)} ${ok ? 'OK' : 'FAIL'}`;
  if (!ok) {
    const bits = diff.map((d) => `${d.key} got ${d.got} expected ${d.expected}`);
    if (!r.solutionOk) bits.push('solution is not a success');
    if (!r.initialOk) bits.push('initial layout is already a success');
    if (!r.distractorOk) bits.push('no runsWrong layout uses a distractor part');
    line += '  ' + bits.join('; ');
  }
  console.log(line);
  if (only) {
    console.log('  illegal reasons:', r.illegal);
    console.log('  distractors:', r.distractors.join(', ') || '-', `(runsWrong layouts using one: ${r.distractorRunsWrong})`);
    console.log('  solutions:');
    for (const s of r.solutions.slice(0, 60)) console.log('   ', configHash(lv, s));
  }
}
console.log(allOk ? 'All levels match expected.json.' : 'MISMATCH: see lines marked FAIL.');
process.exit(allOk ? 0 : 1);
