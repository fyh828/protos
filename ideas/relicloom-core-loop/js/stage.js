// The workbench: a weathered stone slab in a riveted steel frame, standing on a plank bench,
// and the parts tray leaning against the step in front of it. Everything here is scenery; the
// mechanism is mounted on the slab face (z = 0) and only the tray surface matters to the rules.
import * as THREE from 'three';
import { painted, PAL } from './paint.js';
import { Geo, plate, turned, box, rivet, tube, sheet, clump, cyl, roundLoop, chamferLoop, rectLoop, circleLoop } from './shapes.js';

const DEG = Math.PI / 180, TAU = Math.PI * 2;
export const TRAY_TILT = 33 * DEG;

const solid = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo.build ? geo.build() : geo, mat); m.castShadow = cast; m.receiveShadow = true; return m; };

export function seeded(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- slab face painting
// Masonry joints, cracks, a carved border and weathering, painted once per level.
function slabDecal(w, h, R) {
  const S = 1280 / Math.max(w, h), c = document.createElement('canvas');
  c.width = Math.round(w * S); c.height = Math.round(h * S);
  const g = c.getContext('2d');
  const X = (u) => u * S, Y = (v) => c.height - v * S; // u, v in units from the bottom left
  const line = (pts, width, color) => { g.strokeStyle = color; g.lineWidth = width * S; g.lineJoin = g.lineCap = 'round'; g.beginPath(); pts.forEach(([u, v], i) => (i ? g.lineTo(X(u), Y(v)) : g.moveTo(X(u), Y(v)))); g.stroke(); };
  const groove = (pts, width = 0.05) => {
    line(pts.map(([u, v]) => [u + 0.02, v - 0.03]), width, 'rgba(255,246,232,0.75)');
    line(pts, width, 'rgba(116,104,140,0.72)');
  };
  // soft weather stains, warm at the top, cool and damp near the foot
  for (let i = 0; i < 46; i++) {
    const u = R() * w, v = R() * h, r = 0.5 + R() * 1.6, warm = v / h + (R() - 0.5) * 0.7 > 0.5;
    const grd = g.createRadialGradient(X(u), Y(v), 0, X(u), Y(v), r * S);
    const tint = warm ? '246,222,190' : '160,150,184';
    grd.addColorStop(0, `rgba(${tint},${warm ? 0.26 : 0.2})`); grd.addColorStop(1, `rgba(${tint},0)`);
    g.fillStyle = grd; g.fillRect(X(u - r), Y(v + r), r * 2 * S, r * 2 * S);
  }
  // hand-cut wobble for straight joints
  const cut = (u0, v0, u1, v1) => { const n = 14, pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([u0 + (u1 - u0) * t + (R() - 0.5) * 0.035, v0 + (v1 - v0) * t + (R() - 0.5) * 0.035]); } return pts; };
  const rows = Math.max(2, Math.round(h / 3.6)), rh = h / rows;
  for (let r = 1; r < rows; r++) groove(cut(0, r * rh, w, r * rh), 0.055);
  for (let r = 0; r < rows; r++) {
    const n = Math.max(1, Math.round(w / 5.2)), off = r % 2 ? 0.5 : 0;
    for (let i = 0; i <= n; i++) { const u = ((i + off + (R() - 0.5) * 0.16) * w) / n; if (u > 0.8 && u < w - 0.8) groove(cut(u, r * rh, u, (r + 1) * rh), 0.055); }
  }
  // cracks wander in from the edges
  const crack = (u, v, a, len, wd) => {
    const pts = [[u, v]], a0 = a;
    for (let i = 0; i < len; i++) { a = a0 + (a - a0) * 0.7 + (R() - 0.5) * 0.85; u += Math.cos(a) * 0.16; v += Math.sin(a) * 0.16; pts.push([u, v]); if (R() < 0.12 && wd > 0.02) crack(u, v, a + (R() < 0.5 ? 0.9 : -0.9), Math.floor(len * 0.4), wd * 0.6); }
    groove(pts, wd);
  };
  for (let i = 0; i < 5; i++) {
    const side = Math.floor(R() * 4), p = 0.12 + R() * 0.76;
    const [u, v, a] = [[0, p * h, 0], [w, p * h, Math.PI], [p * w, 0, Math.PI / 2], [p * w, h, -Math.PI / 2]][side];
    crack(u, v, a, 7 + Math.floor(R() * 9), 0.04);
  }
  // pits
  for (let i = 0; i < 60; i++) { const u = R() * w, v = R() * h, r = 0.018 + R() * 0.04; g.fillStyle = 'rgba(122,110,146,0.55)'; g.beginPath(); g.ellipse(X(u), Y(v), r * S, r * S * 0.8, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,248,236,0.6)'; g.beginPath(); g.ellipse(X(u + 0.012), Y(v - 0.02), r * S * 0.8, r * S * 0.35, 0, 0, TAU); g.fill(); }
  // moss creeping up from the lower corners: short strokes, dark underneath and light on top
  const greens = ['#4b7350', '#5f8a52', '#7b9850', '#98ab54', '#b9c36a'];
  for (const [cu, s] of [[0, 1], [w, -1]]) {
    const reach = 1.9 + R() * 0.9, rise = 1.5 + R() * 0.8;
    for (let i = 0; i < 620; i++) {
      const k = i / 620, a = (R() * Math.PI) / 2, d = Math.pow(R(), 1.5), u = cu + s * d * reach * Math.cos(a), v = d * rise * Math.sin(a);
      if (R() < d * 0.55) continue;
      const r = 0.045 + R() * 0.055;
      g.globalAlpha = 0.9 - 0.35 * d;
      g.fillStyle = greens[Math.min(4, Math.floor(k * 3.2 + R() * 2))];
      g.beginPath(); g.ellipse(X(u), Y(v), r * S * 1.5, r * S * 0.72, -0.7 + (R() - 0.5) * 1.4, 0, TAU); g.fill();
    }
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// rectangle whose edge is chipped here and there
function chippedLoop(w, h, c, R) {
  const base = [[-w / 2 + c, -h / 2], [w / 2 - c, -h / 2], [w / 2, -h / 2 + c], [w / 2, h / 2 - c], [w / 2 - c, h / 2], [-w / 2 + c, h / 2], [-w / 2, h / 2 - c], [-w / 2, -h / 2 + c]];
  const pts = [];
  base.forEach((a, i) => {
    const b = base[(i + 1) % base.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
    pts.push([a[0], a[1], 0.08]);
    const n = Math.floor(L / 1.1);
    for (let k = 1; k < n; k++) { const t = (k + (R() - 0.5) * 0.6) / n, d = R() < 0.3 ? 0.05 + R() * 0.13 : R() * 0.025; pts.push([a[0] + (b[0] - a[0]) * t + nx * d, a[1] + (b[1] - a[1]) * t + ny * d, 0.1]); }
  });
  return roundLoop(pts, 0.08, 2);
}

// ---------------------------------------------------------------- foliage
function mossOn(list, R, n, place, r0 = 0.12, r1 = 0.3) {
  for (let i = 0; i < n; i++) {
    const [px, y, pz] = place(R()), x = px + (R() - 0.5) * 0.25, z = pz + (R() - 0.5) * 0.3, r = r0 + R() * (r1 - r0);
    list.push([x, y, z, r * 0.8]);
    for (let k = 0; k < 7; k++) { const a = R() * TAU, d = r * (0.55 + R() * 0.75), q = r * (0.28 + R() * 0.3); list.push([x + Math.cos(a) * d * 1.3, y + (1.25 - d / r) * r * 0.32, z + Math.sin(a) * d * 0.8, q]); }
  }
}

export function leafGeo(len = 0.5, wid = 0.26, fold = 0.18, curl = 0.25) {
  return sheet((u, v) => {
    const s = (u - 0.5) * 2, w = wid * 0.5 * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.72)), 0.85);
    return [s * w, v * len, Math.abs(s) * w * fold * 2 - curl * v * v * len];
  }, 4, 7);
}

function vine(path, R, o = {}) {
  const { size = 0.62, every = 0.21 } = o;
  const g = new Geo(), stem = tube(path, (s) => 0.045 * (1 - 0.65 * s), { sides: 6, steps: 36 });
  const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p))), len = curve.getLength(), n = Math.floor(len / every);
  const leaves = new Geo(), base = leafGeo(1, 0.66, 0.22, 0.16), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 1; i <= n; i++) {
    const t = i / n, p = curve.getPointAt(t), s = size * (1 - 0.45 * t) * (0.75 + 0.5 * R()), side = i % 2 ? 1 : -1;
    e.set(-0.2 - R() * 0.45, side * (0.1 + R() * 0.35), side * (1.35 + R() * 0.9));
    M.compose(p, q.setFromEuler(e), new THREE.Vector3(s, s, s));
    leaves.add(base.clone().apply(M));
  }
  g.add(stem);
  return { stem: g, leaves };
}

