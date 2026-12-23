// Procedural part models: gears with real tooth counts, cams from their lift profile, cranks
// (arm + pin), square shafts, slot collars and the two power sources.
// Every part is built with its mounting hole at the origin and its axis along +z, centred on
// z = 0. The body is 0.4 thick; hubs may stand proud, but stay inside the 0.5 layer pitch.
import * as THREE from 'three';
import { K, camF } from './logic.js';
import { painted, setTint, STATE, PAL } from './paint.js';
import { Geo, plate, turned, cyl, ball, box, rivet, roundLoop, smoothLoop, circleLoop, squareLoop, insetLoop } from './shapes.js';

export { setTint };

const TAU = Math.PI * 2;
const HOLE = 0.155; // half side of the square hole (shaft half side is 0.13)
const geoCache = new Map();
const cached = (key, make) => {
  if (!geoCache.has(key)) { const g = make().build(); g.userData.shared = true; geoCache.set(key, g); }
  return geoCache.get(key);
};

// ---------------------------------------------------------------- outlines
// Trapezoid teeth, tooth 0 centred on +x (gear phases rely on this). Wider than an involute;
// the largest overlap between meshing gears is 0.028, hidden inside the 0.055 bevel.
function toothLoop(z) {
  const r = (z * K.M) / 2, ro = r + K.M, rr = r - 0.29, p = TAU / z, raw = [];
  for (let i = 0; i < z; i++) {
    for (const [rad, h, f] of [[rr, -0.35, 0.09], [ro, -0.15, 0.07], [ro, 0.15, 0.07], [rr, 0.35, 0.09]]) {
      const a = (i + h) * p;
      raw.push([rad * Math.cos(a), rad * Math.sin(a), f]);
    }
  }
  return roundLoop(raw, 0.05, 3);
}

function camLoop(def, n = 168) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const u = i / n, rho = def.rb + def.h * camF(def.profile, u);
    pts.push([rho * Math.cos(TAU * u), rho * Math.sin(TAU * u)]);
  }
  return smoothLoop(pts);
}

// distance from a point to an outline
const bandDepth = (loop, x, y) => { let m = 9; for (const p of loop) m = Math.min(m, Math.hypot(p.x - x, p.y - y)); return m; };

// tear-drop arm from the hub (radius a at the origin) to the pin end (radius b at y = len)
function armLoop(len, a, b, waist = 0.8) {
  const pts = [], arc = (cx, cy, r, d0, d1, n) => { for (let i = 0; i <= n; i++) { const t = ((d0 + ((d1 - d0) * i) / n) * Math.PI) / 180; pts.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); } };
  const h = 34, k = 20;
  const side = (s) => {
    const x0 = a * Math.cos((h * Math.PI) / 180), y0 = a * Math.sin((h * Math.PI) / 180);
    const x1 = b * Math.cos((k * Math.PI) / 180), y1 = len - b * Math.sin((k * Math.PI) / 180);
    const xm = Math.min(x0, x1) * waist, ym = (y0 + y1) / 2, n = 8, out = [];
    for (let i = 1; i < n; i++) { const t = i / n, w = 1 - t; out.push([s * (w * w * x0 + 2 * w * t * xm + t * t * x1), w * w * y0 + 2 * w * t * ym + t * t * y1]); }
    return s > 0 ? out : out.reverse();
  };
  arc(0, 0, a, 180 - h, 360 + h, 22);
  if (len > a) pts.push(...side(1));
  arc(0, len, b, -k, 180 + k, 16);
  if (len > a) pts.push(...side(-1));
  return smoothLoop(pts);
}

// ---------------------------------------------------------------- part geometry
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bore = () => circleLoop(0, 0, 0.226, 24); // clearance behind a hub, so the square hole goes right through

