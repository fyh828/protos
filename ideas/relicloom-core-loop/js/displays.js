// Output objects ("displays"): pinwheel, arrow dial, hammer and bell, walking robot, flower on a
// cam follower, sun and moon dials. Each one reads the machine state every frame through S:
//   S.angle(shaftId)      shaft angle in revolutions
//   S.part(shaft, layer)  {def, rot} of the part mounted there, or null
//   S.gait                robot behaviour from logic.gaitKind (walk | hop | ...)
//   S.dt, S.t             frame time and clock
// The same code draws the translucent "watch goal" ghost (ctx.ghost = true).
import * as THREE from 'three';
import { layerZ, sliderX, followerLift, crankPinRev } from './logic.js';
import { painted, tone, col, PAL, STATE, setTint } from './paint.js';
import { leafGeo, seeded } from './stage.js';
import { Geo, plate, turned, box, cyl, ball, rivet, tube, sheet, clump, ringGeo, roundLoop, smoothLoop, circleLoop, rectLoop, chamferLoop } from './shapes.js';

const TAU = Math.PI * 2, DEG = Math.PI / 180;
const Y = new THREE.Vector3(0, 1, 0);
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const aliveGlow = (t) => Math.max(0, Math.sin((Math.min(t, 3) * Math.PI) / 3));