// ---------------------------------------------------------------- bench props
function pottedSprout(R) {
  const g = new THREE.Group();
  g.add(solid(turned([[0, 0], [0.62, 0], [0.86, 1.05], [0.98, 1.08], [0.98, 1.32], [0.8, 1.32], [0.74, 1.12], [0, 1.1]], { r: 0.06, sides: 36 }).rotX(-Math.PI / 2),
    painted({ pal: { deep: '#4d3040', shade: '#8c5a4e', mid: '#c08064', light: '#e6b48f', spec: '#ffe2c2', patchA: '#a5746a', patchB: '#cf9a72' }, feel: 'stone', scale: 0.4, seed: 61 })));
  const moss = [], leaves = new Geo(), base = leafGeo(1.35, 0.62, 0.3, 0.5);
  for (let i = 0; i < 16; i++) { const a = R() * TAU, r = R() * 0.66; moss.push([Math.cos(a) * r, 1.18 + R() * 0.08, Math.sin(a) * r, 0.16 + R() * 0.12]); }
  for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU + R() * 0.4, lean = 0.35 + (i % 3) * 0.32 + R() * 0.15, s = 0.75 + R() * 0.5; leaves.add(base.clone().scale(s).rotX(lean).rotY(a).move(0, 1.15, 0)); }
  g.add(solid(clump(moss, 0.7), painted({ pal: 'moss', feel: 'leaf', seed: 62 })));
  g.add(solid(leaves, painted({ pal: 'leaf', feel: 'leaf', seed: 63, side: THREE.DoubleSide, edge: 0 })));
  return g;
}

