// Renderer, camera rig, lights, world materials (with the "world saturation" control) and the
// workbench: table, standing backplate, tray.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Colours reserved for interaction states (plan 4.5): cyan = hover / legal preview,
// red = illegal / jam, gold = success / awaken. Nothing else in the scene uses them.
export const STATE = { cyan: 0x35d6e6, red: 0xff3030, gold: 0xffbf2e };

// ---------------------------------------------------------------- world materials
// Every material of the "world" is registered so its colour can be desaturated until the
// L6 flower is repaired. Interaction-state colours are never registered, so cyan / red / gold
// stay readable even in the grey world.
const registry = new Set();
let saturation = 0.35;

function applySat(m) {
  const b = m.userData.base;
  if (!b) return;
  const l = 0.2126 * b.r + 0.7152 * b.g + 0.0722 * b.b;
  m.color.setRGB(l + (b.r - l) * saturation, l + (b.g - l) * saturation, l + (b.b - l) * saturation);
}

export function worldMat(params, Kind = THREE.MeshStandardMaterial) {
  const m = new Kind(params);
  m.userData.base = m.color.clone();
  registry.add(m);
  applySat(m);
  return m;
}

export function cloneWorldMat(m) {
  const c = m.clone();
  c.userData = { base: m.userData.base.clone() };
  registry.add(c);
  applySat(c);
  return c;
}

export function releaseMaterials(root) {
  root.traverse((o) => {
    if (!o.material) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (registry.has(m)) registry.delete(m);
      if (!m.userData.shared) m.dispose();
    }
  });
}

export function setSaturation(s) {
  saturation = s;
  registry.forEach(applySat);
  const bg = document.getElementById('bg');
  if (bg) bg.style.filter = `saturate(${s})`;
}
export const getSaturation = () => saturation;

export const MAT = {
  brass: () => worldMat({ color: 0xc9a050, metalness: 0.85, roughness: 0.32 }),
  steel: () => worldMat({ color: 0xb4bcc6, metalness: 0.9, roughness: 0.28 }),
  shaft: () => worldMat({ color: 0x7d858f, metalness: 0.9, roughness: 0.35 }),
  dark: () => worldMat({ color: 0x2c2723, metalness: 0.3, roughness: 0.6 }),
  wood: () => worldMat({ color: 0x9a6c45, metalness: 0, roughness: 0.75 }),
  darkWood: () => worldMat({ color: 0x6b4529, metalness: 0, roughness: 0.8 }),
  plate: () => worldMat({ color: 0xece2cd, metalness: 0, roughness: 0.92 }),
  felt: () => worldMat({ color: 0x4c6560, metalness: 0, roughness: 1 }),
  ink: () => worldMat({ color: 0x3a3833, metalness: 0, roughness: 0.7 }),
};

// ---------------------------------------------------------------- renderer
export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  const hemi = new THREE.HemisphereLight(0xf6f1e6, 0x5d5044, 1.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.2);
  sun.position.set(-9, 20, 24);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -18; sc.right = 18; sc.top = 18; sc.bottom = -18; sc.near = 1; sc.far = 80;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  scene.add(sun.target);

  const camera = new THREE.PerspectiveCamera(15, 1, 0.5, 2000);
  return { renderer, scene, camera, sun };
}

// ---------------------------------------------------------------- camera rig
// Orbit around a target: azimuth limited to ±60° from the front, pitch 10°-80°.
const DEG = Math.PI / 180;
export class Rig {
  constructor(camera) {
    this.camera = camera;
    this.target = new THREE.Vector3();
    this.az = -15 * DEG; this.el = 26 * DEG; this.dist = 30;
    this.minDist = 8; this.maxDist = 80;
    this.anim = null;
    this.presets = {};
  }
  setPresets(presets) { this.presets = presets; }
  goPreset(name, dur = 0.45) {
    const p = this.presets[name];
    if (p) this.animateTo(p, dur);
  }
  animateTo(p, dur) {
    const from = { az: this.az, el: this.el, dist: this.dist, target: this.target.clone() };
    if (dur <= 0) { this.az = p.az; this.el = p.el; this.dist = p.dist; this.target.copy(p.target); this.apply(); return; }
    this.anim = { from, to: p, t: 0, dur };
  }
  orbit(dx, dy) {
    this.anim = null;
    this.az = THREE.MathUtils.clamp(this.az - dx * 0.006, -60 * DEG, 60 * DEG);
    this.el = THREE.MathUtils.clamp(this.el + dy * 0.006, 10 * DEG, 80 * DEG);
  }
  zoom(sign) {
    this.anim = null;
    this.dist = THREE.MathUtils.clamp(this.dist * (sign > 0 ? 1.1 : 1 / 1.1), this.minDist, this.maxDist);
  }
  update(dt) {
    if (this.anim) {
      const a = this.anim;
      a.t += dt;
      const k = Math.min(1, a.t / a.dur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      this.az = a.from.az + (a.to.az - a.from.az) * e;
      this.el = a.from.el + (a.to.el - a.from.el) * e;
      this.dist = a.from.dist + (a.to.dist - a.from.dist) * e;
      this.target.lerpVectors(a.from.target, a.to.target, e);
      if (k >= 1) this.anim = null;
    }
    this.apply();
  }
  apply() {
    const c = Math.cos(this.el);
    this.camera.position.set(
      this.target.x + this.dist * Math.sin(this.az) * c,
      this.target.y + this.dist * Math.sin(this.el),
      this.target.z + this.dist * Math.cos(this.az) * c,
    );
    this.camera.lookAt(this.target);
  }
}

// ---------------------------------------------------------------- workbench
// frame = {minX, maxX, minY, maxY} of the mechanism in backplate coordinates.
// tray = {w, d} in u. The backplate stands on a raised shelf; the tray sits one step lower
// in front of it so it never hides the bottom of the mechanism.
export const TRAY_TILT = 12 * DEG;
const STEP = 3.0;
export function buildBench(frame, tray) {
  const g = new THREE.Group();
  const tableY = frame.minY - 0.6;   // top of the shelf = foot of the backplate
  const lowY = tableY - STEP;        // top of the front table under the tray
  const plateW = frame.maxX - frame.minX + 2.4;
  const plateH = frame.maxY - tableY + 1.2;
  const cx = (frame.minX + frame.maxX) / 2;
  const wood = MAT.wood();
  const width = Math.max(plateW, tray.w) + 30;

  // raised shelf the backplate stands on, and the lower front table
  const shelfD = 3.2;
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(width, STEP, shelfD), wood);
  shelf.position.set(cx, tableY - STEP / 2, shelfD / 2 - 0.6);
  shelf.receiveShadow = true;
  g.add(shelf);
  const table = new THREE.Mesh(new THREE.BoxGeometry(width, 0.8, 30), wood);
  table.position.set(cx, lowY - 0.4, 12);
  table.receiveShadow = true;
  g.add(table);

