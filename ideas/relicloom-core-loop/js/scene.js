// Renderer, key light and camera rig.
import * as THREE from 'three';
import { Pipeline } from './post.js';

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping; // the painted palettes are the final colours; post.js grades
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const pipeline = new Pipeline(renderer);
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.025;
  sun.shadow.radius = 3.2;
  scene.add(sun, sun.target);
  const camera = new THREE.PerspectiveCamera(17, 1, 1, 400);
  return { renderer, pipeline, scene, camera, sun };
}

// Aim the key light at a sphere (centre, radius) so the shadow map covers just what is in view.
export function fitLight(sun, center, radius) {
  const dir = new THREE.Vector3(-0.30, 0.66, 0.69).normalize();
  sun.target.position.copy(center);
  sun.position.copy(center).addScaledVector(dir, radius * 2 + 10);
  const s = sun.shadow.camera;
  s.left = s.bottom = -radius; s.right = s.top = radius; s.near = 1; s.far = radius * 4 + 20;
  s.updateProjectionMatrix();
  sun.shadow.radius = Math.max(1.6, 62 / radius); // same softness in world units on every level
}

// ---------------------------------------------------------------- camera rig
// Orbit around a target: azimuth limited to ±60° from the front, pitch 10°-80°. Motion is
// damped, and the view leans a touch toward the pointer for depth.
const DEG = Math.PI / 180;
export class Rig {
  constructor(camera) {
    this.camera = camera;
    this.target = new THREE.Vector3();
    this.az = -15 * DEG; this.el = 26 * DEG; this.dist = 30;
    this.goal = { az: this.az, el: this.el, dist: this.dist };
    this.minDist = 8; this.maxDist = 80;
    this.anim = null;
    this.presets = {};
    this.lean = { x: 0, y: 0, tx: 0, ty: 0 };
    this.leanAmount = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 1;
  }
  setPresets(presets) { this.presets = presets; }
  goPreset(name, dur = 0.55) { const p = this.presets[name]; if (p) this.animateTo(p, dur); }
  animateTo(p, dur) {
    this.goal = { az: p.az, el: p.el, dist: p.dist };
    if (dur <= 0) { this.anim = null; this.az = p.az; this.el = p.el; this.dist = p.dist; this.target.copy(p.target); this.apply(); return; }
    this.anim = { from: { az: this.az, el: this.el, dist: this.dist, target: this.target.clone() }, to: p, t: 0, dur };
  }
  orbit(dx, dy) {
    this.stop();
    this.goal.az = THREE.MathUtils.clamp(this.goal.az - dx * 0.006, -60 * DEG, 60 * DEG);
    this.goal.el = THREE.MathUtils.clamp(this.goal.el + dy * 0.006, 10 * DEG, 80 * DEG);
  }
  zoom(sign) {
    this.stop();
    this.goal.dist = THREE.MathUtils.clamp(this.goal.dist * (sign > 0 ? 1.1 : 1 / 1.1), this.minDist, this.maxDist);
  }
  stop() { if (this.anim) { this.anim = null; this.goal = { az: this.az, el: this.el, dist: this.dist }; } }
  leanTo(x, y) { this.lean.tx = x * this.leanAmount; this.lean.ty = y * this.leanAmount; } // the backdrop reads lean too
  update(dt) {
    if (this.anim) {
      const a = this.anim;
      a.t += dt;
      const k = Math.min(1, a.t / a.dur), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      this.az = a.from.az + (a.to.az - a.from.az) * e;
      this.el = a.from.el + (a.to.el - a.from.el) * e;
      this.dist = a.from.dist + (a.to.dist - a.from.dist) * e;
      this.target.lerpVectors(a.from.target, a.to.target, e);
      if (k >= 1) this.anim = null;
    } else {
      const s = 1 - Math.exp(-dt * 16);
      this.az += (this.goal.az - this.az) * s;
      this.el += (this.goal.el - this.el) * s;
      this.dist += (this.goal.dist - this.dist) * s;
    }
    const l = 1 - Math.exp(-dt * 3);
    this.lean.x += (this.lean.tx - this.lean.x) * l;
    this.lean.y += (this.lean.ty - this.lean.y) * l;
    this.apply();
  }
  apply() {
    const az = this.az + this.lean.x * 1.1 * DEG, el = this.el - this.lean.y * 0.7 * DEG, c = Math.cos(el);
    this.camera.position.set(this.target.x + this.dist * Math.sin(az) * c, this.target.y + this.dist * Math.sin(el), this.target.z + this.dist * Math.cos(az) * c);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
  }
}