function oilCan() {
  const g = new Geo();
  g.add(turned([[0, 0], [0.72, 0], [0.74, 0.1], [0.66, 0.16], [0.6, 0.62, 0.2], [0.3, 0.98, 0.2], [0.16, 1.05], [0.16, 1.22], [0.1, 1.26]], { r: 0.05, sides: 32 }).rotX(-Math.PI / 2));
  g.add(tube([[0, 1.2, 0], [0.12, 1.7, 0], [0.62, 2.25, 0], [1.15, 2.5, 0]], (s) => 0.1 * (1 - 0.62 * s), { sides: 10, steps: 26 }));
  g.add(tube([[-0.14, 1.1, 0], [-0.62, 1.15, 0], [-0.92, 0.75, 0], [-0.62, 0.38, 0]], 0.055, { sides: 8, steps: 22 }));
  return solid(g, painted({ pal: 'brass', feel: 'metal', seed: 71, patch: 0.6 }));
}

function blueprint(R) {
  const g = new THREE.Group();
  const paper = painted({ pal: 'cream', feel: 'matte', seed: 81, side: THREE.DoubleSide });
  const roll = (len, r) => sheet((u, v) => { const a = u * TAU * 2.2, q = r * (1 - u * 0.4); return [v * len - len / 2, q * Math.sin(a) + r, q * Math.cos(a)]; }, 44, 2);
  const a = solid(roll(4.4, 0.3), paper), b = solid(roll(3.7, 0.24), paper);
  a.rotation.y = 0.5; b.rotation.y = 0.2; b.position.set(0.5, 0, 0.75);
  const tie = solid(ringForRoll(0.31), painted({ pal: 'darkWood', feel: 'matte', seed: 82 }));
  tie.position.set(0, 0.3, 0); tie.rotation.y = 0.5;
  g.add(a, b, tie);
  return g;
}
const ringForRoll = (r) => turned([[r + 0.03, -0.09], [r + 0.03, 0.09], [r - 0.02, 0.09], [r - 0.02, -0.09]], { closed: true, r: 0.015, sides: 28 }).rotY(Math.PI / 2);

