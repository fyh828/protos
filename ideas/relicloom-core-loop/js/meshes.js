// Procedural part meshes: gears with real tooth counts, cams from their lift profile,
// cranks (arm + pin), square shafts, slot collars and the two power sources.
// Every part is built with its mounting hole at the origin and its axis along +z,
// centred on z = 0 (thickness 0.4).
import * as THREE from 'three';
import { K, camF } from './logic.js';
import { MAT, cloneWorldMat, STATE } from './scene.js';

const HOLE = 0.155; // half side of the square hole (shaft half side is 0.13)
const geoCache = new Map();

function squareHole() {
  const h = new THREE.Path();
  h.moveTo(-HOLE, -HOLE); h.lineTo(HOLE, -HOLE); h.lineTo(HOLE, HOLE); h.lineTo(-HOLE, HOLE); h.lineTo(-HOLE, -HOLE);
  return h;
}

function circleHole(x, y, r) {
  const h = new THREE.Path();
  h.absarc(x, y, r, 0, Math.PI * 2, true);
  return h;
}

function extrude(shape, depth) {
  const bevel = 0.03;
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: depth - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: 0.025,
    bevelSegments: 1, curveSegments: 24,
  });
  g.translate(0, 0, -depth / 2 + bevel);
  g.computeVertexNormals();
  return g;
}

export function gearGeometry(z) {
  const key = 'gear' + z;
  if (geoCache.has(key)) return geoCache.get(key);
  const r = (z * K.M) / 2, ro = r + K.M, rr = r - 0.3;
  const p = (Math.PI * 2) / z;
  const s = new THREE.Shape();
  for (let i = 0; i < z; i++) {
    const c = i * p; // tooth i centred on angle c (tooth 0 points along +x)
    const pts = [
      [rr, c - 0.5 * p], [rr, c - 0.36 * p], [rr, c - 0.27 * p],
      [ro, c - 0.13 * p], [ro, c + 0.13 * p],
      [rr, c + 0.27 * p], [rr, c + 0.36 * p],
    ];
    pts.forEach(([rad, a], j) => {
      const x = rad * Math.cos(a), y = rad * Math.sin(a);
      if (i === 0 && j === 0) s.moveTo(x, y); else s.lineTo(x, y);
    });
  }
  s.closePath();
  s.holes.push(squareHole());
  if (z >= 16) {
    const n = z >= 24 ? 6 : 4;
    const hr = z >= 24 ? 0.5 : 0.3, at = z >= 24 ? 1.55 : 0.98;
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) * (Math.PI * 2 / n);
      s.holes.push(circleHole(at * Math.cos(a), at * Math.sin(a), hr));
    }
  }
  const g = extrude(s, K.THICK);
  geoCache.set(key, g);
  return g;
}

export function camGeometry(profile, rb, h) {
  const key = `cam-${profile}-${rb}-${h}`;
  if (geoCache.has(key)) return geoCache.get(key);
  const s = new THREE.Shape();
  const N = 240;
  for (let i = 0; i < N; i++) {
    const u = i / N;
    const rho = rb + h * camF(profile, u);
    const x = rho * Math.cos(2 * Math.PI * u), y = rho * Math.sin(2 * Math.PI * u);
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  s.closePath();
  s.holes.push(squareHole());
  const g = extrude(s, K.THICK);
  geoCache.set(key, g);
  return g;
}

export function crankGeometry(rc) {
  const key = 'crank' + rc;
  if (geoCache.has(key)) return geoCache.get(key);
  const rh = 0.36, re = 0.3;
  const s = new THREE.Shape();
  s.moveTo(-rh, 0);
  s.lineTo(-re, rc);
  s.absarc(0, rc, re, Math.PI, 0, true);
  s.lineTo(rh, 0);
  s.absarc(0, 0, rh, 0, Math.PI, true);
  s.holes.push(squareHole());
  const g = extrude(s, 0.3);
  geoCache.set(key, g);
  return g;
}

const pinGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.3, 16).rotateX(Math.PI / 2);
// fills the square hole for picking only (never drawn)
const pickDiscGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.42, 12).rotateX(Math.PI / 2);
const pickDiscMat = new THREE.MeshBasicMaterial({ visible: false });
pickDiscMat.userData.shared = true;

