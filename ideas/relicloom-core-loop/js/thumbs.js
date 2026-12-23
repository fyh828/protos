// Pictures for the level menu: each level's output object, painted live by the game's own
// materials at the moment its machine works. One is rendered per frame, so the menu never stalls.
import * as THREE from 'three';
import * as Lg from './logic.js';
import { WORLD, painted, disposeTree } from './paint.js';
import { createDisplay } from './displays.js';
import { plate, rectLoop } from './shapes.js';
import { fitLight } from './scene.js';

const W = 480, H = 360, DEG = Math.PI / 180;
const NARROW = 1.08; // the menu may crop the sides down to this aspect, so the object keeps clear of them
// how far the input has turned in the picture, and the framing: [turn, zoom, shift x, shift y]
const POSE = { L1: [0.06, 1], L2: [0.03, 1], L3: [0.115, 1.02], L4: [null, 1], L5: [0.16, 1], L6: [null, 0.62, 0, 0.30], L7: [0.05, 1], L8: [null, 0.62, 0, 0.30] };

export class Thumbs {
  constructor(G) {
    this.G = G;
    this.url = {};
    this.queue = [...G.levelOrder];
  }

  // call once per frame; returns the id of a picture that just became ready
  step() {
    if (!this.queue.length) return null;
    if (!this.scene) this.setup();
    const id = this.queue.shift();
    this.url[id] = this.render(id);
    if (!this.queue.length) this.dispose();
    return id;
  }

  setup() {
    this.scene = new THREE.Scene();
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.03;
    this.wall = new THREE.Mesh(plate(rectLoop(60, 60, 0.1), [], { depth: 0.2, z: -0.1, back: false }).build(), painted({ pal: 'stone', feel: 'stone', seed: 402 }));
    this.wall.receiveShadow = true;
    this.scene.add(this.sun, this.sun.target, this.wall);
    this.cam = new THREE.PerspectiveCamera(16, W / H, 1, 200);
    this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
    this.out = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false });
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.blit = new THREE.Mesh(tri, new THREE.ShaderMaterial({
      uniforms: { t: { value: this.rt.texture } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D t;
        void main() {
          vec3 c = texture2D(t, vUv).rgb; vec3 o = max(c - 0.78, 0.0);
          c = min(c, 0.78) + 0.22 * (1.0 - exp(-o / 0.3));
          c *= mix(vec3(1.0), vec3(0.62, 0.62, 0.78), smoothstep(0.38, 0.86, length(vUv - vec2(0.5, 0.52))) * 0.8);
          gl_FragColor = sRGBTransferOETF(vec4(c, 1.0));
        }`,
    }));
    this.blit.frustumCulled = false;
    this.blitScene = new THREE.Scene();
    this.blitScene.add(this.blit);
    this.canvas = document.createElement('canvas');
    this.canvas.width = W; this.canvas.height = H;
  }

  render(id) {
    const { G } = this, lv = G.levels[id], r = G.renderer, group = new THREE.Group();
    const front = lv.layers > 1 ? Lg.layerZ(lv.layers - 1) : 0.55;
    const displays = lv.display.map((d) => { const x = createDisplay(d, { level: lv, ghost: false, front: () => front, floorY: -5 }); group.add(x.group); return x; });
    // the solved machine (the free level has none: show it with the plain egg cam)
    const placed = lv.solution?.length ? Lg.toPlaced(lv, Lg.assignFromList(lv, lv.solution)) : [];
    const ev = Lg.evaluate(lv, placed), at = new Map(placed.map((p) => [p.shaft + '|' + p.layer, { def: G.parts[p.part], rot: p.rot }]));
    const omega = { ...ev.omega };
    if (Lg.isFreeLevel(lv)) { at.set('C|1', { def: G.parts.cam_egg, rot: 0 }); omega.C = 1; }
    const S = (turn) => ({ angle: (s) => (omega[s] || 0) * turn, part: (s, l) => at.get(s + '|' + l) || null, gait: null, dt: 0.016, t: 1 });
    const [turn, zoom, sx = 0, sy = 0] = POSE[id] || [0.05, 1];
    const best = turn ?? bestTurn(lv, at, omega);
    for (const d of displays) d.update(S(best));
    this.scene.add(group);
    group.updateMatrixWorld(true);
    const box = new THREE.Box3();
    group.traverse((o) => { if (o.isMesh && o.visible) box.expandByObject(o); });
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), tan = Math.tan((this.cam.fov / 2) * DEG);
    const dist = Math.max(s.y / 2 / tan, s.x / 2 / (tan * NARROW)) * 1.14 * zoom + s.z / 2;
    c.x += sx * s.x; c.y += sy * s.y;
    const az = -13 * DEG, el = 9 * DEG;
    this.cam.position.set(c.x + dist * Math.sin(az) * Math.cos(el), c.y + dist * Math.sin(el), c.z + dist * Math.cos(az) * Math.cos(el));
    this.cam.lookAt(c);
    this.wall.position.set(c.x, c.y, 0);
    fitLight(this.sun, c, Math.max(s.x, s.y) * 0.8 + 1);

    const sat = WORLD.uSat.value, wave = WORLD.uWave.value.w, orb = WORLD.uOrb.value.w, target = r.getRenderTarget();
    WORLD.uSat.value = 1; WORLD.uWave.value.w = -1; WORLD.uOrb.value.w = 0;
    r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.cam);
    r.setRenderTarget(this.out); r.render(this.blitScene, this.cam);
    const px = new Uint8Array(W * H * 4);
    r.readRenderTargetPixels(this.out, 0, 0, W, H, px);
    r.setRenderTarget(target);
    WORLD.uSat.value = sat; WORLD.uWave.value.w = wave; WORLD.uOrb.value.w = orb;
    this.scene.remove(group);
    disposeTree(group);

    const g = this.canvas.getContext('2d'), img = g.createImageData(W, H);
    for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    g.putImageData(img, 0, 0);
    return this.canvas.toDataURL('image/webp', 0.9);
  }

  dispose() {
    disposeTree(this.scene); disposeTree(this.blitScene);
    this.sun.shadow.map?.dispose(); this.rt.dispose(); this.out.dispose();
    this.scene = null;
  }
}

// the most telling moment of a cycle: hammer at the bell, legs apart, flower open
function bestTurn(lv, at, omega) {
  let best = 0, score = -Infinity;
  for (let i = 0; i < 240; i++) {
    const turn = (i / 240) * 3;
    let s = 0;
    const xs = [];
    for (const dv of lv.drivens) {
      const p = at.get(dv.shaft + '|' + dv.layer), rev = (omega[dv.shaft] || 0) * turn;
      if (!p) continue;
      if (p.def.kind === 'cam') s += Lg.followerLift(dv, p.def, p.rot, rev);
      else if (dv.rodLength) s += Lg.sliderX(dv, p.def, p.rot, rev);
      else if (p.def.kind === 'crank') xs.push(p.def.rc * Math.cos(2 * Math.PI * Lg.crankPinRev(p.rot, rev)));
    }
    if (xs.length > 1) s += Math.abs(xs[0] - xs[1]);
    if (s > score + 1e-6) { score = s; best = turn; }
  }
  return best;
}
