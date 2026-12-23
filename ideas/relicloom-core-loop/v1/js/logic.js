// RelicLoom core-loop prototype: pure logic layer.
// No three.js, no DOM. Runs in the browser and under Node (tests/, tools/validate.mjs).
// Rules follow DESIGN.md "Rules and systems" (plan sections 4.4, 6.4-6.6, 6.9).

export const K = Object.freeze({
  M: 0.25,            // gear module: pitch radius r = z * M / 2, tip radius ro = r + M
  SHAFT_R: 0.15,      // shaft radius
  MESH_TOL: 0.02,     // |d - (r1 + r2)| <= MESH_TOL -> the two gears mesh
  CLEAR: 0.10,        // min clearance between non-meshing parts in the same layer
  SHAFT_CLEAR: 0.05,  // min clearance between a part's swept circle and another shaft
  FOLLOWER_CLEAR: 0.10,
  FOLLOWER_EXTRA: 1.0, // follower segment runs from d0 to d0 + travel + 1.0
  SPR: 720,           // samples per input revolution
  EPS: 1e-9,
  LAYER_Z0: 0.3,      // centre z of layer 0
  LAYER_DZ: 0.5,      // layer pitch
  THICK: 0.4,         // part thickness
});

export const ROT_KINDS = ['crank', 'cam']; // 90° rotation only changes these
export const layerZ = (k) => K.LAYER_Z0 + K.LAYER_DZ * k;
export const mod = (a, n) => ((a % n) + n) % n;

// ---------------------------------------------------------------- parts
export function buildParts(json) {
  const out = {};
  for (const [id, p] of Object.entries(json)) {
    const q = { id, name: p.name, kind: p.kind };
    if (p.kind === 'gear') {
      q.z = p.z; q.r = (p.z * K.M) / 2; q.ro = q.r + K.M; q.R = q.ro;
    } else if (p.kind === 'crank') {
      q.rc = p.rc; q.R = p.rc + 0.3;
    } else if (p.kind === 'cam') {
      q.profile = p.profile; q.rb = p.rb; q.h = p.h; q.R = p.rb + p.h;
      q.lobes = p.profile === 'double' ? 2 : 1;
    } else {
      throw new Error('unknown part kind ' + p.kind);
    }
    out[id] = q;
  }
  return out;
}

export const rotsFor = (part) => (ROT_KINDS.includes(part.kind) ? [0, 90, 180, 270] : [0]);

// ---------------------------------------------------------------- levels
export function prepareLevel(json, parts) {
  const pos = {};
  for (const s of json.shafts) pos[s.id] = s.pos;
  const slotById = {};
  for (const s of json.slots) slotById[s.id] = s;
  return { ...json, pos, slotById, parts };
}

export const fixedPlaced = (level) =>
  level.fixed.map((f) => ({ shaft: f.shaft, layer: f.layer, part: f.part, rot: 0, slot: null }));

// assign: array aligned with level.slots, each null or {part, rot}
export function toPlaced(level, assign) {
  const placed = fixedPlaced(level);
  level.slots.forEach((s, i) => {
    const a = assign[i];
    if (a) placed.push({ shaft: s.shaft, layer: s.layer, part: a.part, rot: a.rot || 0, slot: s.id });
  });
  return placed;
}

// list [{slot, part, rot}] (level.solution / level.initial format) -> assign array
export function assignFromList(level, list) {
  return level.slots.map((s) => {
    const e = list.find((x) => x.slot === s.id);
    return e ? { part: e.part, rot: e.rot || 0 } : null;
  });
}

// ---------------------------------------------------------------- geometry
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function segPointDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy);
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

export function followerSegment(level, dv) {
  const c = level.pos[dv.shaft];
  const ang = (dv.axisDeg * Math.PI) / 180;
  const ux = Math.cos(ang), uy = Math.sin(ang);
  const tip = [c[0] + dv.d0 * ux, c[1] + dv.d0 * uy];
  const L = dv.d0 + dv.travel + K.FOLLOWER_EXTRA;
  const top = [c[0] + L * ux, c[1] + L * uy];
  return { tip, top };
}

