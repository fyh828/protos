// Geometry kit for the painted models: rounded outlines, bevelled plates, turned (revolved)
// parts, rounded boxes, tubes and curved sheets. Every geometry carries `aPaint`, which the
// painted material reads:
//   x  edge  0..1  convex bevel, gets a worn highlight
//   y  occ   0..1  painted-in occlusion (grooves, wells, undersides)
//   z  alt   0..1  blends to the material's second palette
import * as THREE from 'three';

const TAU = Math.PI * 2;
const v3 = new THREE.Vector3(), n3 = new THREE.Vector3(), nm = new THREE.Matrix3(), m4 = new THREE.Matrix4();

// ---------------------------------------------------------------- mesh builder
export class Geo {
  constructor() { this.p = []; this.n = []; this.a = []; this.c = null; this.i = []; }
  get count() { return this.p.length / 3; }
  v(x, y, z, nx, ny, nz, edge = 0, occ = 0, alt = 0) {
    this.p.push(x, y, z);
    const l = Math.hypot(nx, ny, nz) || 1;
    this.n.push(nx / l, ny / l, nz / l);
    this.a.push(edge, occ, alt);
    return this.count - 1;
  }
  tri(a, b, c) { this.i.push(a, b, c); return this; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); return this; }

  static from(bg) {
    const g = new Geo(), P = bg.attributes.position, N = bg.attributes.normal;
    for (let i = 0; i < P.count; i++) g.v(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i));
    if (bg.index) for (let i = 0; i < bg.index.count; i++) g.i.push(bg.index.getX(i));
    else for (let i = 0; i < P.count; i++) g.i.push(i);
    return g;
  }

  add(...list) {
    for (const g of list) {
      const o = this.count;
      if (g.c || this.c) {
        if (!this.c) this.c = new Array(o * 3).fill(1);
        const gc = g.c || new Array(g.count * 3).fill(1);
        for (const x of gc) this.c.push(x);
      }
      for (const x of g.p) this.p.push(x);
      for (const x of g.n) this.n.push(x);
      for (const x of g.a) this.a.push(x);
      for (const k of g.i) this.i.push(k + o);
    }
    return this;
  }

  apply(m) {
    nm.getNormalMatrix(m);
    for (let k = 0; k < this.p.length; k += 3) {
      v3.set(this.p[k], this.p[k + 1], this.p[k + 2]).applyMatrix4(m);
      n3.set(this.n[k], this.n[k + 1], this.n[k + 2]).applyMatrix3(nm).normalize();
      this.p[k] = v3.x; this.p[k + 1] = v3.y; this.p[k + 2] = v3.z;
      this.n[k] = n3.x; this.n[k + 1] = n3.y; this.n[k + 2] = n3.z;
    }
    if (m.determinant() < 0) for (let k = 0; k < this.i.length; k += 3) { const t = this.i[k + 1]; this.i[k + 1] = this.i[k + 2]; this.i[k + 2] = t; }
    return this;
  }
  move(x, y, z) { return this.apply(m4.makeTranslation(x, y, z)); }
  rotX(a) { return this.apply(m4.makeRotationX(a)); }
  rotY(a) { return this.apply(m4.makeRotationY(a)); }
  rotZ(a) { return this.apply(m4.makeRotationZ(a)); }
  scale(x, y = x, z = x) { return this.apply(m4.makeScale(x, y, z)); }
  clone() { return new Geo().add(this); }

  // paint data for the whole piece
  alt(v = 1) { for (let k = 2; k < this.a.length; k += 3) this.a[k] = v; return this; }
  occ(v) { for (let k = 1; k < this.a.length; k += 3) this.a[k] = typeof v === 'function' ? v(this.p[k - 1], this.p[k], this.p[k + 1], this.a[k]) : Math.max(this.a[k], v); return this; }
  edge(k0) { for (let k = 0; k < this.a.length; k += 3) this.a[k] *= k0; return this; }
  // per-vertex colour multiplier: fn(x, y, z) -> [r, g, b]
  color(fn) {
    this.c = [];
    for (let k = 0; k < this.p.length; k += 3) this.c.push(...fn(this.p[k], this.p[k + 1], this.p[k + 2]));
    return this;
  }
  // move vertices: fn(vec3) edits in place, then normals are recomputed on request
  warp(fn, renormal = false) {
    for (let k = 0; k < this.p.length; k += 3) {
      v3.set(this.p[k], this.p[k + 1], this.p[k + 2]);
      fn(v3);
      this.p[k] = v3.x; this.p[k + 1] = v3.y; this.p[k + 2] = v3.z;
    }
    if (renormal) {
      const g = this.build();
      g.computeVertexNormals();
      this.n = Array.from(g.attributes.normal.array);
      g.dispose();
    }
    return this;
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('aPaint', new THREE.Float32BufferAttribute(this.a, 3));
    if (this.c) g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    return g;
  }
}