// The goal demo is a figure carved from pale ivory: no state colour, softly lit from the upper
// left, with darker ivory where the real object is dark, so marks and hands stay readable.
export function ghostPaint(o = {}) {
  const lum = (p) => { const c = col((typeof p === 'string' ? PAL[p] : p).mid); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; };
  const k = (p) => 0.26 + 0.74 * Math.min(1, Math.sqrt(lum(p)) * 1.35), a = k(o.pal || 'brass');
  return new THREE.ShaderMaterial({
    uniforms: { uTone: { value: new THREE.Vector2(a, o.alt ? k(o.alt) : a) } },
    vertexShader: /* glsl */`
      attribute vec3 aPaint; varying vec3 vN, vV; varying vec2 vE;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; vE = aPaint.xz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */`
      uniform vec2 uTone; varying vec3 vN, vV; varying vec2 vE;
      void main() {
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        float ndv = clamp(dot(n, normalize(vV)), 0.0, 1.0), l = 0.5 + 0.5 * dot(n, normalize(vec3(-0.45, 0.68, 0.58)));
        vec3 c = mix(vec3(0.17, 0.16, 0.31), vec3(0.98, 0.85, 0.62), smoothstep(0.22, 0.98, l)) * mix(uTone.x, uTone.y, clamp(vE.y, 0.0, 1.0));
        float rim = pow(1.0 - ndv, 2.4);
        c += vec3(1.0, 0.84, 0.56) * (rim * 0.42 + clamp(vE.x, 0.0, 1.0) * 0.16);
        gl_FragColor = vec4(c, 0.9);
      }`,
    transparent: true, side: THREE.DoubleSide,
  });
}

function makeCtx(ctx) {
  const paint = (o) => (ctx.ghost ? ghostPaint(o) : painted(o));
  const mesh = (geo, mat, shadow = true) => {
    const m = new THREE.Mesh(geo.build ? geo.build() : geo, mat);
    m.castShadow = shadow && !ctx.ghost; m.receiveShadow = !ctx.ghost;
    if (ctx.ghost) m.renderOrder = 20;
    return m;
  };
  return { ...ctx, paint, mesh };
}

// sheet with a second colour on its back
function twoSided(geo, gap = 0.014) {
  const back = geo.clone();
  for (let k = 0; k < back.p.length; k++) { back.p[k] -= back.n[k] * gap; }
  for (let k = 0; k < back.n.length; k++) back.n[k] = -back.n[k];
  for (let k = 0; k < back.i.length; k += 3) { const t = back.i[k + 1]; back.i[k + 1] = back.i[k + 2]; back.i[k + 2] = t; }
  return geo.clone().add(back.alt(1));
}

// Connecting link between two moving points: a bar that stretches between two solid eyes.
class Link {
  constructor(ctx, mat, o = {}) {
    const { w = 0.15, d = 0.08, eyeA = 0.2, eyeB = 0.17 } = o;
    this.group = new THREE.Group();
    this.bar = ctx.mesh(box(w, 1, d, 0.03), mat);
    const eye = (r) => { const m = ctx.mesh(plate(circleLoop(0, 0, r, 24), [circleLoop(0, 0, 0.125, 18)], { depth: d * 1.25, bevel: 0.025, holeBevel: 0.015 }), mat); this.group.add(m); return m; };
    this.group.add(this.bar);
    this.a = eyeA ? eye(eyeA) : null;
    this.b = eyeB ? eye(eyeB) : null;
    this.d = new THREE.Vector3();
  }
  set(a, b) {
    const d = this.d.subVectors(b, a), len = Math.max(d.length(), 1e-4);
    this.bar.position.copy(a).addScaledVector(d, 0.5);
    this.bar.scale.set(1, len, 1);
    this.bar.quaternion.setFromUnitVectors(Y, d.divideScalar(len));
    if (this.a) this.a.position.copy(a);
    if (this.b) this.b.position.copy(b);
  }
}

export function createDisplay(cfg, rawCtx) {
  const f = { pinwheel, arrowDial, hammerBell, robot, flower, sunDial, moonDial }[cfg.type];
  if (!f) throw new Error('unknown display ' + cfg.type);
  const d = f(cfg, makeCtx(rawCtx));
  d.type = cfg.type;
  d.cfg = cfg;
  return d;
}

// Pinwheel, sun and moon stand on a spindle in front of their shaft, so the slots behind them
// can be seen from the default camera.
const REACH = { pinwheel: 0.95, sky: 1.4 };
function spindle(ctx, len) {
  const rod = turned([[0.17, -len - 0.1], [0.17, -len + 0.06], [0.085, -len + 0.12], [0.085, -0.12], [0.15, -0.07], [0.15, 0.02], [0, 0.03]], { r: 0.02, sides: 20 });
  return ctx.mesh(rod, ctx.paint({ pal: 'brass', feel: 'metal', seed: 105 }));
}

// ---------------------------------------------------------------- pinwheel
const VANE = [tone('#5d82aa'), tone('#86a56e')], PAPER = PAL.cream;
function pinwheel(cfg, ctx) {
  const [x, y] = ctx.level.pos[cfg.shaft];
  const g = new THREE.Group(), spin = new THREE.Group();
  g.position.set(x, y, ctx.front(cfg.shaft) + 0.12 + REACH.pinwheel);
  g.add(spin);
  spin.add(spindle(ctx, REACH.pinwheel));
  // Paper pinwheel: a square cut along its diagonals, with one corner of each quarter rolled
  // over to the pin, so every vane shows its coloured face and its cream back. Slim vanes leave
  // gaps, and it rests with a gap toward the slot behind it.
  const SLIM = 0.74, REST = -30 * DEG;
  const K = 1.26, RR = 0.15, D = [Math.SQRT1_2, Math.SQRT1_2], half = K * Math.SQRT1_2, h0 = -Math.PI * RR / 2;
  const vane = twoSided(sheet((u, v) => {
    const px = v * K * (2 * u - 1), py = v * K;                      // quarter: pin, (-K, K), (K, K)
    const h = px * D[0] + py * D[1] - half;                          // distance past the fold line
    if (h < h0) return [px * SLIM, py, 0.02];
    const f = (h - h0) / RR, along = f < Math.PI ? h0 + RR * Math.sin(f) : h0 - (h - h0 - Math.PI * RR), up = f < Math.PI ? RR * (1 - Math.cos(f)) : 2 * RR;
    return [(px + D[0] * (along - h)) * SLIM, py + D[1] * (along - h), 0.02 + up];
  }, 30, 22));
  for (let i = 0; i < 4; i++) {
    const m = ctx.mesh(vane, ctx.paint({ pal: VANE[i % 2], alt: PAPER, feel: 'matte', seed: 100 + i, edge: 0, contour: 0.2, scale: 0.34 }));
    m.rotation.z = (i * TAU) / 4;
    m.position.z = i * 0.004;
    spin.add(m);
  }
  const hub = new Geo().add(turned([[0.13, -0.06], [0.13, 0.3], [0.24, 0.34], [0.22, 0.45], [0.12, 0.5], [0, 0.52]], { r: 0.03, sides: 26 }));
  spin.add(ctx.mesh(hub, ctx.paint({ pal: 'brass', feel: 'metal', seed: 104 })));
  let extra = 0;
  return {
    group: g, shaft: cfg.shaft, counterShaft: cfg.counter ? cfg.shaft : null, label: '风车', glowAt: 1.7,
    anchor: () => g.getWorldPosition(new THREE.Vector3()),
    labelAt: () => new THREE.Vector3(x, y + 2.0, g.position.z),
    update(S) { spin.rotation.z = REST + TAU * S.angle(cfg.shaft) + extra; },
    alive(t) {
      extra += Math.max(0, 1.5 - t) * 0.25;
      if (!ctx.ghost) setTint(g, STATE.gold, 0.42 * aliveGlow(t));
    },
    endAlive() { if (!ctx.ghost) setTint(g, null); },
  };
}

// ---------------------------------------------------------------- arrow dial
function arrowDial(cfg, ctx) {
  const [x, y] = ctx.level.pos[cfg.shaft];
  const g = new THREE.Group(), spin = new THREE.Group();
  g.position.set(x, y, ctx.front(cfg.shaft) + 0.1);
  g.add(spin);
  // enamel face in a brass bezel, with a blued hand
  spin.add(ctx.mesh(turned([[1.2, -0.05], [1.2, 0.05], [0, 0.062]], { r: 0.02, sides: 56 }), ctx.paint({ pal: 'cream', feel: 'enamel', seed: 110 })));
  const brass = new Geo().add(turned([[1.33, -0.07], [1.33, 0.07], [1.26, 0.13], [1.17, 0.12], [1.13, 0.05]], { r: 0.03, sides: 56 }));
  brass.add(turned([[0.2, 0.05], [0.19, 0.2], [0.1, 0.24], [0, 0.25]], { r: 0.03, sides: 24 }));
  spin.add(ctx.mesh(brass, ctx.paint({ pal: 'brass', feel: 'metal', seed: 111 })));
  const ink = new Geo();
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12, big = i % 3 === 0;
    ink.add(box(big ? 0.075 : 0.04, big ? 0.2 : 0.13, 0.025, 0.01).move(0, big ? 0.97 : 1.0, 0.068).rotZ(a));
  }
  const hand = roundLoop([[-0.06, -0.34], [0.06, -0.34], [0.075, 0.1], [0.2, 0.46, 0.1], [0, 1.02, 0.02], [-0.2, 0.46, 0.1], [-0.075, 0.1]], 0.04, 3);
  ink.add(plate(hand, [], { depth: 0.07, bevel: 0.025, z: 0.13 }), plate(circleLoop(0, -0.4, 0.13, 20), [circleLoop(0, -0.4, 0.06, 14)], { depth: 0.07, bevel: 0.02, z: 0.13 }));
  spin.add(ctx.mesh(ink, ctx.paint({ pal: { ...PAL.ink, mid: '#34456b', light: '#6c86ad', shade: '#222c4a' }, feel: 'enamel', seed: 112 })));

  // fixed target arrow around the dial, held by two brackets from the slab
  const powerCw = ctx.level.power.dir === 'cw';
  const ccw = (cfg.targetDir === 'opposite') === powerCw;
  const a0 = -100 * DEG, a1 = 148 * DEG, r0 = 1.50, r1 = 1.74, rm = (r0 + r1) / 2, N = 44, pts = [];
  const at = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
  const tipA = 20 * DEG;
  for (let i = 0; i <= N; i++) pts.push([...at(r1, a0 + ((a1 - a0) * i) / N), 0.02]);
  pts.push([...at(r1 + 0.21, a1), 0.05], [...at(rm, a1 + tipA), 0.03], [...at(r0 - 0.21, a1), 0.05]);
  for (let i = N; i >= 0; i--) pts.push([...at(r0, a0 + ((a1 - a0) * i) / N), 0.02]);
  const loop = roundLoop(ccw ? pts : pts.map(([px, py, r]) => { const [qx, qy] = at(Math.hypot(px, py), a0 + a1 + 0 - Math.atan2(py, px)); return [qx, qy, r]; }).reverse(), 0.03, 2);
  g.add(ctx.mesh(plate(loop, [], { depth: 0.13, bevel: 0.045, z: 0.02 }), ctx.paint({ pal: tone('#41618c'), feel: 'enamel', seed: 113, contour: 0.8 })));
  if (!ctx.ghost) {
    const br = new Geo(), z0 = -g.position.z;
    for (const a of [12 * DEG, -62 * DEG]) {
      const [ex, ey] = at(2.46, a);
      br.add(box(0.86, 0.13, 0.08, 0.03).move(2.1, 0, -0.06).rotZ(a));
      br.add(turned([[0.2, 0], [0.18, 0.06], [0.085, 0.1], [0.085, -z0 - 0.02], [0, -z0]], { r: 0.02, sides: 16 }).move(ex, ey, z0));
    }
    g.add(ctx.mesh(br, ctx.paint({ pal: 'iron', feel: 'metal', seed: 114 })));
  }
  return {
    group: g, shaft: cfg.shaft, counterShaft: null, label: '转盘', glowAt: 1.5,
    anchor: () => g.getWorldPosition(new THREE.Vector3()),
    labelAt: () => new THREE.Vector3(x, y + 2.1, g.position.z),
    update(S) { spin.rotation.z = TAU * S.angle(cfg.shaft); },
    alive(t) { if (!ctx.ghost) setTint(spin, STATE.gold, 0.42 * aliveGlow(t)); },
    endAlive() { if (!ctx.ghost) setTint(spin, null); },
  };
}

// ---------------------------------------------------------------- hammer and bell (crank slider)
function hammerBell(cfg, ctx) {
  const lv = ctx.level;
  const dv = lv.drivens.find((d) => d.id === cfg.driven);
  const [px, py] = lv.pos[dv.shaft];
  const z0 = layerZ(dv.layer), z1 = layerZ(dv.drawLayer);
  const zr = (z0 + 0.2 + z1 - 0.2) / 2; // rod plane between the two layers
  const g = new THREE.Group();
  const steel = () => ctx.paint({ pal: 'steel', alt: 'brass', feel: 'metal', seed: 120 });
  const iron = () => ctx.paint({ pal: 'iron', feel: 'metal', seed: 121, patch: 0.5 });

  // two rails on iron pedestals
  if (!ctx.ghost) {
    const rails = new Geo(), feet = new Geo();
    for (const yy of [0.56, -0.56]) rails.add(turned([[0, 0], [0.06, 0], [0.06, 2.72], [0, 2.72]], { r: 0.02, sides: 14 }).rotY(Math.PI / 2).move(px + 1.26, py + yy, z1));
    for (const xx of [1.32, 3.9]) {
      feet.add(box(0.2, 1.42, 0.2, 0.05).move(px + xx, py, z1), box(0.2, 0.24, z1, 0.05).move(px + xx, py + 0.62, z1 / 2), box(0.2, 0.24, z1, 0.05).move(px + xx, py - 0.62, z1 / 2));
      for (const s of [-1, 1]) feet.add(rivet(0.06).move(px + xx, py + s * 0.62, z1 + 0.1));
    }
    g.add(ctx.mesh(rails, steel()), ctx.mesh(feet, iron()));
  }
  // mallet: striking face at x, carried on the rails by a small carriage
  const hammer = new THREE.Group();
  const head = turned([[0, -0.62], [0.36, -0.62], [0.42, -0.5], [0.45, -0.3, 0.1], [0.42, -0.1], [0.36, 0], [0, 0.012]], { r: 0.05, sides: 30 }).rotY(Math.PI / 2);
  hammer.add(ctx.mesh(head, ctx.paint({ pal: { deep: '#3b2226', shade: '#7a4634', mid: '#b3733f', light: '#e3ac6e', spec: '#ffe1b0', patchA: '#93583c', patchB: '#c48a4c' }, feel: 'wood', seed: 122, scale: 0.5 })));
  const bands = new Geo();
  for (const xx of [-0.1, -0.52]) bands.add(turned([[0.445, -0.05], [0.445, 0.05], [0.36, 0.05], [0.36, -0.05]], { closed: true, r: 0.015, sides: 30 }).rotY(Math.PI / 2).move(xx, 0, 0));
  bands.add(box(0.34, 0.24, 0.24, 0.04).move(-0.36, 0.55, 0), box(0.34, 0.24, 0.24, 0.04).move(-0.36, -0.55, 0)); // rail shoes
  bands.add(cyl(0.1, z1 - zr + 0.2, { sides: 16 }).move(-0.36, 0, (zr - z1) / 2 - 0.18));
  hammer.add(ctx.mesh(bands, ctx.paint({ pal: 'brass', feel: 'metal', seed: 123 })));
  hammer.position.set(px + dv.rodLength, py, z1);
  g.add(hammer);
  // connecting rod (not part of the ghost: it would show the crank)
  const rod = new Link(ctx, steel(), { w: 0.15, d: 0.08 });
  if (!ctx.ghost) g.add(rod.group);

  // bell: axis vertical, struck at its waist
  const pivot = new THREE.Group(), bellX = px + cfg.bellAt + 0.66; // radius 0.66 at local y = -0.45 (the striking height)
  pivot.position.set(bellX, py + 0.45 + 0.78, z1);
  const prof = [[0, -0.14], [0.2, -0.05], [0.33, 0.12, 0.1], [0.4, 0.42, 0.15], [0.46, 0.76, 0.2], [0.58, 1.08, 0.2], [0.66, 1.22, 0.05], [0.745, 1.34], [0.79, 1.42], [0.77, 1.5], [0.66, 1.49], [0.6, 1.36], [0.4, 0.9, 0.2], [0.3, 0.3, 0.1], [0, 0.1]];
  const bellG = turned(prof.map(([r, d, f]) => [r, d, f]), { r: 0.03, sides: 44 });
  for (const [r, d] of [[0.352, 0.2], [0.625, 1.17]]) bellG.add(ringGeo(r, 0.028, { sides: 44, tube: 8 }).move(0, 0, d));
  bellG.rotX(Math.PI / 2); // profile z runs downward
  bellG.add(ringGeo(0.15, 0.05, { sides: 22 }).move(0, 0.27, 0), ringGeo(0.12, 0.045, { sides: 20 }).rotY(Math.PI / 2).move(0, 0.2, 0));
  pivot.add(ctx.mesh(bellG, ctx.paint({ pal: { ...PAL.brass, mid: '#d4a042', light: '#fadd92' }, feel: 'metal', seed: 124, side: THREE.DoubleSide, tone: 0.09 })));
  const clapper = new THREE.Group();
  clapper.position.y = -0.2;
  clapper.add(ctx.mesh(new Geo().add(cyl(0.035, 1.1, { sides: 10 }).rotX(Math.PI / 2).move(0, -0.55, 0), ball(0.16, { w: 18, h: 12 }).move(0, -1.24, 0)), iron()));
  pivot.add(clapper);
  g.add(pivot);
  if (!ctx.ghost) {
    // wrought bracket: wall plate, arm and a scroll
    const by = py + 0.45 + 0.78 + 0.42, w = new Geo();
    w.add(plate(chamferLoop(0.62, 1.1, 0.16), [], { depth: 0.1, bevel: 0.035, z: 0.05 }).move(bellX, by + 0.05, 0));
    for (const s of [-1, 1]) w.add(rivet(0.06).move(bellX, by + 0.05 + s * 0.38, 0.1));
    w.add(box(0.15, 0.17, z1 + 0.32, 0.04).move(bellX, by, (z1 + 0.32) / 2));
    w.add(tube([[bellX, by - 0.4, 0.08], [bellX, by - 0.34, 0.3], [bellX, by - 0.1, 0.52]], 0.045, { sides: 8 }));
    w.add(ball(0.1, { w: 14, h: 10 }).move(bellX, by, z1 + 0.36));
    g.add(ctx.mesh(w, iron()));
  }
  let wasHit = false, wobble = 99, glow = 0;
  const pin = new THREE.Vector3(), joint = new THREE.Vector3();
  return {
    group: g, shaft: dv.shaft, driven: dv.id, counterShaft: null, label: '铃铛', glowAt: 1.2,
    rodMesh: rod.group,
    anchor: () => pivot.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, -0.8, 0)),
    labelAt: () => new THREE.Vector3(bellX, py + 2.2, z1),
    update(S) {
      const p = S.part(dv.shaft, dv.layer);
      let X = dv.rodLength;
      if (p && p.def.kind === 'crank') {
        const rev = S.angle(dv.shaft);
        X = sliderX(dv, p.def, p.rot, rev);
        const a = TAU * crankPinRev(p.rot, rev);
        pin.set(px + p.def.rc * Math.cos(a), py + p.def.rc * Math.sin(a), zr);
        joint.set(px + X - 0.36, py, zr);
      } else {
        joint.set(px + X - 0.36, py, zr);
        pin.set(joint.x - 2.64 * Math.cos(0.33), py - 2.64 * Math.sin(0.33), zr);
      }
      hammer.position.x = px + X;
      rod.set(pin, joint);
      if (X >= dv.hitAt && !wasHit) {
        wasHit = true;
        wobble = 0;
        if (S.onBell) S.onBell(pivot.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(-0.66, -1.23, 0)));
      } else if (X < dv.hitAt - 0.05) wasHit = false;
      wobble += S.dt;
      const sw = Math.exp(-wobble * 3);
      pivot.rotation.z = 0.18 * sw * Math.sin(wobble * 16);
      clapper.rotation.z = -0.42 * Math.exp(-wobble * 2.2) * Math.sin(wobble * 13 - 0.5);
      if (glow > 0 && !ctx.ghost) setTint(pivot, STATE.gold, glow);
    },
    alive(t) {
      glow = 0.45 * aliveGlow(t);
      if (t < 1.6 && Math.floor(t / 0.4) !== Math.floor((t - 0.016) / 0.4)) wobble = 0;
    },
    endAlive() { glow = 0; if (!ctx.ghost) setTint(pivot, null); },
  };
}

// ---------------------------------------------------------------- walking robot (two leg cranks)
const LEG_LEN = 3.2;
const SHELL = { deep: '#333c55', shade: '#5f6f8c', mid: '#8fa3b8', light: '#cfdbe4', spec: '#ffffff', patchA: '#b58160', patchB: '#7d93b4' };
const SKIRT = { deep: '#5a4a4a', shade: '#97877a', mid: '#cdbda4', light: '#f0e4cc', spec: '#fff8ea', patchA: '#b9987a', patchB: '#b7b09f' };

function robot(cfg, ctx) {
  const lv = ctx.level;
  const legs = cfg.legs.map((id) => lv.drivens.find((d) => d.id === id));
  const shaft = legs[0].shaft;
  const [lx, ly] = lv.pos[shaft];
  const groundY = ly - 1.0 - LEG_LEN;
  const g = new THREE.Group();
  const shell = ctx.paint({ pal: SHELL, alt: SKIRT, feel: 'enamel', metal: 0.5, seed: 130, scale: 0.3, patch: 0.42 });
  const slate = ctx.paint({ pal: { ...PAL.frame, mid: '#56637c', light: '#8b9cb2', shade: '#39445c' }, feel: 'metal', metal: 0.5, seed: 131, scale: 0.3 });
  const brass = ctx.paint({ pal: 'brass', feel: 'metal', seed: 132 });

  // torso: a riveted porthole drum in front of the cranks, so the mechanism shows through it
  const body = new THREE.Group();
  body.position.set(lx, ly, 0);
  g.add(body);
  const zf = 1.98, drum = new Geo();
  drum.add(turned([[2.02, -0.3], [2.02, 0.16], [1.74, 0.22], [1.68, 0.16], [1.68, -0.3]], { closed: true, r: 0.05, sides: 60 }).move(0, 0, zf));
  drum.add(box(1.5, 0.46, 0.5, 0.1).move(0, 1.92, zf - 0.08), box(2.3, 0.3, 0.42, 0.08).move(0, -1.98, zf - 0.08));
  body.add(ctx.mesh(drum, shell));
  const studs = new Geo();
  for (let i = 0; i < 16; i++) { const a = ((i + 0.5) / 16) * TAU; studs.add(rivet(0.06).move(1.86 * Math.cos(a), 1.86 * Math.sin(a), zf + 0.18)); }
  for (const s of [-1, 1]) studs.add(rivet(0.07).move(s * 0.95, -1.98, zf + 0.12));
  body.add(ctx.mesh(studs, brass));
  // hip rail the legs slide along, and the neck
  const hip = new Geo().add(box(3.5, 0.2, 0.16, 0.05).move(0, -1.9, 1.32), turned([[0.44, 0], [0.4, 0.12], [0.3, 0.16], [0.3, 0.5]], { r: 0.03, sides: 28 }).rotX(-Math.PI / 2).move(0, 1.98, 1.36));
  body.add(ctx.mesh(hip, slate));

  // head: riveted dome on a cog-toothed skirt
  const head = new THREE.Group();
  head.position.set(0, 2.36, 1.36);
  body.add(head);
  const R = 1.2, dome = new Geo();
  dome.add(turned([[R, 0], [R, 0.1], [R * 0.985, 0.28, 0.1], [R * 0.93, 0.5, 0.2], [R * 0.8, 0.76, 0.25], [R * 0.6, 0.98, 0.25], [R * 0.34, 1.12, 0.2], [0, 1.17]], { r: 0.12, seg: 4, sides: 48 }).rotX(-Math.PI / 2));
  const skin = (yaw, pitch, out = 0) => { // point and direction on the dome
    const r = R * Math.cos(pitch) + out, h = 1.17 * Math.sin(pitch) + 0.06;
    return [-r * Math.cos(yaw), h, r * Math.sin(yaw)];
  };
  // seams run from the crown to the skirt
  for (const yaw of [0, 90, 180, 270].map((d) => (d + 45) * DEG)) dome.add(tube([0.12, 0.45, 0.8, 1.12, 1.4].map((p) => skin(yaw, p, 0.004)), 0.022, { sides: 6, steps: 16 }).occ(0.8));
  head.add(ctx.mesh(dome, shell));
  const skirt = new Geo();
  skirt.add(turned([[1.34, -0.2], [1.34, 0.06], [1.2, 0.1], [1.0, 0.1], [1.0, -0.2]], { closed: true, r: 0.03, sides: 48 }).rotX(-Math.PI / 2));
  for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; skirt.add(box(0.2, 0.15, 0.17, 0.03).move(0, 0.11, 1.25).rotY(a), box(0.2, 0.13, 0.17, 0.03).move(0, -0.24, 1.25).rotY(a + TAU / 36)); }
  head.add(ctx.mesh(skirt, ctx.paint({ pal: SKIRT, feel: 'enamel', metal: 0.3, seed: 133, scale: 0.3, patch: 0.4 })));
  head.add(ctx.mesh(cyl(1.02, 0.1, { sides: 40 }).rotX(Math.PI / 2).move(0, -0.2, 0), slate));

  // round glass eyes with a painted catch-light; they blink, and light up when it wakes
  const eyeMat = ctx.paint({ pal: { deep: '#06070c', shade: '#0b0d15', mid: '#12151f', light: '#2c3447', spec: '#cfe0ff', patchA: '#0d1018', patchB: '#141a28' }, feel: 'enamel', metal: 0.8, seed: 134, patch: 0, tone: 0.03 });
  const shine = new THREE.MeshBasicMaterial({ color: 0xf4f8ff });
  const bezels = new Geo(), eyes = [], studs2 = new Geo(), look = new THREE.Vector3();
  for (const s of [-1, 1]) {
    const [ex, ey, ez] = skin(s * 0.44, 0.36, -0.02), dir = look.set(ex, 0.34, ez).normalize().clone();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    bezels.add(turned([[0.29, -0.1], [0.28, 0.05], [0.2, 0.06], [0.19, -0.02]], { r: 0.025, sides: 28 }).apply(new THREE.Matrix4().compose(new THREE.Vector3(ex, ey, ez), q, new THREE.Vector3(1, 1, 1))));
    const e = new THREE.Group();
    e.position.set(ex, ey, ez);
    e.quaternion.copy(q);
    e.add(ctx.mesh(ball(0.2, { w: 22, h: 16 }).scale(1, 1, 0.55), eyeMat, false));
    if (!ctx.ghost) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), shine); dot.position.set(-0.065, 0.075, 0.095); e.add(dot);
      const dot2 = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), shine); dot2.position.set(0.06, -0.06, 0.1); e.add(dot2);
    }
    head.add(e);
    eyes.push(e);
  }
  for (const [yaw, p] of [[1.1, 0.2], [1.1, 0.62], [1.9, 0.2], [1.9, 0.62], [-1.1, 0.2], [-1.1, 0.62], [2.8, 0.3], [-2.8, 0.3], [0, 0.95], [0.5, 0.98], [-0.5, 0.98]]) {
    const [ex, ey, ez] = skin(yaw, p, -0.01), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(ex, Math.sin(p) * 1.1, ez).normalize());
    studs2.add(rivet(0.045).apply(new THREE.Matrix4().compose(new THREE.Vector3(ex, ey, ez), q, new THREE.Vector3(1, 1, 1))));
  }
  head.add(ctx.mesh(bezels, slate), ctx.mesh(studs2, slate));
  // antenna on a small spring
  const ant = new THREE.Group();
  ant.position.y = 1.14;
  head.add(ant);
  ant.add(ctx.mesh(new Geo().add(turned([[0.2, 0], [0.17, 0.08], [0.06, 0.12], [0.055, 0.5]], { r: 0.02, sides: 18 }).rotX(-Math.PI / 2)), slate));
  const bulb = ctx.mesh(new Geo().add(ball(0.17, { w: 20, h: 14 }).move(0, 0.62, 0), ringGeo(0.17, 0.02, { sides: 24, tube: 6 }).rotX(Math.PI / 2).move(0, 0.62, 0)), ctx.paint({ pal: SKIRT, feel: 'enamel', metal: 0.4, seed: 135 }));
  ant.add(bulb);

  // legs: a strut hanging from each crank pin; the boot traces the pin's circle. The far leg is
  // darker, so the two stay apart at a glance.
  const bootGeo = (() => {
    const b = new Geo();
    b.add(turned([[0, 0], [0.44, 0], [0.46, 0.1], [0.4, 0.26, 0.1], [0.24, 0.4, 0.1], [0.13, 0.44], [0.13, 0.66], [0, 0.66]], { r: 0.05, seg: 3, sides: 26 }).rotX(-Math.PI / 2).scale(1.12, 1, 0.42));
    for (let i = 0; i < 5; i++) b.add(ball(0.1, { w: 12, h: 8 }).scale(1, 0.8, 1.7).move(-0.4 + i * 0.2, 0.06, 0).alt(1));
    return b.build();
  })();
  const legParts = legs.map((dv, i) => {
    const near = i === 1, z = layerZ(dv.layer) + 0.27;
    const mat = ctx.paint({ pal: near ? { ...SHELL, mid: '#a2b4c6' } : { deep: '#1f2536', shade: '#343d55', mid: '#525f79', light: '#8494aa', spec: '#d5e2f0', patchA: '#7a5a50', patchB: '#46587a' }, alt: near ? PAL.frame : PAL.iron, feel: 'enamel', metal: 0.5, seed: 136 + i, scale: 0.34 });
    const link = new Link(ctx, mat, { w: 0.2, d: 0.085, eyeA: 0.21, eyeB: 0 });
    const boot = ctx.mesh(bootGeo, mat);
    g.add(link.group, boot);
    return { dv, z, link, boot };
  });

  // treadmill: slats run over two rollers, driven by the walk itself
  const ground = new THREE.Group();
  g.add(ground);
  const HALF = 3.7, RR = 0.36, NS = 22, run = HALF * 2, perim = 2 * run + TAU * RR, slats = [];
  if (!ctx.ghost) {
    const y0 = groundY - RR - 0.09, side = new Geo(), axle = new Geo();
    for (const zz of [0.18, 2.32]) side.add(plate(chamferLoop(run + 1.3, 0.62, 0.2), [], { depth: 0.16, bevel: 0.05 }).move(lx, y0, zz));
    const drop = Math.max(0.3, y0 - 0.31 - ctx.floorY);
    for (const s of [-1, 1]) side.add(box(0.5, drop + 0.1, 2.1, 0.08).move(lx + s * (HALF - 0.5), y0 - 0.31 - drop / 2, 1.25));
    for (const s of [-1, 1]) { axle.add(cyl(RR - 0.03, 2.0, { sides: 26 }).move(lx + s * HALF, y0, 1.25)); axle.add(turned([[0.19, 0], [0.17, 0.08], [0, 0.1]], { r: 0.03, sides: 20 }).move(lx + s * HALF, y0, 2.4)); }
    ground.add(ctx.mesh(side, ctx.paint({ pal: 'frame', feel: 'metal', metal: 0.5, seed: 140, patch: 0.5, scale: 0.2 })), ctx.mesh(axle, brass));
    const R2 = seeded(77), sm = [];
    // beside the feet: the bench ends right in front of them and the tray starts there
    for (let i = 0; i < 14; i++) sm.push([lx + (i % 2 ? 1 : -1) * (HALF - 0.2 + R2() * 0.4), ctx.floorY + 0.03, 1.2 + R2() * 0.85, 0.12 + R2() * 0.13]);
    ground.add(ctx.mesh(clump(sm, 0.6), ctx.paint({ pal: 'moss', feel: 'leaf', seed: 141 })));
  }
  const slatGeo = box(perim / NS - 0.06, 0.1, 1.92, 0.035).build(), slatM = [0, 1].map((k) => ctx.paint({ pal: k ? 'wood' : { ...PAL.wood, mid: '#8d6144', light: '#bb8a5e', shade: '#5d3f38' }, feel: 'wood', seed: 142 + k, scale: 0.3 }));
  for (let i = 0; i < NS; i++) { const m = ctx.mesh(slatGeo, slatM[i % 2]); ground.add(m); slats.push(m); }
  const placeSlat = (m, s) => {
    const y0 = groundY - RR - 0.09, r = RR + 0.04, arc = Math.PI * RR;
    s = ((s % perim) + perim) % perim;
    if (s < run) m.position.set(lx - HALF + s, y0 + r, 1.25), (m.rotation.z = 0);
    else if (s < run + arc) { const a = Math.PI / 2 - (s - run) / RR; m.position.set(lx + HALF + r * Math.cos(a), y0 + r * Math.sin(a), 1.25); m.rotation.z = a - Math.PI / 2; }
    else if (s < 2 * run + arc) m.position.set(lx + HALF - (s - run - arc), y0 - r, 1.25), (m.rotation.z = Math.PI);
    else { const a = -Math.PI / 2 - (s - 2 * run - arc) / RR; m.position.set(lx - HALF + r * Math.cos(a), y0 + r * Math.sin(a), 1.25); m.rotation.z = a - Math.PI / 2; }
  };

  const REST = 0.62; // the head rests turned a little toward the viewer
  let scroll = 0, prevRev = null, bob = 0, roll = 0, tilt = 0, yaw = 0, aliveT = -1, blink = 1.5, sway = 0, swayV = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  const lerp = (x, y, k) => x + (y - x) * k;
  return {
    group: g, shaft, counterShaft: null, label: '小机器人', glowAt: 1.6,
    anchor: () => head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.6, 0)),
    labelAt: () => new THREE.Vector3(lx, ly + 4.4, 1.2),
    update(S) {
      const rev = S.angle(shaft);
      const dRev = prevRev == null ? 0 : rev - prevRev;
      prevRev = rev;
      const info = legParts.map((lp) => {
        const p = S.part(shaft, lp.dv.layer);
        if (p && p.def.kind === 'crank') {
          const ang = TAU * crankPinRev(p.rot, rev);
          a.set(lx + p.def.rc * Math.cos(ang), ly + p.def.rc * Math.sin(ang), lp.z);
          b.set(a.x, a.y - LEG_LEN + 0.5, lp.z);
          lp.link.set(a, b);
          lp.boot.position.set(a.x - 0.1, a.y - LEG_LEN, lp.z);
          return { rc: p.def.rc, ang };
        }
        const off = lp.dv.layer === legs[0].layer ? -0.42 : 0.42;
        a.set(lx + off, ly - 1.75, lp.z);
        b.set(lx + off, groundY + 0.5, lp.z);
        lp.link.set(a, b);
        lp.boot.position.set(b.x - 0.1, groundY, lp.z);
        return null;
      });
      // body behaviour (plan 5.5); everything eases back to rest when the machine is idle
      const moving = Math.abs(dRev) > 1e-7;
      const kind = S.gait;
      let tb = 0, tr = 0, tt = 0;
      const step = Math.abs(dRev) * TAU;
      if (moving && kind === 'walk') {
        scroll += info[0].rc * step;
        tb = 0.06 * Math.abs(Math.sin(2 * info[0].ang));
      } else if (moving && kind === 'stagger') {
        scroll += 0.35 * info[0].rc * step * (1 + 0.7 * Math.sin(info[0].ang));
        tr = 0.2 * Math.sin(info[0].ang + Math.PI / 4);
        tb = 0.1 * Math.abs(Math.sin(info[0].ang));
      } else if (moving && kind === 'hop') {
        tb = 0.5 * Math.max(0, -Math.sin(info[0].ang));
      } else if (moving && kind === 'limp') {
        const big = info[0].rc > info[1].rc ? info[0] : info[1];
        scroll += 0.8 * Math.sin(big.ang) * step;
        tt = 0.16 * Math.sin(big.ang);
        yaw += step * 0.35;
        tb = 0.12 * Math.max(0, -Math.sin(big.ang));
      } else if (moving && kind === 'single') {
        const one = info[0] || info[1];
        tt = info[0] ? -0.12 : 0.12;
        tb = 0.35 * Math.max(0, -Math.sin(one.ang));
      }
      const k = Math.min(1, S.dt * 10), was = bob;
      bob = lerp(bob, tb, k); roll = lerp(roll, tr, k); tilt = lerp(tilt, tt, k);
      if (!(moving && kind === 'limp')) yaw = lerp(yaw, Math.round(yaw / TAU) * TAU, Math.min(1, S.dt * 3));
      let hop = 0, headYaw = yaw + REST;
      if (aliveT >= 0) {
        const t = aliveT;
        headYaw = yaw + REST + (Math.PI / 2 - REST) * ease(t / 0.6);
        hop = t > 0.6 && t < 1.8 ? 0.42 * Math.abs(Math.sin(((t - 0.6) * Math.PI) / 0.6)) : 0;
      }
      body.position.y = ly + bob + hop;
      body.rotation.x = roll;
      body.rotation.z = tilt;
      head.rotation.y = headYaw;
      // antenna follows the bounce like a spring
      swayV += (-sway * 90 - swayV * 5 + (bob + hop - was) * 60) * S.dt; sway += swayV * S.dt;
      ant.rotation.z = Math.max(-0.5, Math.min(0.5, sway * 2.4)); ant.rotation.x = ant.rotation.z * 0.6;
      blink -= S.dt;
      if (blink < -0.14) blink = 2.2 + ((S.t * 7.3) % 3);
      const lid = blink < 0 ? 0.12 + 0.88 * Math.abs(blink + 0.07) / 0.07 : 1;
      for (const e of eyes) e.scale.set(1, Math.min(1, lid), 1);
      slats.forEach((m, i) => placeSlat(m, (i * perim) / NS + scroll));
    },
    alive(t) {
      aliveT = t;
      if (!ctx.ghost) { for (const e of eyes) setTint(e, STATE.gold, 0.85 * Math.min(1, t / 0.6)); setTint(bulb, STATE.gold, 0.9 * Math.min(1, t / 0.6)); }
    },
    endAlive() { aliveT = -1; if (!ctx.ghost) { for (const e of eyes) setTint(e, null); setTint(bulb, null); } },
  };
}

// ---------------------------------------------------------------- flower on a cam follower
const PETAL = { deep: '#8a4a86', shade: '#c777a8', mid: '#f0a3c4', light: '#ffdbe6', spec: '#fff5f5', patchA: '#e58fc0', patchB: '#f7b9b4' };
const STAMEN = { deep: '#8a5a24', shade: '#c98a34', mid: '#f0c257', light: '#ffe79a', spec: '#fffbe0', patchA: '#e0a94a', patchB: '#f5d27a' };

function flower(cfg, ctx) {
  const lv = ctx.level;
  const dv = lv.drivens.find((d) => d.id === cfg.driven);
  const [cx, cy] = lv.pos[dv.shaft];
  const z = layerZ(dv.layer);
  const g = new THREE.Group();
  const steel = ctx.paint({ pal: 'steel', alt: 'brass', feel: 'metal', seed: 150 });
  const ROD = 2.6;
  const follower = new THREE.Group();
  follower.rotation.z = (dv.axisDeg - 90) * DEG;
  follower.position.set(cx, cy, z);
  g.add(follower);
  const slide = new THREE.Group(); // moves along the follower axis (local +y)
  follower.add(slide);
  const rod = new Geo().add(box(0.19, ROD - 0.1, 0.19, 0.04).move(0, ROD / 2 + 0.05, 0));
  rod.add(box(0.3, 0.34, 0.3, 0.05).move(0, 0.24, 0), cyl(0.13, 0.36, { sides: 18, r: 0.03 }).alt(1), turned([[0.2, 0], [0.2, 0.12], [0.1, 0.2], [0.1, 0.3]], { r: 0.03, sides: 20 }).rotX(-Math.PI / 2).move(0, ROD - 0.08, 0).alt(1));
  slide.add(ctx.mesh(rod, steel));
  // stem and two leaves
  const green = ctx.paint({ pal: 'leaf', feel: 'leaf', seed: 151, side: THREE.DoubleSide });
  const plant = new Geo().add(tube([[0, ROD, 0], [0.05, ROD + 0.35, 0.03], [-0.03, ROD + 0.72, 0.02], [0, ROD + 1.02, 0]], (s) => 0.085 - 0.02 * s, { sides: 9, steps: 18 }));
  for (const [s, yy, sc] of [[1, ROD + 0.24, 1.0], [-1, ROD + 0.5, 0.82]]) plant.add(leafGeo(0.95, 0.42, 0.35, 0.42).scale(sc).rotX(0.35).rotZ(-s * 1.02).move(0.03 * s, yy, 0.03));
  slide.add(ctx.mesh(plant, green));

  const head = new THREE.Group();
  head.position.y = ROD + 1.0;
  slide.add(head);
  // golden heart
  const heart = new Geo().add(ball(0.24, { w: 20, h: 14 }).scale(1, 0.8, 1).move(0, 0.05, 0));
  for (let i = 0; i < 26; i++) { const t = Math.sqrt((i + 0.5) / 26), a = i * 2.39996; heart.add(ball(0.045, { w: 8, h: 6 }).move(Math.cos(a) * t * 0.22, 0.23 - t * t * 0.13, Math.sin(a) * t * 0.22)); }
  head.add(ctx.mesh(heart, ctx.paint({ pal: STAMEN, feel: 'matte', seed: 152, scale: 0.6 })));
  head.add(ctx.mesh(ball(0.17, { w: 16, h: 10 }).scale(1, 0.9, 1).move(0, -0.06, 0), green));
  // cupped petals in two whorls, pink at the rim, cream near the heart
  const petalGeo = (len, wid) => {
    const s = sheet((u, v) => {
      const c = (u - 0.5) * 2, w = wid * 0.5 * Math.pow(Math.sin(Math.PI * Math.pow(v * 0.94 + 0.03, 0.62)), 0.8), notch = 1 - 0.07 * Math.max(0, 1 - Math.abs(c) * 3) * v * v * v;
      const belly = 0.34 * Math.sin(Math.PI * Math.min(1, v * 0.92)) - 0.20 * v * v; // swells out, leans back in at the tip
      return [c * w, v * len * notch, belly * len - Math.pow(Math.abs(c), 2) * w * 0.42];
    }, 8, 12);
    s.color((px, py) => { const t = ease(py / len * 1.5 - 0.1), m = Math.min(1, Math.abs(px) * 6); return [1.05, 0.92 + 0.16 * (1 - t) - 0.05 * (1 - m) * t, 0.92 + 0.02 * (1 - t) - 0.02 * (1 - m)]; });
    return s.build();
  };
  const petalMats = [ctx.paint({ pal: PETAL, feel: 'leaf', vcol: true, seed: 153, side: THREE.DoubleSide, tone: 0.1, tilt: 0.45, patch: 0.3, scale: 0.34 }),
    ctx.paint({ pal: { ...PETAL, mid: '#f7bcd2', light: '#ffeaf0', shade: '#d68cb6' }, feel: 'leaf', vcol: true, seed: 154, side: THREE.DoubleSide, tone: 0.1, tilt: 0.45, patch: 0.3, scale: 0.34 })];
  const petals = [];
  for (const [n, len, wid, r, k, lag, off] of [[8, 1.2, 0.86, 0.12, 0, 1, 0], [6, 0.86, 0.62, 0.09, 1, 0.72, 0.4]]) {
    const geo = petalGeo(len, wid);
    for (let i = 0; i < n; i++) {
      const pv = new THREE.Group();
      pv.rotation.order = 'YXZ';
      pv.rotation.y = (i * TAU) / n + off;
      const m = ctx.mesh(geo, petalMats[k]);
      m.position.set(0, 0.02 + k * 0.05, r);
      pv.add(m);
      head.add(pv);
      petals.push({ pv, lag, m, j: 0.05 * Math.sin(i * 2.4 + k) });
    }
  }
  // sepals hug the bud and fold back underneath as it opens
  const sepal = leafGeo(0.62, 0.34, 0.4, -0.18).build();
  for (let i = 0; i < 6; i++) {
    const pv = new THREE.Group(), m = ctx.mesh(sepal, green);
    pv.rotation.order = 'YXZ'; pv.rotation.y = ((i + 0.5) * TAU) / 6;
    m.position.set(0, -0.06, 0.13); m.rotation.x = 0.2;
    pv.add(m); head.add(pv);
    petals.push({ pv, lag: 1.22, m, j: 0 });
  }
  // guide on the slab the rod slides through
  if (!ctx.ghost) {
    const gy = 3.15, gd = new Geo();
    gd.add(plate(circleLoop(0, 0, 0.27, 28), [rectLoop(0.24, 0.24, 0.03)], { depth: 0.3, bevel: 0.05 }).rotX(-Math.PI / 2).move(0, gy, 0));
    gd.add(box(0.2, 0.2, z - 0.1, 0.05).move(0.3, gy, -z / 2 - 0.04), box(0.3, 0.2, 0.2, 0.05).move(0.24, gy, 0), plate(chamferLoop(0.62, 0.62, 0.14), [], { depth: 0.1, bevel: 0.035 }).move(0.3, gy, -z + 0.05));
    for (const s of [-1, 1]) gd.add(rivet(0.05).move(0.3 + s * 0.2, gy + s * 0.2, -z + 0.1));
    follower.add(ctx.mesh(gd, ctx.paint({ pal: 'iron', feel: 'metal', seed: 155, patch: 0.5 })));
  }
  let sway = 0, glow = 0, aliveT = -1;
  return {
    group: g, shaft: dv.shaft, driven: dv.id, counterShaft: null, label: '花', glowAt: 1.5,
    followerMesh: slide,
    anchor: () => head.getWorldPosition(new THREE.Vector3()),
    labelAt: () => head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 1.4, 0)),
    update(S) {
      const p = S.part(dv.shaft, dv.layer);
      let lift = 0;
      if (p && p.def.kind === 'cam') lift = followerLift(dv, p.def, p.rot, S.angle(dv.shaft));
      slide.position.y = dv.d0 + lift;
      let open = 75 * Math.min(lift / cfg.fullOpenLift, 1);
      if (aliveT >= 0) {
        open = open + (75 - open) * Math.min(1, aliveT / 0.8);
        sway = 0.2 * Math.sin(aliveT * 3.2) * Math.min(1, aliveT);
      } else sway *= 0.9;
      head.rotation.z = sway;
      const k = open / 75;
      for (const q of petals) {
        q.pv.rotation.x = open * q.lag * DEG + q.j * k;
        q.m.scale.set(0.8 + 0.2 * k, 1, 1); // the bud is slimmer than the open flower
      }
      if (!ctx.ghost && glow > 0) setTint(head, STATE.gold, glow);
    },
    alive(t) { aliveT = t; glow = 0.26 * aliveGlow(t); },
    endAlive() { aliveT = -1; glow = 0; if (!ctx.ghost) setTint(head, null); },
  };
}

// ---------------------------------------------------------------- sun and moon dials
// Sleeping faces, so a turn is easy to follow and count; they open their eyes when woken.
function sunDial(cfg, ctx) { return sky(cfg, ctx, 'sun'); }
function moonDial(cfg, ctx) { return sky(cfg, ctx, 'moon'); }
function sky(cfg, ctx, kind) {
  const [x, y] = ctx.level.pos[cfg.shaft];
  const g = new THREE.Group(), spin = new THREE.Group();
  g.position.set(x, y, ctx.front(cfg.shaft) + 0.1 + REACH.sky);
  g.add(spin);
  spin.add(spindle(ctx, REACH.sky));
  const arc = (cx, cy, r, a0, a1, w, zz) => tube(Array.from({ length: 7 }, (_, i) => { const a = (a0 + ((a1 - a0) * i) / 6) * DEG; return [cx + r * Math.cos(a), cy + r * Math.sin(a), zz]; }), w, { sides: 7, steps: 14 });
  const ink = ctx.paint({ pal: kind === 'sun' ? { ...PAL.ink, mid: '#6a3320', light: '#9a5a38', shade: '#4a2018' } : PAL.ink, feel: 'matte', seed: 160 });
  const closed = new Geo(), open = new Geo(), face = new Geo();
  if (kind === 'sun') {
    const rays = new Geo();
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12, long = i % 2 === 0;
      const ray = long ? [[-0.15, 0.82], [0.15, 0.82], [0.05, 1.12, 0.1], [0, 1.36, 0.02], [-0.05, 1.12, 0.1]] : [[-0.11, 0.82], [0.11, 0.82], [0.12, 0.98, 0.08], [0.02, 1.16, 0.02], [-0.03, 1.0, 0.08]];
      rays.add(plate(roundLoop(ray, 0.03, 2), [], { depth: 0.13, bevel: 0.045 }).rotZ(a - Math.PI / 2 + Math.PI / 2));
    }
    rays.add(turned([[0.92, -0.08], [0.92, 0.08], [0.84, 0.13], [0.78, 0.1], [0.76, 0.02]], { r: 0.03, sides: 48 }));
    spin.add(ctx.mesh(rays, ctx.paint({ pal: 'brass', feel: 'metal', seed: 161 })));
    spin.add(ctx.mesh(turned([[0.8, -0.05], [0.8, 0.05], [0.6, 0.14, 0.2], [0.3, 0.2, 0.2], [0, 0.215]], { r: 0.05, seg: 4, sides: 48 }),
      ctx.paint({ pal: { deep: '#7a3420', shade: '#b9602e', mid: '#e8924a', light: '#ffcf8a', spec: '#fff0cc', patchA: '#d97a44', patchB: '#efa95a' }, feel: 'enamel', seed: 162 })));
    closed.add(arc(-0.26, 0.16, 0.13, 200, 340, 0.024, 0.2), arc(0.26, 0.16, 0.13, 200, 340, 0.024, 0.2));
    open.add(ball(0.065, { w: 14, h: 10 }).move(-0.26, 0.12, 0.2), ball(0.065, { w: 14, h: 10 }).move(0.26, 0.12, 0.2));
    face.add(arc(0, -0.08, 0.26, 215, 325, 0.026, 0.205));
    const blush = ctx.mesh(new Geo().add(cyl(0.09, 0.02, { sides: 18 }).move(-0.42, -0.1, 0.17), cyl(0.09, 0.02, { sides: 18 }).move(0.42, -0.1, 0.17)), ctx.paint({ pal: tone('#e07a58'), feel: 'matte', seed: 163 }), false);
    spin.add(blush);
  } else {
    // night-blue enamel with a raised silver crescent and stars
    spin.add(ctx.mesh(turned([[0.82, -0.06], [0.82, 0.04], [0, 0.055]], { r: 0.02, sides: 48 }), ctx.paint({ pal: tone('#3f5484', { shadow: '#232a55' }), feel: 'enamel', seed: 164 })));
    const silver = new Geo().add(turned([[0.93, -0.08], [0.93, 0.08], [0.87, 0.12], [0.8, 0.1], [0.78, 0.03]], { r: 0.03, sides: 48 }));
    const pts = [], R1 = 0.68, R2 = 0.60, d = 0.30, xi = (R1 * R1 - R2 * R2 + d * d) / (2 * d), th1 = Math.acos(xi / R1), th2 = Math.acos((xi - d) / R2);
    for (let i = 0; i <= 26; i++) { const a = th1 + ((TAU - 2 * th1) * i) / 26; pts.push([R1 * Math.cos(a), R1 * Math.sin(a), i === 0 || i === 26 ? 0.012 : 0.05]); }
    for (let i = 1; i < 22; i++) { const a = TAU - th2 - ((TAU - 2 * th2) * i) / 22; pts.push([d + R2 * Math.cos(a), R2 * Math.sin(a), 0.05]); }
    silver.add(plate(roundLoop(pts, 0.05, 2), [], { depth: 0.13, bevel: 0.05, z: 0.09 }).move(0.02, 0, 0));
    for (const [sx, sy, sr] of [[0.36, 0.2, 0.12], [0.5, -0.16, 0.075], [0.2, -0.24, 0.06]]) {
      const st = []; for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + Math.PI / 2, r = i % 2 ? sr * 0.46 : sr; st.push([sx + r * Math.cos(a), sy + r * Math.sin(a)]); }
      silver.add(plate(roundLoop(st, 0.012, 2), [], { depth: 0.05, bevel: 0.018, z: 0.07 }));
    }
    spin.add(ctx.mesh(silver, ctx.paint({ pal: 'steel', feel: 'metal', seed: 165, patch: 0.2 })));
    closed.add(arc(-0.46, 0.09, 0.085, 200, 340, 0.02, 0.162));
    open.add(ball(0.05, { w: 12, h: 9 }).move(-0.46, 0.06, 0.162));
    face.add(arc(-0.43, -0.14, 0.09, 215, 330, 0.02, 0.16));
  }
  // bead that marks one direction, for counting turns
  const bead = new Geo().add(turned([[0.105, 0], [0.09, 0.07], [0, 0.1]], { r: 0.03, sides: 18 }).move(0, kind === 'sun' ? 1.0 : -0.865, 0.07));
  spin.add(ctx.mesh(bead, ctx.paint({ pal: PAL.ink, feel: 'enamel', seed: 166 })));
  const lids = ctx.mesh(closed, ink, false), eyes = ctx.mesh(open, ink, false);
  eyes.visible = false;
  spin.add(ctx.mesh(face, ink, false), lids, eyes);
  let glow = 0;
  return {
    group: g, shaft: cfg.shaft, counterShaft: cfg.counter ? cfg.shaft : null, label: kind === 'sun' ? '太阳' : '月亮', glowAt: 1.3,
    anchor: () => g.getWorldPosition(new THREE.Vector3()),
    labelAt: () => new THREE.Vector3(x, y + 1.7, g.position.z),
    update(S) {
      spin.rotation.z = TAU * S.angle(cfg.shaft);
      if (!ctx.ghost && glow > 0) setTint(spin, STATE.gold, glow);
    },
    alive(t) { glow = 0.4 * aliveGlow(t); const wake = t > 0.5; lids.visible = !wake; eyes.visible = wake; },
    endAlive() { glow = 0; if (!ctx.ghost) setTint(spin, null); },
  };
}

// frame extents a display needs, in slab coordinates (for sizing the slab)
export function displayExtent(cfg, level) {
  const pos = level.pos;
  const area = (x0, x1, y0, y1) => ({ minX: x0, maxX: x1, minY: y0, maxY: y1 });
  if (cfg.type === 'pinwheel' || cfg.type === 'arrowDial' || cfg.type === 'sunDial' || cfg.type === 'moonDial') {
    const [x, y] = pos[cfg.shaft], arrow = cfg.type === 'arrowDial' ? 0.5 : 0;
    return area(x - 1.9, x + 1.9 + arrow, y - 1.9 - arrow, y + 2.2);
  }
  if (cfg.type === 'hammerBell') {
    const dv = level.drivens.find((d) => d.id === cfg.driven);
    const [x, y] = pos[dv.shaft];
    return area(x - 1.8, x + cfg.bellAt + 1.6, y - 1.6, y + 2.2);
  }
  if (cfg.type === 'robot') {
    const dv = level.drivens.find((d) => d.id === cfg.legs[0]);
    const [x, y] = pos[dv.shaft];
    return area(x - 4.3, x + 4.3, y - 1 - LEG_LEN - 0.5, y + 4.35);
  }
  if (cfg.type === 'flower') {
    const dv = level.drivens.find((d) => d.id === cfg.driven);
    const [x, y] = pos[dv.shaft];
    return area(x - 1.7, x + 1.7, y - 2.3, y + dv.d0 + dv.travel + 2.6 + 1.0 + 1.0);
  }
  return area(0, 0, 0, 0);
}
