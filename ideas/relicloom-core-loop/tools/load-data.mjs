// Loads parts.json, levels/*.json and expected.json from ../data for Node scripts and tests.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildParts, prepareLevel } from '../js/logic.js';

const DATA = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

export function loadAll() {
  const parts = buildParts(readJson(join(DATA, 'parts.json')));
  const levels = readdirSync(join(DATA, 'levels'))
    .filter((f) => /^L\d+\.json$/.test(f))
    .sort((a, b) => parseInt(a.slice(1), 10) - parseInt(b.slice(1), 10))
    .map((f) => prepareLevel(readJson(join(DATA, 'levels', f)), parts));
  const expected = readJson(join(DATA, 'expected.json'));
  return { parts, levels, expected };
}