// Flat ring on both faces whose occlusion runs from o0 (inner edge) to o1 (outer edge).
function shadeRing(r0, r1, z, o0, o1, dome, domeR) {
  const g = new Geo(), N = 48, steps = 3;
  for (const s of [1, -1]) {
    const base = g.count;
    for (let k = 0; k <= steps; k++) for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU, t = k / steps, r = r0 + (r1 - r0) * t, x = r * Math.cos(a), y = r * Math.sin(a);
      g.v(x, y, s * z, (dome * x) / domeR, (dome * y) / domeR, s, 0, o0 + (o1 - o0) * t);
    }
    for (let k = 0; k < steps; k++) for (let i = 0; i < N; i++) {
      const j = (i + 1) % N, A = base + k * N, B = A + N;
      if (s > 0) g.quad(A + i, B + i, B + j, A + j); else g.quad(A + i, A + j, B + j, B + i);
    }
  }
  return g;
}

const hub = (r, depth = 0.49) => plate(circleLoop(0, 0, r, 36), [squareLoop(HOLE)], { depth, bevel: 0.05, holeBevel: 0.022, dome: 0.3, domeR: r });

export function gearGeometry(z) {
  return cached('gear' + z, () => {
    const g = new Geo(), R = (z * K.M) / 2;
    const dome = { dome: 0.26, domeR: R };
    const web = { 8: 0.48, 12: 0.94, 16: 1.38, 24: 2.28 }[z] ?? R * 0.7;
    const hubR = { 8: 0.42, 12: 0.5, 16: 0.56, 24: 0.7 }[z] ?? 0.5;
    g.add(plate(toothLoop(z), [circleLoop(0, 0, web, 48)], { depth: K.THICK, bevel: 0.055, holeBevel: 0.04, holeWall: 0.6, wall: 0.42, ...dome }));
    const windows = [];
    if (z === 16) for (let i = 0; i < 5; i++) { const a = ((i + 0.5) / 5) * TAU; windows.push(circleLoop(0.955 * Math.cos(a), 0.955 * Math.sin(a), 0.245, 24)); }
    if (z >= 24) {
      const n = 6, r0 = 0.98, r1 = 2.02, gap = 0.17; // six spokes
      for (let i = 0; i < n; i++) {
        const c = ((i + 0.5) / n) * TAU, pts = [];
        const h1 = Math.PI / n - Math.asin(gap / r1), h0 = Math.PI / n - Math.asin(gap / r0);
        for (let k = 0; k <= 8; k++) { const a = c - h1 + (2 * h1 * k) / 8; pts.push([r1 * Math.cos(a), r1 * Math.sin(a), k === 0 || k === 8 ? 0.13 : 0.3]); }
        for (let k = 0; k <= 4; k++) { const a = c + h0 - (2 * h0 * k) / 4; pts.push([r0 * Math.cos(a), r0 * Math.sin(a), k === 0 || k === 4 ? 0.11 : 0.3]); }
        windows.push(roundLoop(pts, 0.1, 3));
      }
    }
    // recessed web: painted-in shade where it meets the rim and the hub
    const fz = 0.125, a0 = hubR + 0.02, a1 = web + 0.02;
    if (z === 8) g.add(shadeRing(0.3, a1, fz, 1, 1, dome.dome, R));
    else {
      // the rings lie a hair above the windowed web and overlap it, so no seam shows
      const m0 = { 12: 0.74, 16: 0.66 }[z] ?? a0 + 0.14, m1 = z === 12 ? m0 : a1 - 0.16, up = fz + 0.002;
      g.add(shadeRing(0.3, m0, up, 1, 0.12, dome.dome, R), shadeRing(m1, a1, up, 0.12, 0.85, dome.dome, R));
      if (m1 > m0) g.add(plate(circleLoop(0, 0, m1 + 0.03, 48), [circleLoop(0, 0, m0 - 0.06, 48), ...windows], { depth: fz * 2, bevel: 0.004, holeBevel: 0.04, holeWall: 0.55, faceOcc: 0.12, seg: 2, ...dome }));
    }
    g.add(hub(hubR));
    return g;
  });
}