  // standing backplate with a darker frame
  const plate = new THREE.Mesh(new THREE.BoxGeometry(plateW, plateH, 0.3), MAT.plate());
  plate.position.set(cx, tableY + plateH / 2, -0.15);
  plate.receiveShadow = true;
  g.add(plate);
  const frameMat = MAT.darkWood();
  const fw = 0.25;
  for (const [w, h, x, y] of [
    [plateW + fw * 2, fw, cx, tableY + plateH + fw / 2],
    [fw, plateH, cx - plateW / 2 - fw / 2, tableY + plateH / 2],
    [fw, plateH, cx + plateW / 2 + fw / 2, tableY + plateH / 2],
  ]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.5), frameMat);
    m.position.set(x, y, -0.1);
    m.castShadow = true;
    g.add(m);
  }
  const foot = new THREE.Mesh(new THREE.BoxGeometry(plateW + fw * 2, 0.3, 0.9), frameMat);
  foot.position.set(cx, tableY + 0.15, 0.15);
  foot.receiveShadow = true;
  g.add(foot);

  // tray: front edge on the low table, back edge slightly raised (TRAY_TILT)
  const trayGroup = new THREE.Group();
  const back = shelfD - 0.6 + 0.4;
  const front = back + tray.d * Math.cos(TRAY_TILT);
  trayGroup.position.set(cx, lowY + 0.02, front);
  trayGroup.rotation.x = TRAY_TILT;
  const trayMat = MAT.darkWood();
  const base = new THREE.Mesh(new THREE.BoxGeometry(tray.w, 0.2, tray.d), trayMat);
  base.position.set(0, 0.1, -tray.d / 2);
  base.receiveShadow = true;
  trayGroup.add(base);
  const felt = new THREE.Mesh(new THREE.BoxGeometry(tray.w - 0.5, 0.04, tray.d - 0.5), MAT.felt());
  felt.position.set(0, 0.22, -tray.d / 2);
  felt.receiveShadow = true;
  trayGroup.add(felt);
  for (const [w, d, x, z] of [
    [tray.w, 0.25, 0, -0.125], [tray.w, 0.25, 0, -tray.d + 0.125],
    [0.25, tray.d, -tray.w / 2 + 0.125, -tray.d / 2], [0.25, tray.d, tray.w / 2 - 0.125, -tray.d / 2],
  ]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, d), trayMat);
    m.position.set(x, 0.25, z);
    m.castShadow = true; m.receiveShadow = true;
    trayGroup.add(m);
  }
  const standH = Math.sin(TRAY_TILT) * tray.d + 0.05;
  const stand = new THREE.Mesh(new THREE.BoxGeometry(tray.w * 0.9, standH, 0.6), trayMat);
  stand.position.set(cx, lowY + standH / 2, back + 0.35);
  g.add(stand);
  g.add(trayGroup);

  // corners of what the default camera must show
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const trayBackY = lowY + Math.sin(TRAY_TILT) * tray.d;
  const corners = [
    V(cx - plateW / 2 - fw, tableY + plateH + fw, 0), V(cx + plateW / 2 + fw, tableY + plateH + fw, 0),
    V(cx - plateW / 2, tableY, 1.5), V(cx + plateW / 2, tableY, 1.5),
    V(cx - tray.w / 2, trayBackY, back), V(cx + tray.w / 2, trayBackY, back),
    V(cx - tray.w / 2, lowY + 0.5, front), V(cx + tray.w / 2, lowY + 0.5, front),
  ];
  return { group: g, trayGroup, tableY, lowY, plateW, plateH, cx, trayFront: front, traySurfaceY: 0.24, corners };
}
