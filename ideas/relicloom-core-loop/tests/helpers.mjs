import { loadAll } from '../tools/load-data.mjs';
import { prepareLevel, buildParts, toPlaced, assignFromList } from '../js/logic.js';

export const data = loadAll();
export const L = Object.fromEntries(data.levels.map((l) => [l.id, l]));

// placed list for a level from a {slotId: [part, rot]} map
export function layout(level, map) {
  const list = Object.entries(map).map(([slot, v]) => ({ slot, part: v[0], rot: v[1] || 0 }));
  return toPlaced(level, assignFromList(level, list));
}

// small synthetic level: shafts given as {id: [x, y]}, everything else minimal
export function synthLevel({ shafts, slots = [], fixed = [], drivens = [], predicates = [], extraParts = {} }) {
  const partsJson = {
    gear_z8: { name: 'g8', kind: 'gear', z: 8 }, gear_z12: { name: 'g12', kind: 'gear', z: 12 },
    gear_z16: { name: 'g16', kind: 'gear', z: 16 }, gear_z24: { name: 'g24', kind: 'gear', z: 24 },
    crank_m: { name: 'cm', kind: 'crank', rc: 1.0 },
    cam_egg: { name: 'egg', kind: 'cam', profile: 'egg', rb: 1.0, h: 0.8 },
    ...extraParts,
  };
  const json = {
    id: 'T', title: 't', layers: 2,
    shafts: Object.entries(shafts).map(([id, pos]) => ({ id, pos })),
    power: { shaft: Object.keys(shafts)[0], type: 'handCrank', dir: 'cw' },
    fixed, slots, tray: [], initial: [], drivens, display: [],
    goal: { evalInputRevs: 1, predicates }, solution: [],
  };
  return prepareLevel(json, buildParts(partsJson));
}