// ---------------------------------------------------------------- 2D outlines
// A loop is a list of {x, y, nx, ny}; the normal points away from the material.
const area = (l) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p.x * q.y - q.x * p.y; }, 0) / 2;

const orient = (loop, ccw) => ((area(loop) > 0) === ccw ? loop : loop.slice().reverse());

// Polygon with rounded corners. pts = [[x, y, radius?], ...]
export function roundLoop(pts, r = 0.05, seg = 3) {
  const n = pts.length, out = [];
  let s2 = 0;
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; s2 += a[0] * b[1] - b[0] * a[1]; }
  const sign = s2 > 0 ? 1 : -1; // outline normals always point outward of the polygon
  for (let i = 0; i < n; i++) {
    const c = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], rad = c[2] ?? r;
    const la = Math.hypot(a[0] - c[0], a[1] - c[1]), lb = Math.hypot(b[0] - c[0], b[1] - c[1]);
    const ux = (a[0] - c[0]) / la, uy = (a[1] - c[1]) / la, vx = (b[0] - c[0]) / lb, vy = (b[1] - c[1]) / lb;
    const ang = Math.acos(Math.max(-1, Math.min(1, ux * vx + uy * vy)));
    const t = Math.min(rad / Math.tan(ang / 2), la * 0.49, lb * 0.49);
    const px = c[0] + ux * t, py = c[1] + uy * t, qx = c[0] + vx * t, qy = c[1] + vy * t;
    for (let k = 0; k <= seg; k++) {
      const s = k / seg, w = 1 - s;
      const x = w * w * px + 2 * w * s * c[0] + s * s * qx, y = w * w * py + 2 * w * s * c[1] + s * s * qy;
      let dx = w * (c[0] - px) + s * (qx - c[0]), dy = w * (c[1] - py) + s * (qy - c[1]);
      const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
      out.push({ x, y, nx: dy * sign, ny: -dx * sign });
    }
  }
  return dedupe(out);
}

function dedupe(loop) {
  return loop.filter((p, i) => { const q = loop[(i + loop.length - 1) % loop.length]; return Math.hypot(p.x - q.x, p.y - q.y) > 1e-5; });
}

// Already smooth outline: normals from neighbouring points. pts = [[x, y], ...]
export function smoothLoop(pts) {
  const n = pts.length;
  let s2 = 0;
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; s2 += a[0] * b[1] - b[0] * a[1]; }
  const sign = s2 > 0 ? 1 : -1;
  return pts.map((p, i) => {
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    return { x: p[0], y: p[1], nx: (dy / l) * sign, ny: (-dx / l) * sign };
  });
}

export function circleLoop(x, y, r, n = 32) {
  return Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; return { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) }; });
}

export const squareLoop = (h, r = 0.02) => roundLoop([[-h, -h], [h, -h], [h, h], [-h, h]], r, 2);
export const rectLoop = (w, h, r, x = 0, y = 0, seg = 4) => roundLoop([[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]], r, seg);
// rectangle with cut corners (the riveted-steel look)
export const chamferLoop = (w, h, c, r = 0.04, x = 0, y = 0) => {
  const a = w / 2, b = h / 2;
  return roundLoop([[-a + c, -b], [a - c, -b], [a, -b + c], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c], [-a, -b + c]].map(([px, py]) => [px + x, py + y]), r, 2);
};
// offset a loop along its normals (d > 0 shrinks the material side)
export const insetLoop = (loop, d) => loop.map((p) => ({ x: p.x - p.nx * d, y: p.y - p.ny * d, nx: p.nx, ny: p.ny }));