// Build a part. Returns an Object3D whose child `userData.body` is rotated about z for
// the part's own angle (rot / gear phase / shaft angle).
export function createPartMesh(def, metal) {
  const outer = new THREE.Group();
  const body = new THREE.Group();
  outer.add(body);
  const mat = metal === 'steel' ? MAT.steel() : MAT.brass();
  const mats = [mat];
  let mesh;
  if (def.kind === 'gear') {
    mesh = new THREE.Mesh(gearGeometry(def.z), mat);
  } else if (def.kind === 'cam') {
    mesh = new THREE.Mesh(camGeometry(def.profile, def.rb, def.h), mat);
  } else {
    mesh = new THREE.Mesh(crankGeometry(def.rc), mat);
    const pin = new THREE.Mesh(pinGeo, mat);
    pin.position.set(0, def.rc, 0.25);
    pin.castShadow = true;
    body.add(pin);
  }
  mesh.castShadow = true; mesh.receiveShadow = true;
  body.add(mesh);
  const disc = new THREE.Mesh(pickDiscGeo, pickDiscMat);
  disc.castShadow = false;
  body.add(disc);
  outer.userData = { body, mats, def };
  return outer;
}

// Translucent copy used for the placement preview and the "watch goal" ghost.
export function createGhostMesh(def) {
  const mat = new THREE.MeshBasicMaterial({ color: STATE.cyan, transparent: true, opacity: 0.5, depthWrite: false });
  const outer = new THREE.Group();
  const body = new THREE.Group();
  outer.add(body);
  let geo;
  if (def.kind === 'gear') geo = gearGeometry(def.z);
  else if (def.kind === 'cam') geo = camGeometry(def.profile, def.rb, def.h);
  else {
    geo = crankGeometry(def.rc);
    const pin = new THREE.Mesh(pinGeo, mat);
    pin.position.set(0, def.rc, 0.25);
    body.add(pin);
  }
  body.add(new THREE.Mesh(geo, mat));
  outer.userData = { body, mat, def };
  outer.renderOrder = 5;
  return outer;
}

// ---------------------------------------------------------------- tints
// Emissive tint on a part or any group of world meshes: null clears it.
export function setTint(obj, color, intensity = 0.6) {
  obj.traverse((o) => {
    if (!o.isMesh || !o.material || !o.material.emissive) return;
    if (color == null) { o.material.emissive.setHex(0x000000); o.material.emissiveIntensity = 1; }
    else { o.material.emissive.setHex(color); o.material.emissiveIntensity = intensity; }
  });
}

// Give every mesh under obj its own material clone so it can be tinted alone.
export function ownMaterials(obj) {
  obj.traverse((o) => {
    if (o.isMesh && o.material && o.material.userData && o.material.userData.base) o.material = cloneWorldMat(o.material);
  });
}

// ---------------------------------------------------------------- shafts and slots
export function createShaft(length) {
  const g = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, length + 0.05), MAT.shaft());
  g.position.z = length / 2 - 0.025;
  g.castShadow = true;
  return g;
}

export function createBearing() {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.14, 24).rotateX(Math.PI / 2), MAT.dark());
  m.position.z = 0.07;
  m.receiveShadow = true;
  return m;
}

const collarGeo = new THREE.TorusGeometry(0.3, 0.05, 10, 28);
export function createCollar() {
  const m = new THREE.Mesh(collarGeo, MAT.dark());
  return m;
}

export function createSlotHit() {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(0.6, 0.6, K.THICK, 20).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: STATE.cyan, transparent: true, opacity: 0, depthWrite: false }),
  );
  m.renderOrder = 6;
  return m;
}

// ---------------------------------------------------------------- power sources
// The power source sits at the front end of the power shaft and turns with it.
export function createPower(type) {
  const g = new THREE.Group();
  const steel = MAT.steel(), brass = MAT.brass(), wood = MAT.wood();
  if (type === 'windUpKey') {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.55, 16).rotateX(Math.PI / 2), brass);
    stem.position.z = 0.28;
    g.add(stem);
    const loops = [];
    for (const x of [-0.42, 0.42]) {
      const sh = new THREE.Shape();
      sh.absarc(x, 0, 0.38, 0, Math.PI * 2, false);
      sh.holes.push(circleHole(x, 0, 0.18));
      loops.push(sh);
    }
    for (const sh of loops) {
      const m = new THREE.Mesh(extrude(sh, 0.14), brass);
      m.position.z = 0.6;
      m.castShadow = true;
      g.add(m);
    }
  } else {
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.22, 20).rotateX(Math.PI / 2), steel);
    hub.position.z = 0.11;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.5, 0.16), steel);
    arm.position.set(0, 0.7, 0.14);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.75, 16).rotateX(Math.PI / 2), wood);
    knob.position.set(0, 1.35, 0.55);
    for (const m of [hub, arm, knob]) { m.castShadow = true; g.add(m); }
  }
  // invisible hit volume around the handle only, so the gear behind it stays clickable
  const hit = new THREE.Group();
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const boxes = type === 'windUpKey'
    ? [[1.9, 0.95, 0.5, 0, 0, 0.62], [0.5, 0.5, 0.6, 0, 0, 0.3]]
    : [[0.5, 1.1, 0.3, 0, 0.85, 0.14], [0.65, 0.65, 0.9, 0, 1.35, 0.55]];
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