function looseHardware(R) {
  const g = new Geo();
  const nut = (r) => { const p = []; for (let i = 0; i < 6; i++) p.push([r * Math.cos((i / 6) * TAU), r * Math.sin((i / 6) * TAU)]); return plate(roundLoop(p, 0.03, 2), [circleLoop(0, 0, r * 0.52, 18)], { depth: r * 0.8, bevel: 0.035 }); };
  for (let i = 0; i < 6; i++) g.add(nut(0.24 + R() * 0.07).rotX(-Math.PI / 2).rotY(R() * 3).move((R() - 0.5) * 2.4, 0.11, (R() - 0.5) * 1.5));
  return solid(g, painted({ pal: 'steel', feel: 'metal', seed: 91, patch: 0.7 }));
}

// ---------------------------------------------------------------- sizes
const BEAM = 0.56, DECK_Z = 2.35, WALL = 0.26;   // steel frame width, upper deck depth, tray wall

// Where everything ends up for a mechanism frame {minX, maxX, minY, maxY} and a tray {w, d}.
export function stageMetrics(frame, tray) {
  const inB = frame.minY - 0.3, inT = frame.maxY + 0.25, inL = frame.minX - 0.55, inR = frame.maxX + 0.55;
  const W = inR - inL, H = inT - inB, cx = (inL + inR) / 2, cy = (inB + inT) / 2, OW = W + BEAM * 2, OH = H + BEAM * 2;
  const tableY = inB - BEAM - 0.02;               // bench top = foot of the frame
  const top = cy + OH / 2, left = cx - OW / 2, right = cx + OW / 2;
  const lie = Math.sin(TRAY_TILT) * tray.d, lowY = tableY - lie - 0.18, front = DECK_Z + Math.cos(TRAY_TILT) * tray.d;
  const tw = tray.w + 0.7, td = tray.d, V = (x, y, z) => new THREE.Vector3(x, y, z);
  // what the default camera must show
  const corners = [
    V(left, top + 0.25, 0.3), V(right, top + 0.25, 0.3), V(left, tableY, 0.8), V(right, tableY, 0.8),
    V(cx - tw / 2, lowY + lie + 0.5, DECK_Z), V(cx + tw / 2, lowY + lie + 0.5, DECK_Z), V(cx - tw / 2, lowY, front + 0.3), V(cx + tw / 2, lowY, front + 0.3),
  ];
  return { W, H, OW, OH, cx, cy, tableY, top, left, right, lie, lowY, front, tw, td, corners };
}

// Arrange square cells (sides, in tray order) in rows; small neighbours may share a column.
// Every way to break the list into rows is tried, and `score` (the camera distance it needs)
// picks the winner, so parts always appear as large as the level allows.
export function packTray(sides, score) {
  const GAP = 0.34, M = 0.24, n = sides.length;
  let best = null;
  for (let mask = 0; mask < 1 << (n - 1); mask++) {
    const rows = [[]];
    sides.forEach((s, i) => { rows[rows.length - 1].push(i); if (i < n - 1 && mask & (1 << i)) rows.push([]); });
    const laid = rows.map((r) => {
      const depth = Math.max(...r.map((i) => sides[i])), cols = [];
      for (const i of r) {
        const c = cols[cols.length - 1];
        if (c && c.h + GAP + sides[i] <= depth + 0.25) { c.items.push(i); c.h += GAP + sides[i]; c.w = Math.max(c.w, sides[i]); }
        else cols.push({ items: [i], h: sides[i], w: sides[i] });
      }
      return { cols, depth: Math.max(...cols.map((c) => c.h)), w: cols.reduce((a, c) => a + c.w, 0) + GAP * (cols.length - 1) };
    });
    const iw = Math.max(5, ...laid.map((r) => r.w)) + M * 2, id = laid.reduce((a, r) => a + r.depth, 0) + GAP * (laid.length - 1) + M * 2;
    const tray = { w: iw - 0.18, d: id + WALL * 2 }, sc = score(tray) * (1 + 0.01 * laid.length);
    if (!best || sc < best.sc) best = { sc, tray, laid, iw };
  }
  const { tray, laid, iw } = best, cells = new Array(n);
  let y = tray.d - WALL - M;                        // first row at the back
  for (const r of laid) {
    const free = iw - M * 2 - r.w, pad = free / (r.cols.length + 1);
    let x = -iw / 2 + M + pad;
    for (const c of r.cols) {
      const gap = c.items.length > 1 ? (r.depth - c.h) / (c.items.length - 1) + GAP : 0;
      let cy = c.items.length > 1 ? y : y - (r.depth - c.h) / 2;
      for (const i of c.items) { cells[i] = { x: x + c.w / 2, y: cy - sides[i] / 2, w: sides[i] + GAP, h: sides[i] + GAP }; cy -= sides[i] + gap; }
      x += c.w + GAP + pad;
    }
    y -= r.depth + GAP;
  }
  return { ...tray, cells };
}