// Outline moved inward by d. Where a fillet is tighter than d its points would cross over, so
// that corner becomes a clean mitre instead (a crossed outline cannot be triangulated).
function insetPoints(loop, d) {
  const n = loop.length, out = loop.map((p) => [p.x - p.nx * d, p.y - p.ny * d]);
  if (d < 1e-6) return out;
  const bad = loop.map((p, i) => { const q = loop[(i + 1) % n], a = out[i], b = out[(i + 1) % n]; return (q.x - p.x) * (b[0] - a[0]) + (q.y - p.y) * (b[1] - a[1]) <= 0; });
  const first = bad.indexOf(false);
  if (first < 0) return out;
  for (let k = 0; k < n; k++) {
    const i = (first + 1 + k) % n;
    if (!bad[i]) continue;
    let run = 1;
    while (bad[(i + run) % n]) run++;
    const a = out[(i + n - 1) % n], b = out[i], c = out[(i + run) % n], e = out[(i + run + 1) % n]; // good edges a-b and c-e
    const ux = b[0] - a[0], uy = b[1] - a[1], vx = e[0] - c[0], vy = e[1] - c[1], den = ux * vy - uy * vx;
    const t = Math.abs(den) < 1e-9 ? 1 : ((c[0] - a[0]) * vy - (c[1] - a[1]) * vx) / den;
    const X = [a[0] + ux * t, a[1] + uy * t];
    for (let j = 0; j <= run; j++) out[(i + j) % n] = X;
    k += run;
  }
  return out;
}

// ---------------------------------------------------------------- bevelled plate
// Extrudes an outline (with holes) to `depth`, centred on z = `z`, with rounded bevels.
// `dome` leans the face normals outward so flat faces catch light like a slightly crowned part.
export function plate(outer, holes = [], o = {}) {
  const { depth = 0.4, bevel = 0.05, seg = 3, holeBevel = bevel * 0.6, dome = 0, domeR = 1, z = 0, wall = 0.25, holeWall = 0.55, back = true, faceOcc = 0 } = o;
  const g = new Geo();
  const D = depth / 2;
  // a hole's own normals point into the material, so they are flipped to point into the hole
  const loops = [orient(outer, true), ...holes.map((h) => orient(h, false).map((p) => ({ x: p.x, y: p.y, nx: -p.nx, ny: -p.ny })))];
  const caps = [[], []], capIdx = [[], []];
  const bend = (x, y, nx, ny, nz, e, oc, zz) => g.v(x, y, zz, nx + (dome * x * Math.abs(nz)) / domeR, ny + (dome * y * Math.abs(nz)) / domeR, nz, e, oc);
  loops.forEach((loop, li) => {
    const b = Math.min(li === 0 ? bevel : holeBevel, D * 0.98), wo = li === 0 ? wall : holeWall;
    const rows = [];
    for (let k = back ? 0 : seg; k <= seg; k++) rows.push([(1 - k / seg) * (Math.PI / 2), -1]);
    for (let k = 0; k <= seg; k++) rows.push([(k / seg) * (Math.PI / 2), 1]);
    const start = g.count, N = loop.length;
    rows.forEach(([a, s]) => {
      const zz = z + s * (D - b + b * Math.sin(a)), at = insetPoints(loop, b * (1 - Math.cos(a)));
      for (let i = 0; i < loop.length; i++) {
        const p = loop[i], [x, y] = at[i];
        const occ = a > 1.2 ? faceOcc : s < 0 ? wo * 1.4 : wo * (1 - a / 1.6);
        bend(x, y, p.nx * Math.cos(a), p.ny * Math.cos(a), s * Math.sin(a), Math.sin(2 * a), Math.min(1, occ), zz);
      }
    });
    for (let r = 0; r < rows.length - 1; r++) {
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N, A = start + r * N, B = A + N;
        g.quad(A + i, A + j, B + j, B + i);
      }
    }
    const lastRow = start + (rows.length - 1) * N;
    caps[1].push(loop.map((p, i) => new THREE.Vector2(g.p[(lastRow + i) * 3], g.p[(lastRow + i) * 3 + 1])));
    capIdx[1].push(...loop.map((_, i) => lastRow + i));
    if (back) {
      caps[0].push(loop.map((p, i) => new THREE.Vector2(g.p[(start + i) * 3], g.p[(start + i) * 3 + 1])));
      capIdx[0].push(...loop.map((_, i) => start + i));
    }
  });
  for (const side of back ? [0, 1] : [1]) {
    const faces = THREE.ShapeUtils.triangulateShape(caps[side][0], caps[side].slice(1));
    for (const [a, b, c] of faces) {
      const A = capIdx[side][a], B = capIdx[side][b], C = capIdx[side][c];
      // keep the winding facing outward whatever earcut returned
      const cross = (g.p[B * 3] - g.p[A * 3]) * (g.p[C * 3 + 1] - g.p[A * 3 + 1]) - (g.p[B * 3 + 1] - g.p[A * 3 + 1]) * (g.p[C * 3] - g.p[A * 3]);
      if ((cross > 0) === (side === 1)) g.tri(A, B, C); else g.tri(A, C, B);
    }
  }
  return g;
}