// ---------------------------------------------------------------- legality (6.4)
// Violation types: occupied | teeth | sweep | shaft | follower | overlift.
// a / b are indices into `placed`; shaft / driven name the other thing involved.
// With onlyIndex >= 0, only violations that involve placed[onlyIndex] are returned.
export function checkLegality(level, placed, onlyIndex = -1) {
  const P = level.parts, pos = level.pos, out = [];
  const n = placed.length;
  const involves = (i, j) => onlyIndex < 0 || i === onlyIndex || j === onlyIndex;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (!involves(i, j)) continue;
      const a = placed[i], b = placed[j];
      if (a.layer !== b.layer) continue;
      if (a.shaft === b.shaft) { out.push({ type: 'occupied', a: i, b: j }); continue; }
      const pa = P[a.part], pb = P[b.part];
      const d = dist(pos[a.shaft], pos[b.shaft]);
      if (pa.kind === 'gear' && pb.kind === 'gear') {
        if (Math.abs(d - (pa.r + pb.r)) <= K.MESH_TOL) continue;
        if (d < pa.ro + pb.ro + K.CLEAR) out.push({ type: 'teeth', a: i, b: j });
      } else if (d < pa.R + pb.R + K.CLEAR) {
        out.push({ type: 'sweep', a: i, b: j });
      }
    }
  }
  for (let i = 0; i < n; i++) {
    if (onlyIndex >= 0 && i !== onlyIndex) continue;
    const a = placed[i], pa = P[a.part];
    for (const s of level.shafts) {
      if (s.id === a.shaft) continue;
      if (dist(pos[a.shaft], s.pos) < pa.R + K.SHAFT_R + K.SHAFT_CLEAR) {
        out.push({ type: 'shaft', a: i, shaft: s.id });
      }
    }
  }
  for (const dv of level.drivens) {
    if (dv.type !== 'follower') continue;
    const { tip, top } = followerSegment(level, dv);
    for (let i = 0; i < n; i++) {
      if (onlyIndex >= 0 && i !== onlyIndex) continue;
      const a = placed[i];
      if (a.layer !== dv.layer) continue;
      const pa = P[a.part];
      if (a.shaft === dv.shaft) {
        if (pa.kind === 'cam') {
          if (pa.h > dv.travel) out.push({ type: 'overlift', a: i, driven: dv.id });
        } else if (pa.R > dv.d0) {
          out.push({ type: 'follower', a: i, driven: dv.id });
        }
      } else if (segPointDist(pos[a.shaft], tip, top) < pa.R + K.FOLLOWER_CLEAR) {
        out.push({ type: 'follower', a: i, driven: dv.id });
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- kinematics (6.5)
export function meshesOf(level, placed) {
  const P = level.parts, pos = level.pos, meshes = [];
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      const a = placed[i], b = placed[j];
      if (a.layer !== b.layer || a.shaft === b.shaft) continue;
      const pa = P[a.part], pb = P[b.part];
      if (pa.kind !== 'gear' || pb.kind !== 'gear') continue;
      const d = dist(pos[a.shaft], pos[b.shaft]);
      if (Math.abs(d - (pa.r + pb.r)) <= K.MESH_TOL) {
        meshes.push({ a: i, b: j, sa: a.shaft, sb: b.shaft, layer: a.layer, za: pa.z, zb: pb.z });
      }
    }
  }
  return meshes;
}

// omega: input revolutions -> shaft revolutions (CCW positive). Power cw = -1.
export function solve(level, placed) {
  const meshes = meshesOf(level, placed);
  const adj = {};
  meshes.forEach((m, mi) => {
    (adj[m.sa] ||= []).push({ to: m.sb, f: -m.za / m.zb, layer: m.layer, mesh: mi });
    (adj[m.sb] ||= []).push({ to: m.sa, f: -m.zb / m.za, layer: m.layer, mesh: mi });
  });
  const ps = level.power.shaft;
  const powerDir = level.power.dir === 'cw' ? -1 : 1;
  const omega = { [ps]: powerDir };
  const parent = { [ps]: null };
  const depth = { [ps]: 0 };
  const order = [ps];
  const queue = [ps];
  const conflicts = [];
  while (queue.length) {
    const s = queue.shift();
    for (const e of adj[s] || []) {
      const w = omega[s] * e.f;
      if (e.to in omega) {
        if (Math.abs(omega[e.to] - w) > K.EPS) conflicts.push({ from: s, to: e.to, layer: e.layer, mesh: e.mesh });
      } else {
        omega[e.to] = w;
        parent[e.to] = { from: s, mesh: e.mesh, layer: e.layer };
        depth[e.to] = depth[s] + 1;
        order.push(e.to);
        queue.push(e.to);
      }
    }
  }
  const jam = conflicts.length > 0;
  const reached = Object.keys(omega);
  const rawOmega = { ...omega };
  if (jam) for (const k of reached) omega[k] = 0;
  return { omega, rawOmega, jam, conflicts, parent, depth, order, meshes, reached, powerDir };
}

// Shafts and meshes on the jam loop: both ends of the first conflict edge traced back
// to the power shaft, plus the conflict edge itself.
export function conflictLoop(sol) {
  const shafts = new Set(), meshes = new Set();
  if (!sol.jam) return { shafts, meshes };
  const c = sol.conflicts[0];
  const trace = (s) => {
    while (s != null) {
      shafts.add(s);
      const p = sol.parent[s];
      if (!p) break;
      meshes.add(p.mesh);
      s = p.from;
    }
  };
  trace(c.from); trace(c.to);
  meshes.add(c.mesh);
  return { shafts, meshes };
}

export function partAt(placed, shaft, layer) {
  for (const a of placed) if (a.shaft === shaft && a.layer === layer) return a;
  return null;
}

// ---------------------------------------------------------------- drivens
export function camF(profile, u) {
  u = u - Math.floor(u);
  if (profile === 'egg') return (1 - Math.cos(2 * Math.PI * u)) / 2;
  if (profile === 'double') return (1 - Math.cos(4 * Math.PI * u)) / 2;
  if (profile === 'dwell') {
    if (u < 0.25) return (1 - Math.cos((Math.PI * u) / 0.25)) / 2;
    if (u < 0.55) return 1;
    if (u < 0.8) return (1 + Math.cos((Math.PI * (u - 0.55)) / 0.25)) / 2;
    return 0;
  }
  throw new Error('unknown cam profile ' + profile);
}

// shaftRev = shaft angle in revolutions (= omega * theta while running)
export function sliderX(dv, crank, rot, shaftRev) {
  const L = dv.rodLength, rc = crank.rc;
  const phi = 2 * Math.PI * (0.25 + rot / 360 + shaftRev) - (dv.axisDeg * Math.PI) / 180;
  return rc * Math.cos(phi) + Math.sqrt(L * L - (rc * Math.sin(phi)) ** 2);
}

export function followerLift(dv, cam, rot, shaftRev) {
  const u = dv.axisDeg / 360 - (rot / 360 + shaftRev);
  return Math.max(0, cam.rb + cam.h * camF(cam.profile, u) - dv.d0);
}

// crank pin direction in revolutions from +x (CCW). rot = 0, angle 0 -> +y.
export const crankPinRev = (rot, shaftRev) => 0.25 + rot / 360 + shaftRev;

export function traceDrivens(level, placed, omega, revs) {
  const P = level.parts;
  const n = Math.round(revs * K.SPR);
  const res = {};
  for (const dv of level.drivens) {
    const a = partAt(placed, dv.shaft, dv.layer);
    const k = omega[dv.shaft] ?? 0;
    const p = a ? P[a.part] : null;
    if (dv.type === 'slider') {
      if (p && p.kind === 'crank') {
        const xs = new Float64Array(n + 1);
        let mn = Infinity, mx = -Infinity;
        for (let i = 0; i <= n; i++) {
          const th = i / K.SPR;
          const x = sliderX(dv, p, a.rot, k * th);
          xs[i] = x; if (x < mn) mn = x; if (x > mx) mx = x;
        }
        res[dv.id] = { type: 'slider', attached: true, x: xs, min: mn, max: mx, moves: mx - mn > 1e-6 };
      } else {
        res[dv.id] = { type: 'slider', attached: false, x: null, min: dv.rodLength, max: dv.rodLength, moves: false };
      }
    } else if (dv.type === 'follower') {
      if (p && p.kind === 'cam') {
        const lift = new Float64Array(n + 1);
        let mn = Infinity, mx = -Infinity;
        for (let i = 0; i <= n; i++) {
          const th = i / K.SPR;
          const v = followerLift(dv, p, a.rot, k * th);
          lift[i] = v; if (v < mn) mn = v; if (v > mx) mx = v;
        }
        res[dv.id] = {
          type: 'follower', attached: true, lift, min: mn, max: mx, moves: mx - mn > 1e-6,
          cycles: Math.abs(k) * p.lobes, profile: p.profile, h: p.h, k,
        };
      } else {
        res[dv.id] = { type: 'follower', attached: false, lift: null, min: 0, max: 0, moves: false, cycles: 0, k };
      }
    } else if (dv.type === 'leg') {
      if (p && p.kind === 'crank') {
        res[dv.id] = { type: 'leg', attached: true, rc: p.rc, rot: a.rot, moves: Math.abs(k) > 0, k };
      } else {
        res[dv.id] = { type: 'leg', attached: false, moves: false, k };
      }
    }
  }
  return res;
}

// ---------------------------------------------------------------- goals (6.6)
function dwellFraction(lift, above) {
  if (!lift) return 0;
  let c = 0;
  for (let i = 0; i < lift.length - 1; i++) if (lift[i] >= above) c++;
  return c / (lift.length - 1);
}

export function evaluate(level, placed) {
  const sol = solve(level, placed);
  const { omega, jam } = sol;
  const revs = level.goal.evalInputRevs;
  const tr = traceDrivens(level, placed, omega, revs);
  const wIn = omega[level.power.shaft] ?? 0;
  const preds = [];
  for (const pr of level.goal.predicates) {
    let ok = false, measured = null;
    const t = pr.type;
    if (t === 'turns') {
      const w = omega[pr.shaft] ?? 0; measured = w;
      ok = !jam && Math.abs(w) > K.EPS;
    } else if (t === 'ratio') {
      const w = omega[pr.shaft] ?? 0; measured = w;
      ok = !jam && Math.abs(Math.abs(w) - pr.value) <= pr.tol;
      if (ok && pr.dir === 'same') ok = w * wIn > 0;
      if (ok && pr.dir === 'opposite') ok = w * wIn < 0;
    } else if (t === 'direction') {
      const w = omega[pr.shaft] ?? 0; measured = w;
      const rel = w * sol.powerDir; // > 0 same as power, < 0 opposite
      ok = !jam && Math.abs(w) > K.EPS && (pr.dir === 'opposite' ? rel < 0 : rel > 0);
    } else if (t === 'sliderMax') {
      const d = tr[pr.driven]; measured = d.max;
      ok = !jam && d.moves && pr.min <= d.max && d.max <= pr.max;
    } else if (t === 'gait') {
      const a = tr[pr.legs[0]], b = tr[pr.legs[1]];
      measured = { a, b };
      ok = !jam && a.moves && b.moves &&
        pr.rcMin <= a.rc && a.rc <= pr.rcMax && pr.rcMin <= b.rc && b.rc <= pr.rcMax &&
        mod(a.rot - b.rot, 360) === pr.phaseDeg;
    } else if (t === 'cycles') {
      const d = tr[pr.driven]; const c = d.cycles * pr.perInputRevs; measured = d.moves ? c : 0;
      ok = !jam && d.moves && Math.abs(c - pr.count) < 1e-6;
    } else if (t === 'peakLift') {
      const d = tr[pr.driven]; measured = d.max;
      ok = !jam && d.moves && d.max >= pr.min;
    } else if (t === 'dwell') {
      const d = tr[pr.driven]; const frac = dwellFraction(d.lift, pr.above); measured = frac;
      ok = !jam && d.moves && frac >= pr.minFraction;
    } else if (t === 'free') {
      ok = !jam && pr.drivens.every((id) => tr[id].moves);
    } else {
      throw new Error('unknown predicate ' + t);
    }
    preds.push({ pred: pr, type: t, ok, measured });
  }
  const success = !jam && preds.every((p) => p.ok);
  const movingShafts = Object.keys(omega).filter((s) => Math.abs(omega[s]) > K.EPS && s !== level.power.shaft);
  const movingDrivens = Object.keys(tr).filter((id) => tr[id].moves);
  const category = jam ? 'jam' : success ? 'success' : movingShafts.length || movingDrivens.length ? 'runsWrong' : 'idle';
  return { sol, omega, jam, traces: tr, preds, success, category, movingShafts, movingDrivens };
}

// L5 robot behaviour, from the two leg traces (plan 5.5).
// walk | hop | stagger | limp | single | still (legs on cranks but shaft idle) | none (no cranks)
export function gaitKind(traces, legs) {
  const a = traces[legs[0]], b = traces[legs[1]];
  if (!a || !b) return 'none';
  if (!a.attached && !b.attached) return 'none';
  if (!a.moves && !b.moves) return 'still';
  if (a.attached !== b.attached) return 'single';
  if (a.rc !== b.rc) return 'limp';
  const d = mod(a.rot - b.rot, 360);
  if (d === 0) return 'hop';
  if (d === 180) return 'walk';
  return 'stagger';
}

// ---------------------------------------------------------------- validator (6.9)
export function poolOf(level) {
  const c = {};
  for (const p of level.tray) c[p] = (c[p] || 0) + 1;
  for (const i of level.initial) c[i.part] = (c[i.part] || 0) + 1;
  return c;
}

export function enumerateAssignments(level) {
  const slots = level.slots, pool = poolOf(level);
  const kinds = Object.keys(pool).sort();
  const used = Object.fromEntries(kinds.map((k) => [k, 0]));
  const out = [], cur = new Array(slots.length);
  const rec = (i) => {
    if (i === slots.length) { out.push(cur.slice()); return; }
    cur[i] = null; rec(i + 1);
    for (const part of kinds) {
      if (used[part] >= pool[part]) continue;
      used[part]++;
      for (const rot of rotsFor(level.parts[part])) { cur[i] = { part, rot }; rec(i + 1); }
      used[part]--;
    }
  };
  rec(0);
  return out;
}

export const isFreeLevel = (level) => level.goal.predicates[0]?.type === 'free';

export function configHash(level, assign) {
  return level.slots.map((s, i) => {
    const a = assign[i];
    if (!a) return s.id + '=-';
    const kind = level.parts[a.part].kind;
    return s.id + '=' + a.part + (ROT_KINDS.includes(kind) ? '@' + mod(a.rot, 360) : '');
  }).join(';');
}

export function validateLevel(level) {
  const assigns = enumerateAssignments(level);
  const counts = { configs: assigns.length, legal: 0, success: 0, runsWrong: 0, idle: 0, jam: 0 };
  const illegal = {};
  const cats = new Array(assigns.length);
  const solutions = [];
  assigns.forEach((assign, idx) => {
    const placed = toPlaced(level, assign);
    const bad = checkLegality(level, placed);
    if (bad.length) {
      for (const t of new Set(bad.map((b) => b.type))) illegal[t] = (illegal[t] || 0) + 1;
      cats[idx] = 'illegal';
      return;
    }
    counts.legal++;
    const cat = evaluate(level, placed).category;
    counts[cat]++;
    cats[idx] = cat;
    if (cat === 'success') solutions.push(assign);
  });
  const solParts = new Set();
  for (const s of solutions) for (const a of s) if (a) solParts.add(a.part);
  const distractors = Object.keys(poolOf(level)).filter((p) => !solParts.has(p)).sort();
  let distractorRunsWrong = 0;
  assigns.forEach((assign, idx) => {
    if (cats[idx] === 'runsWrong' && assign.some((a) => a && distractors.includes(a.part))) distractorRunsWrong++;
  });
  const solAssign = assignFromList(level, level.solution);
  const solPlaced = toPlaced(level, solAssign);
  const solutionOk = checkLegality(level, solPlaced).length === 0 && evaluate(level, solPlaced).category === 'success';
  let initialOk = true;
  if (level.initial.length) {
    const initPlaced = toPlaced(level, assignFromList(level, level.initial));
    initialOk = checkLegality(level, initPlaced).length === 0 && evaluate(level, initPlaced).category !== 'success';
  }
  const distractorOk = level.id === 'L1' || isFreeLevel(level) || distractorRunsWrong > 0;
  return { counts, illegal, solutions, distractors, distractorRunsWrong, solutionOk, initialOk, distractorOk };
}

export function compareCounts(got, expected) {
  const keys = ['configs', 'legal', 'success', 'runsWrong', 'idle', 'jam'];
  return keys.filter((k) => got[k] !== expected[k]).map((k) => ({ key: k, got: got[k], expected: expected[k] }));
}

// ---------------------------------------------------------------- misc
export function hashString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle(arr, seedStr) {
  const rnd = mulberry32(hashString(seedStr));
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