// ---------------------------------------------------------------- stage
// tray = result of packTray. `group.userData.textures` must be disposed with the level.
export function buildStage(frame, tray, seed = 1) {
  const g = new THREE.Group(), R = seeded(seed), beam = BEAM, deckZ = DECK_Z, wall = WALL;
  const m = stageMetrics(frame, tray), { W, H, OW, OH, cx, cy, tableY, top, left, right, lowY, front, tw, td } = m;

  // ---- slab
  const decal = slabDecal(W, H, R);
  const slab = solid(plate(chippedLoop(W + 0.5, H + 0.5, 0.6, R), [], { depth: 0.5, bevel: 0.09, back: false, z: -0.25 }),
    painted({ pal: 'stone', feel: 'stone', seed: seed * 3 + 1, decal, decalBox: [-W / 2, -H / 2, W, H] }));
  slab.position.set(cx, cy, 0);
  slab.castShadow = false;
  g.add(slab);
  g.userData.textures = [decal];

  // ---- riveted frame
  const fr = new Geo();
  fr.add(plate(chamferLoop(OW, OH, 0.95, 0.09), [chamferLoop(W, H, 0.62, 0.07)], { depth: 0.92, bevel: 0.1, holeBevel: 0.09, z: -0.18, holeWall: 0.6 }));
  fr.add(plate(chamferLoop(OW - 0.3, OH - 0.3, 0.88, 0.06), [chamferLoop(OW - 0.52, OH - 0.52, 0.82, 0.05)], { depth: 0.1, bevel: 0.03, holeBevel: 0.03, z: 0.29 }));
  const bolts = new Geo(), gx = OW / 2 - beam / 2, gy = OH / 2 - beam / 2;
  // gusset plates over the four corners
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const L = 1.75, k = [[-0.27, -0.27], [-L, -0.27], [-L - 0.14, 0], [-L, 0.27], [-0.62, 0.27], [0.27, -0.62], [0.27, -L], [0, -L - 0.14], [-0.27, -L]];
    const pts = k.map(([x, y]) => [x * sx, y * sy]);
    fr.add(plate(roundLoop(sx * sy > 0 ? pts : pts.reverse(), 0.06, 2), [], { depth: 0.12, bevel: 0.045, z: 0.35 }).move(sx * gx, sy * gy, 0).alt(0.0));
    for (const [x, y] of [[-L + 0.12, 0], [-0.95, 0], [0, -L + 0.12], [0, -0.95]]) bolts.add(rivet(0.085).move(sx * (gx + x), sy * (gy + y), 0.4));
  }
  for (const s of [-1, 1]) {
    const n = Math.max(0, Math.floor((OW - 5.2) / 1.5)); for (let i = 0; i < n; i++) bolts.add(rivet(0.07).move(-(OW - 5.2) / 2 + ((OW - 5.2) * (i + 0.5)) / n, s * gy, 0.335));
    const k = Math.max(0, Math.floor((OH - 5.2) / 1.5)); for (let i = 0; i < k; i++) bolts.add(rivet(0.07).move(s * gx, -(OH - 5.2) / 2 + ((OH - 5.2) * (i + 0.5)) / k, 0.335));
  }
  // short feet
  for (const s of [-1, 1]) fr.add(box(1.7, 0.34, 1.7, 0.09).move(s * (OW / 2 - 1.5), -OH / 2 + 0.17, 0.05));
  const steel = solid(fr, painted({ pal: 'frame', feel: 'metal', seed: seed + 11, scale: 0.17, patch: 0.5, tone: 0.13, metal: 0.55 }));
  steel.position.set(cx, cy, 0);
  g.add(steel);
  const boltM = solid(bolts, painted({ pal: 'brass', feel: 'metal', seed: seed + 12, patch: 0.5 }));
  boltM.position.set(cx, cy, 0);
  g.add(boltM);

  // ---- overgrowth on the frame
  const mossSpots = [];
  mossOn(mossSpots, R, 26, (t) => [left + 0.5 + t * t * OW * 0.42, top + 0.02, -0.15], 0.12, 0.27);
  mossOn(mossSpots, R, 12, (t) => [right - 0.6 - t * t * OW * 0.2, top + 0.02, -0.15], 0.1, 0.22);
  mossOn(mossSpots, R, 16, (t) => [left + 0.2 + t * 2.3, tableY + 0.05, 0.75], 0.13, 0.28);
  mossOn(mossSpots, R, 14, (t) => [right - 0.2 - t * 2.0, tableY + 0.05, 0.7], 0.12, 0.26);
  const vx = left + 0.35;
  const v1 = vine([[vx + 2.2, top + 0.12, 0.1], [vx + 1.1, top + 0.3, 0.36], [vx + 0.1, top + 0.1, 0.5], [vx - 0.12, top - 0.9, 0.5], [vx + 0.1, top - 1.9, 0.44], [vx - 0.05, top - 2.7 - R() * 0.7, 0.46]], R);
  const v2 = vine([[right - 1.7, top + 0.1, 0.1], [right - 0.8, top + 0.26, 0.36], [right - 0.2, top + 0.02, 0.5], [right - 0.1, top - 0.8, 0.5], [right - 0.26, top - 1.5 - R() * 0.4, 0.46]], R, { size: 0.54 });
  const leafMat = painted({ pal: 'leaf', feel: 'leaf', seed: 31, side: THREE.DoubleSide });
  g.add(solid(new Geo().add(v1.leaves, v2.leaves), leafMat), solid(new Geo().add(v1.stem, v2.stem), painted({ pal: 'darkWood', feel: 'matte', seed: 32 })));
  g.add(solid(clump(mossSpots, 0.62), painted({ pal: 'moss', feel: 'leaf', seed: 33, scale: 0.9 })));

  // ---- bench: an upper deck of planks, a front board, and the lower deck the tray rests on
  const span = Math.max(OW, tray.w) + 46;
  const planks = new Geo(), planks2 = new Geo();
  const plank = (into, y, z0, z1, th) => {
    // two or three boards per row, butted end to end
    let x = cx - span / 2;
    while (x < cx + span / 2) {
      const len = 13 + R() * 12, d = z1 - z0 - 0.05;
      into.add(box(len - 0.05, th, d, 0.085, 2).rotX((R() - 0.5) * 0.006).move(x + len / 2, y - th / 2 + (R() - 0.5) * 0.035, (z0 + z1) / 2));
      x += len;
    }
  };
  const back = -3.4, rowsUp = 3;
  for (let i = 0; i < rowsUp; i++) plank(i % 2 ? planks2 : planks, tableY, back + ((deckZ - back) * i) / rowsUp, back + ((deckZ - back) * (i + 1)) / rowsUp, 0.55);
  for (let i = 0; i < 8; i++) plank(i % 2 ? planks : planks2, lowY, deckZ - 0.3 + i * 2.7, deckZ - 0.3 + (i + 1) * 2.7, 0.6);
  // front board under the upper deck
  const boards = Math.max(1, Math.round((tableY - 0.55 - lowY) / 1.9));
  for (let i = 0; i < boards; i++) { const h = (tableY - 0.55 - lowY) / boards; planks2.add(box(span, h - 0.04, 0.4, 0.07, 2).move(cx, lowY + h * (i + 0.5), deckZ - 0.42).occ(0.35)); }
  // solid dark core behind the boards, so the seams read as gaps and not as light
  const under = new Geo().add(box(span, tableY - lowY + 2, deckZ - 0.75 - back, 0.02, 1).move(cx, (tableY + lowY) / 2 - 1.15, (deckZ - 0.75 + back) / 2), box(span, 1, 30, 0.02, 1).move(cx, lowY - 0.75, deckZ + 13));
  g.add(solid(under.occ(1), painted({ pal: 'darkWood', feel: 'matte', seed: seed + 43, base: -0.1 }), false));
  const woodA = painted({ pal: 'wood', feel: 'wood', seed: seed + 41, scale: 0.13 }), woodB = painted({ pal: { ...PAL.wood, shade: '#583f42', mid: '#82614d', light: '#b48d6c' }, feel: 'wood', seed: seed + 42, scale: 0.13 });
  g.add(solid(planks, woodA), solid(planks2, woodB));

  // ---- tray: front edge on the lower deck, back edge against the step
  const trayGroup = new THREE.Group();
  trayGroup.position.set(cx, lowY + 0.03, front);
  trayGroup.rotation.x = TRAY_TILT;
  const rim = plate(chamferLoop(tw, td, 0.42, 0.08), [rectLoop(tw - wall * 2, td - wall * 2, 0.16)], { depth: 0.62, bevel: 0.075, holeBevel: 0.06, holeWall: 0.6 }).rotX(-Math.PI / 2).move(0, 0.31, -td / 2);
  const wood = painted({ pal: 'darkWood', feel: 'wood', seed: seed + 51, scale: 0.2 });
  trayGroup.add(solid(rim, wood));
  // lining with a shallow stitched recess per part
  const lining = new Geo();
  lining.add(box(tw - wall * 1.6, 0.16, td - wall * 1.6, 0.04).move(0, 0.12, -td / 2).occ((x, y, z, o) => Math.max(o, 0.35 * edgeShade(x, z + td / 2, tw / 2 - wall, td / 2 - wall))));
  const liningM = solid(lining, painted({ pal: 'slate', feel: 'matte', seed: seed + 52, scale: 0.2, tone: 0.09, patch: 0.5 }), false);
  trayGroup.add(liningM);
  const pads = new Geo();
  for (const c of tray.cells) pads.add(plate(rectLoop(c.w - 0.16, c.h - 0.16, Math.min(0.42, c.w * 0.2)), [rectLoop(c.w - 0.28, c.h - 0.28, Math.min(0.38, c.w * 0.18))], { depth: 0.05, bevel: 0.02, holeBevel: 0.02 }).rotX(-Math.PI / 2).move(c.x, 0.205, -c.y));
  trayGroup.add(solid(pads, painted({ pal: { ...PAL.slate, mid: '#566874', light: '#7c919b', shade: '#38475a' }, feel: 'matte', seed: seed + 53, tone: 0.08 }), false));
  // brass corner guards
  const guards = new Geo();
  for (const sx of [-1, 1]) for (const sz of [0, 1]) {
    guards.add(box(0.95, 0.1, 0.34, 0.04).move(sx * (tw / 2 - 0.58), 0.64, sz ? -td + 0.15 : -0.15), box(0.34, 0.1, 0.95, 0.04).move(sx * (tw / 2 - 0.15), 0.64, sz ? -td + 0.58 : -0.58));
    guards.add(rivet(0.06).rotX(-Math.PI / 2).move(sx * (tw / 2 - 0.86), 0.68, sz ? -td + 0.14 : -0.14), rivet(0.06).rotX(-Math.PI / 2).move(sx * (tw / 2 - 0.14), 0.68, sz ? -td + 0.86 : -0.86));
  }
  trayGroup.add(solid(guards, painted({ pal: 'brass', feel: 'metal', seed: seed + 54, patch: 0.6 })));
  g.add(trayGroup);

  // ---- props on the upper deck, clear of the slab
  const pot = pottedSprout(R); pot.position.set(left - 2.5, tableY, -0.2); pot.rotation.y = R() * 6; g.add(pot);
  const roll = blueprint(R); roll.position.set(left - 5.6, tableY, 0.3); g.add(roll);
  const can = oilCan(); can.position.set(right + 2.4, tableY, 0.1); can.rotation.y = 2.7; can.scale.setScalar(1.08); g.add(can);
  const nuts = looseHardware(R); nuts.position.set(right + 4.6, tableY, 0.9); g.add(nuts);
  const moss2 = [];
  mossOn(moss2, R, 26, (t) => [left - 1 - t * 9, tableY + 0.02, -2.9 + R() * 0.5], 0.16, 0.42);
  mossOn(moss2, R, 26, (t) => [right + 1 + t * 9, tableY + 0.02, -2.9 + R() * 0.5], 0.16, 0.42);
  // along the foot of the ledge, but not where the tray stands
  mossOn(moss2, R, 16, (t) => { const x = (t - 0.5) * span * 0.6; return [cx + x + Math.sign(x || 1) * (tw / 2 + 0.3), lowY + 0.03, deckZ + 0.05]; }, 0.12, 0.3);
  g.add(solid(clump(moss2, 0.55), painted({ pal: 'moss', feel: 'leaf', seed: 34, scale: 0.9 })));

  return { ...m, group: g, trayGroup, traySurfaceY: 0.2 };
}

const edgeShade = (x, y, hw, hh) => { const d = Math.min(hw - Math.abs(x), hh - Math.abs(y)); return Math.max(0, 1 - d / 0.5); };