// ---------------------------------------------------------------- turned parts
// Revolves a profile around z. pts = [[r, z, fillet?], ...], walked so that the outside is on
// the right-hand side: up the outer wall, then inward over the top. Convex fillets become worn
// edges, concave ones become occlusion.
export function turned(pts, o = {}) {
  const { r = 0.03, seg = 3, sides = 32, closed = false, sweep = TAU, start = 0 } = o;
  const prof = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const c = pts[i];
    if (!closed && (i === 0 || i === n - 1)) {
      const q = i === 0 ? pts[1] : pts[n - 2], s = i === 0 ? 1 : -1;
      const dx = (q[0] - c[0]) * s, dz = (q[1] - c[1]) * s, l = Math.hypot(dx, dz) || 1;
      prof.push({ r: c[0], z: c[1], nr: dz / l, nz: -dx / l, e: 0, o: 0 });
      continue;
    }
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], rad = c[2] ?? r;
    const la = Math.hypot(a[0] - c[0], a[1] - c[1]) || 1, lb = Math.hypot(b[0] - c[0], b[1] - c[1]) || 1;
    const ux = (a[0] - c[0]) / la, uy = (a[1] - c[1]) / la, vx = (b[0] - c[0]) / lb, vy = (b[1] - c[1]) / lb;
    const ang = Math.acos(Math.max(-1, Math.min(1, ux * vx + uy * vy)));
    const turn = -ux * vy + uy * vx; // > 0: left turn = convex
    const t = Math.min(rad / Math.tan(ang / 2), la * 0.49, lb * 0.49);
    const p = [c[0] + ux * t, c[1] + uy * t], q = [c[0] + vx * t, c[1] + vy * t];
    const sharp = Math.min(1, (Math.PI - ang) / 1.2);
    for (let k = 0; k <= seg; k++) {
      const s = k / seg, w = 1 - s;
      const dx = w * (c[0] - p[0]) + s * (q[0] - c[0]), dz = w * (c[1] - p[1]) + s * (q[1] - c[1]), l = Math.hypot(dx, dz) || 1;
      const bump = Math.sin(s * Math.PI) * sharp;
      prof.push({ r: w * w * p[0] + 2 * w * s * c[0] + s * s * q[0], z: w * w * p[1] + 2 * w * s * c[1] + s * s * q[1], nr: dz / l, nz: -dx / l, e: turn > 0 ? bump : 0, o: turn > 0 ? 0 : 0.35 * sharp + 0.5 * bump });
    }
  }
  const g = new Geo(), full = Math.abs(sweep - TAU) < 1e-6, cols = full ? sides : sides + 1;
  for (const q of prof) for (let i = 0; i < cols; i++) {
    const a = start + (i / sides) * sweep, c = Math.cos(a), s = Math.sin(a);
    g.v(q.r * c, q.r * s, q.z, q.nr * c, q.nr * s, q.nz, q.e, q.o);
  }
  const rows = prof.length;
  for (let k = 0; k < (closed ? rows : rows - 1); k++) for (let i = 0; i < sides; i++) {
    const j = full ? (i + 1) % sides : i + 1, A = k * cols, B = ((k + 1) % rows) * cols;
    g.quad(A + i, A + j, B + j, B + i);
  }
  return g;
}

export const cyl = (r, h, o = {}) => turned([[0, -h / 2], [r, -h / 2], [r, h / 2], [0, h / 2]], { r: Math.min(0.03, r * 0.4, h * 0.3), sides: 20, ...o });
export const ball = (r, o = {}) => { const { w = 20, h = 14 } = o; return Geo.from(new THREE.SphereGeometry(r, w, h)); };
export const ringGeo = (R, r, o = {}) => Geo.from(new THREE.TorusGeometry(R, r, o.tube ?? 10, o.sides ?? 36, o.arc ?? TAU));
// low domed rivet / screw head sitting on z = 0
export const rivet = (r = 0.06) => turned([[r * 1.15, 0, 0], [r, r * 0.35], [r * 0.62, r * 0.75], [0, r * 0.86]], { r: r * 0.35, seg: 2, sides: 10 });