export function camGeometry(profile, rb, h) {
  return cached(`cam-${profile}-${rb}-${h}`, () => {
    const g = new Geo(), out = camLoop({ profile, rb, h }), dome = { dome: 0.24, domeR: rb + h };
    g.add(plate(out, [insetLoop(out, 0.24)], { depth: K.THICK, bevel: 0.06, holeBevel: 0.05, wall: 0.38, holeWall: 0.6, ...dome }));
    // dished face: an occluded band follows the outline, so the profile reads twice
    g.add(plate(insetLoop(out, 0.21), [insetLoop(out, 0.36)], { depth: 0.274, bevel: 0.002, holeBevel: 0.002, seg: 1, ...dome }).occ((x, y) => 0.9 - 0.75 * smooth(0, 0.14, bandDepth(out, x, y) - 0.21)));
    g.add(plate(insetLoop(out, 0.33), [circleLoop(0, 0, 0.58, 40)], { depth: 0.27, bevel: 0.002, holeBevel: 0.002, faceOcc: 0.15, seg: 1, ...dome }));
    g.add(shadeRing(0.3, 0.62, 0.138, 1, 0.15, dome.dome, dome.domeR));
    g.add(hub(0.47));
    return g;
  });
}

export function crankGeometry(rc) {
  return cached('crank' + rc, () => {
    const g = new Geo(), arm = armLoop(rc, 0.42, 0.285, 0.82);
    const dome = { dome: 0.2, domeR: rc };
    g.add(plate(arm, [bore()], { depth: 0.27, bevel: 0.05, wall: 0.35, faceOcc: 0.3, ...dome }));
    g.add(plate(insetLoop(arm, 0.085), [bore()], { depth: 0.335, bevel: 0.035, ...dome }));
    g.add(hub(0.36, 0.43));
    g.add(cyl(0.215, 0.38, { r: 0.04, sides: 28 }).move(0, rc, 0));
    // pin: collar, shank and a domed head; the rod or leg hangs on it at z = 0.25
    g.add(turned([[0.12, 0.15], [0.12, 0.31], [0.155, 0.315], [0.15, 0.36], [0, 0.385]], { r: 0.02, sides: 20 }).move(0, rc, 0).alt(1));
    return g;
  });
}

export function partGeometry(def) {
  if (def.kind === 'gear') return gearGeometry(def.z);
  if (def.kind === 'cam') return camGeometry(def.profile, def.rb, def.h);
  return crankGeometry(def.rc);
}

// Bounds of a part around its hole at rot 0, for packing the tray.
export function partBounds(def) {
  const g = partGeometry(def);
  if (!g.boundingBox) g.computeBoundingBox();
  const b = g.boundingBox;
  return { minX: b.min.x, maxX: b.max.x, minY: b.min.y, maxY: b.max.y };
}

const partMat = (metal, seed) => painted(metal === 'steel'
  ? { pal: 'steel', alt: 'brass', feel: 'metal', seed }
  : { pal: 'brass', alt: 'steel', feel: 'metal', seed });

// fills the square hole for picking only (never drawn)
const pickDiscGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.42, 12).rotateX(Math.PI / 2);
const pickDiscMat = new THREE.MeshBasicMaterial({ visible: false });
pickDiscMat.userData.shared = pickDiscGeo.userData.shared = true;

const solid = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; return m; };

// Build a part. Returns an Object3D whose child `userData.body` is rotated about z for
// the part's own angle (rot / gear phase / shaft angle).
export function createPartMesh(def, metal, seed = 1) {
  const outer = new THREE.Group(), body = new THREE.Group();
  outer.add(body);
  const mat = partMat(metal, seed);
  body.add(solid(partGeometry(def), mat));
  const disc = new THREE.Mesh(pickDiscGeo, pickDiscMat);
  body.add(disc);
  outer.userData = { body, mats: [mat], def };
  return outer;
}