// ---------------------------------------------------------------- rounded box
export function box(w, h, d, r = 0.05, seg = 2) {
  const S = seg * 2 + 1;
  const b = Geo.from(new THREE.BoxGeometry(1, 1, 1, S, S, S));
  r = Math.min(r, w / 2, h / 2, d / 2);
  const hw = w / 2 - r, hh = h / 2 - r, hd = d / 2 - r, half = 0.5 / S;
  const sg = (x) => (x > 0 ? 1 : -1);
  for (let k = 0; k < b.p.length; k += 3) {
    const x = b.p[k], y = b.p[k + 1], z = b.p[k + 2];
    let nx = x - sg(x) * half, ny = y - sg(y) * half, nz = z - sg(z) * half;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    b.p[k] = hw * sg(x) + nx * r; b.p[k + 1] = hh * sg(y) + ny * r; b.p[k + 2] = hd * sg(z) + nz * r;
    b.n[k] = nx; b.n[k + 1] = ny; b.n[k + 2] = nz;
    const s = [Math.abs(nx), Math.abs(ny), Math.abs(nz)].sort((p, q) => q - p);
    b.a[k] = Math.min(1, s[1] * 1.5); b.a[k + 1] = 0; b.a[k + 2] = 0;
  }
  return b;
}

// ---------------------------------------------------------------- tubes and sheets
export function tube(points, radius, o = {}) {
  const { sides = 8, steps = points.length * 6, closed = false, tension = 0.5 } = o;
  const curve = new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p))), closed, 'catmullrom', tension);
  const fr = curve.computeFrenetFrames(steps, closed);
  const g = new Geo();
  for (let k = 0; k <= steps; k++) {
    const s = k / steps, P = curve.getPointAt(s), R = typeof radius === 'function' ? radius(s) : radius;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU, c = Math.cos(a), d = Math.sin(a);
      const nx = c * fr.normals[k].x + d * fr.binormals[k].x, ny = c * fr.normals[k].y + d * fr.binormals[k].y, nz = c * fr.normals[k].z + d * fr.binormals[k].z;
      g.v(P.x + nx * R, P.y + ny * R, P.z + nz * R, nx, ny, nz);
    }
  }
  for (let k = 0; k < steps; k++) for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides, A = k * sides, B = A + sides;
    g.quad(A + i, A + j, B + j, B + i);
  }
  return g;
}

// Curved sheet from fn(u, v) -> [x, y, z], u and v in 0..1. Normals by finite differences.
export function sheet(fn, nu = 8, nv = 12) {
  const g = new Geo(), e = 1e-3, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, p = fn(u, v);
    const uu = u > 0.5 ? -e : e, vv = v > 0.5 ? -e : e;
    a.set(...fn(u + uu, v)).sub(c.set(...p)).multiplyScalar(Math.sign(uu));
    b.set(...fn(u, v + vv)).sub(c).multiplyScalar(Math.sign(vv));
    a.cross(b);
    g.v(p[0], p[1], p[2], a.x, a.y, a.z);
  }
  const W = nu + 1;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) g.quad(j * W + i, j * W + i + 1, (j + 1) * W + i + 1, (j + 1) * W + i);
  return g;
}

// ---------------------------------------------------------------- foliage
// Cluster of squashed blobs: moss, bushes. spots = [[x, y, z, r], ...]
export function clump(spots, squash = 0.6, detail = 1) {
  const g = new Geo();
  const base = new THREE.IcosahedronGeometry(1, detail);
  for (const [x, y, z, r] of spots) {
    const b = Geo.from(base);
    for (let k = 0; k < b.n.length; k++) b.n[k] = b.p[k];
    b.scale(r, r * squash, r).move(x, y, z);
    for (let k = 0; k < b.a.length; k += 3) { const t = (b.p[k + 1] - y) / (r * squash); b.a[k + 1] = Math.max(0, -t * 0.6); }
    g.add(b);
  }
  base.dispose();
  return g;
}