// ---------------------------------------------------------------- glassy preview / ghost material
// Light that gathers on edges, so an overlapping translucent shape still reads as one solid.
export function glassMaterial(hex, o = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(hex) }, uOpacity: { value: o.opacity ?? 0.5 }, uRim: { value: o.rim ?? 1 }, uFill: { value: o.fill ?? 0.45 } },
    vertexShader: /* glsl */`
      attribute vec3 aPaint;
      varying vec3 vN, vV; varying float vE;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalMatrix * normal; vV = -mv.xyz; vE = aPaint.x;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uOpacity, uRim, uFill;
      varying vec3 vN, vV; varying float vE;
      void main() {
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        float ndv = clamp(dot(n, normalize(vV)), 0.0, 1.0);
        float rim = pow(1.0 - ndv, 1.6), top = 0.5 + 0.5 * n.y;
        float e = clamp(vE, 0.0, 1.0);
        float a = uFill * (0.75 + 0.5 * top) + uRim * (rim * 0.85 + e * 0.55);
        gl_FragColor = vec4(uColor * (0.75 + 0.55 * top + 0.9 * e * uRim + 0.5 * rim), clamp(a, 0.0, 1.0) * uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: o.side ?? THREE.FrontSide, depthTest: o.depthTest ?? true,
  });
  return m;
}
export const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
depthOnly.userData.shared = true;

// Placement preview at the real slot position: cyan when it fits, red when it does not.
export function createGhostMesh(def) {
  const mat = glassMaterial(STATE.cyan, { opacity: 0.85, fill: 0.5 });
  const outer = new THREE.Group(), body = new THREE.Group();
  outer.add(body);
  const geo = partGeometry(def);
  const pre = new THREE.Mesh(geo, depthOnly), skin = new THREE.Mesh(geo, mat);
  pre.renderOrder = 5; skin.renderOrder = 6;
  body.add(pre, skin);
  outer.userData = {
    body, mat, def,
    setLegal(ok) { mat.uniforms.uColor.value.setHex(ok ? STATE.cyan : STATE.red); mat.uniforms.uFill.value = ok ? 0.5 : 0.62; },
  };
  return outer;
}

// ---------------------------------------------------------------- shafts and slots
export function createShaft(length) {
  const g = plate(squareLoop(0.13, 0.03), [], { depth: length + 0.05, bevel: 0.045, wall: 0.05 });
  const m = solid(g.build(), painted({ pal: 'shaft', feel: 'metal', seed: 21, patch: 0.4 }));
  m.position.z = length / 2 - 0.025;
  return m;
}

// flange where a shaft leaves the slab (flat: the first layer's hub sits 0.055 above the slab)
export function createBearing() {
  const g = new Geo();
  g.add(turned([[0.66, 0], [0.62, 0.035], [0.4, 0.045], [0.36, 0.02], [0, 0.02]], { r: 0.02, sides: 40 }));
  for (let i = 0; i < 4; i++) { const a = (i + 0.5) * (TAU / 4); g.add(rivet(0.052).move(0.53 * Math.cos(a), 0.53 * Math.sin(a), 0.03)); }
  g.occ((x, y, z, o) => (Math.hypot(x, y) < 0.37 ? 0.9 : o));
  const m = solid(g.build(), painted({ pal: 'iron', feel: 'metal', seed: 5, patch: 0.5 }));
  m.castShadow = false;
  return m;
}

// An empty slot: the same dark iron collar everywhere. It says "something can go here", no more.
export function createCollar() {
  const geo = cached('collar', () => new Geo()
    .add(turned([[0.43, -0.1], [0.43, 0.1], [0.215, 0.1], [0.215, -0.1]], { closed: true, r: 0.035, sides: 36 }))
    .add(turned([[0.36, 0.09], [0.36, 0.125], [0.27, 0.125], [0.27, 0.09]], { r: 0.015, sides: 36 })));
  const m = solid(geo, painted({ pal: { ...PAL.iron, light: '#8b8b9f', spec: '#d6d9e8' }, feel: 'metal', seed: 9, edge: 1.5, patch: 0.2 }));
  return m;
}

export function createSlotHit() {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(0.6, 0.6, K.THICK, 20).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: STATE.cyan, transparent: true, opacity: 0, depthWrite: false }),
  );
  m.renderOrder = 7;
  return m;
}

// ---------------------------------------------------------------- power sources
// The power source sits at the front end of the power shaft and turns with it.
export function createPower(type) {
  const g = new THREE.Group();
  if (type === 'windUpKey') {
    const key = cached('windUpKey', () => {
      const k = new Geo();
      // stem with turned rings
      k.add(turned([[0.21, 0], [0.21, 0.09], [0.13, 0.11], [0.13, 0.36], [0.19, 0.39], [0.19, 0.47], [0, 0.5]], { r: 0.025, sides: 24 }));
      // butterfly bow
      const lobe = (s) => { const p = []; for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU, r = 0.4 * (1 + 0.1 * Math.cos(a * 2 + 0.4 * s)); p.push([s * 0.47 + r * Math.cos(a) * 1.05, r * Math.sin(a) * 0.96]); } return smoothLoop(p); };
      for (const s of [-1, 1]) k.add(plate(lobe(s), [circleLoop(s * 0.49, 0, 0.19, 24)], { depth: 0.15, bevel: 0.06, holeBevel: 0.05, dome: 0.35, domeR: 0.6, wall: 0.2 }).move(0, 0, 0.6));
      k.add(box(0.4, 0.26, 0.17, 0.05).move(0, 0, 0.6));
      k.add(turned([[0.13, 0.68], [0.12, 0.72], [0, 0.745]], { r: 0.03, sides: 18 }).alt(1));
      return k;
    });
    g.add(solid(key, painted({ pal: 'brass', alt: 'steel', feel: 'metal', seed: 33 })));
  } else {
    const arm = cached('handCrank', () => {
      const a = new Geo(), out = armLoop(1.35, 0.36, 0.235, 0.72);
      a.add(plate(out, [], { depth: 0.17, bevel: 0.05, dome: 0.2, domeR: 1.2, wall: 0.3 }).move(0, 0, 0.13));
      a.add(plate(insetLoop(out, 0.08), [], { depth: 0.22, bevel: 0.03, dome: 0.2, domeR: 1.2 }).move(0, 0, 0.135));
      a.add(turned([[0.27, 0.2], [0.26, 0.29], [0.14, 0.32], [0.12, 0.36], [0, 0.375]], { r: 0.03, sides: 28 }).alt(1)); // brass cap nut
      a.add(turned([[0.075, 0.2], [0.075, 0.98]], { r: 0.01, sides: 14 }).move(0, 1.35, 0));
      a.add(turned([[0.17, 0.23], [0.17, 0.3], [0.13, 0.31]], { r: 0.02, sides: 24 }).move(0, 1.35, 0).alt(1)); // ferrule
      a.add(turned([[0.12, 0.95], [0.12, 1.0], [0, 1.03]], { r: 0.025, sides: 20 }).move(0, 1.35, 0).alt(1));
      return a;
    });
    const grip = cached('handGrip', () => turned([[0.125, 0.3], [0.15, 0.34], [0.155, 0.44], [0.195, 0.6, 0.2], [0.21, 0.76, 0.2], [0.175, 0.9, 0.1], [0.12, 0.965], [0, 0.97]], { r: 0.05, seg: 4, sides: 26 }).move(0, 1.35, 0));
    g.add(solid(arm, painted({ pal: 'steel', alt: 'brass', feel: 'metal', seed: 41 })));
    g.add(solid(grip, painted({ pal: { deep: '#3a2024', shade: '#743d2e', mid: '#a9623c', light: '#d99a63', spec: '#ffdca8', patchA: '#8b4d3a', patchB: '#bb7a45' }, feel: 'enamel', seed: 43, patch: 0.4 })));
  }
  // invisible hit volume that follows the handle and its hub, so the gear behind stays clickable
  const hit = new THREE.Group();
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const boxes = type === 'windUpKey'
    ? [[1.9, 0.95, 0.5, 0, 0, 0.62], [0.5, 0.5, 0.6, 0, 0, 0.3]]
    : [[0.5, 1.1, 0.3, 0, 0.85, 0.14], [0.65, 0.65, 0.9, 0, 1.35, 0.55], [0.7, 0.7, 0.4, 0, 0, 0.2]];
  for (const [w, h, d, x, y, z] of boxes) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hitMat);
    m.position.set(x, y, z);
    m.userData.isPowerHit = true;
    hit.add(m);
  }
  g.add(hit);
  g.userData.hit = hit;
  return g;
}

export { Geo, ball };
