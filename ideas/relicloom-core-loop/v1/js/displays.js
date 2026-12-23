// Output objects ("displays"): pinwheel, arrow dial, hammer and bell, walking robot, flower on a
// cam follower, sun and moon dials. Each one reads the machine state every frame through S:
//   S.angle(shaftId)      shaft angle in revolutions
//   S.part(shaft, layer)  {def, rot} of the part mounted there, or null
//   S.gait                robot behaviour from logic.gaitKind (walk | hop | ...)
//   S.dt, S.t             frame time and clock
// The same code draws the translucent "watch goal" ghost (ctx.ghost = true).
import * as THREE from 'three';
import { layerZ, sliderX, followerLift, crankPinRev } from './logic.js';
import { worldMat, STATE } from './scene.js';
import { setTint } from './meshes.js';

const TAU = Math.PI * 2;
const Y = new THREE.Vector3(0, 1, 0);

export const ghostMaterial = new THREE.MeshBasicMaterial({
  color: 0xffffff, transparent: true, opacity: 0.6, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
});
ghostMaterial.userData.shared = true;

function makeCtx(ctx) {
  const mat = (color, o = {}) =>
    ctx.ghost ? ghostMaterial : worldMat({ color, roughness: o.rough ?? 0.6, metalness: o.metal ?? 0, side: o.side ?? THREE.FrontSide });
  return { ...ctx, mat };
}

function mesh(geo, mat, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  if (shadow) { m.castShadow = true; m.receiveShadow = true; }
  return m;
}

function finish(group, ctx) {
  if (ctx.ghost) group.traverse((o) => { o.renderOrder = 20; o.castShadow = false; o.receiveShadow = false; });
}

// orient a unit-height box (along y) between a and b
function rodBetween(m, a, b) {
  const d = new THREE.Vector3().subVectors(b, a);
  const len = d.length();
  m.position.copy(a).addScaledVector(d, 0.5);
  m.scale.set(1, Math.max(len, 1e-4), 1);
  if (len > 1e-6) m.quaternion.setFromUnitVectors(Y, d.normalize());
}

export function createDisplay(cfg, rawCtx) {
  const ctx = makeCtx(rawCtx);
  const f = { pinwheel, arrowDial, hammerBell, robot, flower, sunDial, moonDial }[cfg.type];
  if (!f) throw new Error('unknown display ' + cfg.type);
  const d = f(cfg, ctx);
  d.type = cfg.type;
  d.cfg = cfg;
  finish(d.group, ctx);
  return d;
}

// ---------------------------------------------------------------- pinwheel
function pinwheel(cfg, ctx) {
  const [x, y] = ctx.level.pos[cfg.shaft];
  const g = new THREE.Group();
  g.position.set(x, y, ctx.front(cfg.shaft) + 0.12);
  const spin = new THREE.Group();
  g.add(spin);
  const blade = new THREE.Shape();
  blade.moveTo(0.12, 0);
  blade.quadraticCurveTo(0.9, -0.05, 1.6, 0.05);
  blade.lineTo(1.0, 0.95);
  blade.quadraticCurveTo(0.5, 0.45, 0.12, 0);
  const bgeo = new THREE.ShapeGeometry(blade);
  const colors = [0x4f6d8f, 0x5b8a5a];
  for (let i = 0; i < 4; i++) {
    const m = mesh(bgeo, ctx.mat(colors[i % 2], { side: THREE.DoubleSide }));
    m.rotation.z = (i * TAU) / 4;
    m.position.z = i * 0.01;
    spin.add(m);
  }
  spin.add(mesh(new THREE.SphereGeometry(0.2, 16, 12), ctx.mat(0x3a3833)));
  let extra = 0;
  return {
    group: g, shaft: cfg.shaft, counterShaft: cfg.counter ? cfg.shaft : null, label: '风车',
    anchor: () => g.getWorldPosition(new THREE.Vector3()),
    labelAt: () => new THREE.Vector3(x, y + 2.0, g.position.z),
    update(S) { spin.rotation.z = TAU * S.angle(cfg.shaft) + extra; },
    alive(t) {
      extra += Math.max(0, 1.5 - t) * 0.25;
      if (!ctx.ghost) setTint(g, STATE.gold, 0.5 * Math.max(0, Math.sin(Math.min(t, 3) * Math.PI / 3)));
    },
    endAlive() { if (!ctx.ghost) setTint(g, null); },
  };
}

// ---------------------------------------------------------------- arrow dial
function arrowDial(cfg, ctx) {
  const [x, y] = ctx.level.pos[cfg.shaft];
  const g = new THREE.Group();
  g.position.set(x, y, ctx.front(cfg.shaft) + 0.1);
  const spin = new THREE.Group();
  g.add(spin);
  const disc = mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.12, 48).rotateX(Math.PI / 2), ctx.mat(0xf1e6cf));
  spin.add(disc);
  const ink = ctx.mat(0x3a3833);
  const ptr = new THREE.Shape();
  ptr.moveTo(-0.17, -0.1); ptr.lineTo(0.17, -0.1); ptr.lineTo(0, 1.1); ptr.closePath();
  const p = mesh(new THREE.ShapeGeometry(ptr), ink, false);
  p.position.z = 0.07;
  spin.add(p);
  for (let i = 0; i < 12; i++) {
    const t = mesh(new THREE.BoxGeometry(0.05, 0.18, 0.02), ink, false);
    const a = (i * TAU) / 12;
    t.position.set(Math.cos(a) * 1.08, Math.sin(a) * 1.08, 0.07);
    t.rotation.z = a + Math.PI / 2;
    spin.add(t);
  }
  // fixed target arrow around the dial (does not turn)
  const powerCw = ctx.level.power.dir === 'cw';
  const ccw = (cfg.targetDir === 'opposite') === powerCw;
  const R = 1.62, a0 = -100 * Math.PI / 180, a1 = 160 * Math.PI / 180;
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const a = ccw ? a0 + (a1 - a0) * (i / 40) : a1 - (a1 - a0) * (i / 40);
    pts.push(new THREE.Vector3(Math.cos(a) * R, Math.sin(a) * R, 0));
  }
  const arrowMat = ctx.mat(0x2f3e4a);
  const tube = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.06, 8, false), arrowMat, false);
  g.add(tube);
  const end = pts[pts.length - 1], prev = pts[pts.length - 3];
  const cone = mesh(new THREE.ConeGeometry(0.17, 0.42, 14), arrowMat, false);
  cone.position.copy(end);
  cone.quaternion.setFromUnitVectors(Y, new THREE.Vector3().subVectors(end, prev).normalize());
  g.add(cone);
  return {
    group: g, shaft: cfg.shaft, counterShaft: null, label: '转盘',
    anchor: () => g.getWorldPosition(new THREE.Vector3()),
    labelAt: () => new THREE.Vector3(x, y + 2.1, g.position.z),
    update(S) { spin.rotation.z = TAU * S.angle(cfg.shaft); },
    alive(t) { if (!ctx.ghost) setTint(spin, STATE.gold, 0.55 * Math.max(0, Math.sin(Math.min(t, 3) * Math.PI / 3))); },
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
  const wood = ctx.mat(0x6b4529), brass = ctx.mat(0xc79a3c, { metal: 0.7, rough: 0.35 });

  // guide rails for the slider
  if (!ctx.ghost) {
    for (const yy of [0.33, -0.33]) {
      const r = mesh(new THREE.BoxGeometry(2.6, 0.1, 0.5), wood);
      r.position.set(px + 2.55, py + yy, z1 - 0.05);
      g.add(r);
    }
  }
  // hammer: head with its striking face at x, handle behind it
  const hammer = new THREE.Group();
  const head = mesh(new THREE.BoxGeometry(0.3, 0.95, 0.4), ctx.mat(0x8a8f96, { metal: 0.6, rough: 0.4 }));
  head.position.x = -0.15;
  const handle = mesh(new THREE.BoxGeometry(1.1, 0.16, 0.16), ctx.mat(0x9a6c45));
  handle.position.x = -0.85;
  hammer.add(head, handle);
  hammer.position.set(px + dv.rodLength, py, z1);
  g.add(hammer);
  // connecting rod (not part of the ghost: it would show the crank)
  const rod = mesh(new THREE.BoxGeometry(0.14, 1, 0.08), ctx.mat(0x8a8f96, { metal: 0.6, rough: 0.4 }));
  if (!ctx.ghost) g.add(rod);
  // bell: lathe profile, axis vertical, striking face at x = bellAt
  const prof = [[0.0, 0.78], [0.2, 0.76], [0.38, 0.62], [0.46, 0.3], [0.52, -0.1], [0.66, -0.45], [0.78, -0.62], [0.8, -0.7], [0.7, -0.68]]
    .map(([r, yy]) => new THREE.Vector2(r, yy));
  const bell = new THREE.Group();
  const bellBody = mesh(new THREE.LatheGeometry(prof, 32), brass);
  bellBody.material.side = THREE.DoubleSide;
  bellBody.position.y = -0.0;
  bell.add(bellBody);
  const bellX = px + cfg.bellAt + 0.66; // radius 0.66 at local y = -0.45 (the striking height)
  const pivot = new THREE.Group();
  pivot.position.set(bellX, py + 0.45 + 0.78, z1);
  bell.position.y = -0.78;
  pivot.add(bell);
  g.add(pivot);
  if (!ctx.ghost) {
    const bracket = mesh(new THREE.BoxGeometry(0.2, 0.2, z1 + 0.1), wood);
    bracket.position.set(bellX, py + 0.45 + 0.9, z1 / 2);
    g.add(bracket);
  }
  let wasHit = false, wobble = 99, glow = 0;
  const pin = new THREE.Vector3(), joint = new THREE.Vector3();
  return {
    group: g, shaft: dv.shaft, driven: dv.id, counterShaft: null, label: '铃铛',
    rodMesh: rod,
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
        joint.set(px + X - 0.15, py, zr);
      } else {
        joint.set(px + X - 0.15, py, zr);
        pin.set(joint.x - 3 * Math.cos(0.33), py - 3 * Math.sin(0.33), zr);
      }
      hammer.position.x = px + X;
      rodBetween(rod, pin, joint);
      if (X >= dv.hitAt && !wasHit) {
        wasHit = true;
        wobble = 0;
        if (S.onBell) S.onBell();
      } else if (X < dv.hitAt - 0.05) wasHit = false;
      wobble += S.dt;
      pivot.rotation.z = -0.18 * Math.exp(-wobble * 3) * Math.sin(wobble * 16);
      if (glow > 0 && !ctx.ghost) setTint(pivot, STATE.gold, glow);
    },
    alive(t) {
      glow = 0.6 * Math.max(0, Math.sin(Math.min(t, 3) * Math.PI / 3));
      if (t < 1.6 && Math.floor(t / 0.4) !== Math.floor((t - 0.016) / 0.4)) wobble = 0;
    },
    endAlive() { glow = 0; if (!ctx.ghost) setTint(pivot, null); },
  };
}

// ---------------------------------------------------------------- walking robot (two leg cranks)
const LEG_LEN = 3.2;
function robot(cfg, ctx) {
  const lv = ctx.level;
  const legs = cfg.legs.map((id) => lv.drivens.find((d) => d.id === id));
  const shaft = legs[0].shaft;
  const [lx, ly] = lv.pos[shaft];
  const groundY = ly - 1.0 - LEG_LEN;
  const g = new THREE.Group();
  const shell = ctx.mat(0xe8dfcc, { rough: 0.5 }), dark = ctx.mat(0x3a3833), trim = ctx.mat(0xbfae8f);

  // body: hollow torso frame (the cranks stay visible), hip guide bar and head
  const body = new THREE.Group();
  body.position.set(lx, ly, 0);
  g.add(body);
  const outer = new THREE.Shape();
  const W = 3.3, H = 3.2, rr = 0.5, inset = 0.24;
  const rrect = (s, w, h, r, cy) => {
    s.moveTo(-w / 2 + r, cy - h / 2);
    s.lineTo(w / 2 - r, cy - h / 2); s.quadraticCurveTo(w / 2, cy - h / 2, w / 2, cy - h / 2 + r);
    s.lineTo(w / 2, cy + h / 2 - r); s.quadraticCurveTo(w / 2, cy + h / 2, w / 2 - r, cy + h / 2);
    s.lineTo(-w / 2 + r, cy + h / 2); s.quadraticCurveTo(-w / 2, cy + h / 2, -w / 2, cy + h / 2 - r);
    s.lineTo(-w / 2, cy - h / 2 + r); s.quadraticCurveTo(-w / 2, cy - h / 2, -w / 2 + r, cy - h / 2);
  };
  rrect(outer, W, H, rr, 0.15);
  const hole = new THREE.Path();
  rrect(hole, W - inset * 2, H - inset * 2, rr - 0.12, 0.15);
  outer.holes.push(hole);
  const frame = mesh(new THREE.ExtrudeGeometry(outer, { depth: 0.14, bevelEnabled: false }), shell);
  frame.position.z = 1.92;
  body.add(frame);
  const hip = mesh(new THREE.BoxGeometry(2.4, 0.22, 1.6), trim);
  hip.position.set(0, -1.75, 1.1);
  body.add(hip);
  const head = new THREE.Group();
  head.position.set(0, 2.45, 1.15);
  body.add(head);
  head.add(mesh(new THREE.BoxGeometry(1.7, 1.15, 1.15), shell));
  const visor = mesh(new THREE.BoxGeometry(0.06, 0.62, 0.95), dark, false);
  visor.position.set(-0.86, 0.02, 0);
  head.add(visor);
  const eyeMat = ctx.ghost ? ghostMaterial : new THREE.MeshStandardMaterial({ color: 0xd8f2ff, emissive: 0x88b8d0, emissiveIntensity: 0.4 });
  const eyes = [];
  for (const ez of [-0.24, 0.24]) {
    const e = mesh(new THREE.SphereGeometry(0.11, 12, 10), eyeMat, false);
    e.position.set(-0.9, 0.05, ez);
    head.add(e);
    eyes.push(e);
  }
  const ant = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 8), dark, false);
  ant.position.y = 0.8;
  head.add(ant);
  const antBall = mesh(new THREE.SphereGeometry(0.1, 10, 8), trim, false);
  antBall.position.y = 1.07;
  head.add(antBall);
  const neck = mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.5, 12), trim);
  neck.position.set(0, 1.75, 1.15);
  body.add(neck);

  // legs: a straight bar hanging from each crank pin; the foot traces the pin's circle
  const legParts = legs.map((dv) => {
    const z = layerZ(dv.layer) + 0.27;
    const rod = mesh(new THREE.BoxGeometry(0.17, 1, 0.07), trim);
    const foot = mesh(new THREE.BoxGeometry(0.8, 0.22, 0.34), dark);
    g.add(rod, foot);
    return { dv, z, rod, foot };
  });

  // ground strip with scrolling marks
  const ground = new THREE.Group();
  g.add(ground);
  if (!ctx.ghost) {
    const base = mesh(new THREE.BoxGeometry(8.4, 1.0, 2.8), ctx.mat(0xa89270));
    base.position.set(lx, groundY - 0.5, 1.2);
    ground.add(base);
  }
  const marks = [];
  const markMat = ctx.mat(0x6f5a3e);
  const SPACING = 0.9, NM = 9;
  for (let i = 0; i < NM; i++) {
    const m = mesh(new THREE.BoxGeometry(0.16, 0.02, 2.6), markMat, false);
    m.position.set(0, groundY + 0.01, 1.2);
    ground.add(m);
    marks.push(m);
  }

  let scroll = 0, prevRev = null, bob = 0, roll = 0, tilt = 0, yaw = 0, aliveT = -1;
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  const lerp = (x, y, k) => x + (y - x) * k;
  return {
    group: g, shaft, counterShaft: null, label: '小机器人',
    anchor: () => head.getWorldPosition(new THREE.Vector3()),
    labelAt: () => new THREE.Vector3(lx, ly + 3.8, 1.2),
    update(S) {
      const rev = S.angle(shaft);
      const dRev = prevRev == null ? 0 : rev - prevRev;
      prevRev = rev;
      const info = legParts.map((lp) => {
        const p = S.part(shaft, lp.dv.layer);
        if (p && p.def.kind === 'crank') {
          const ang = TAU * crankPinRev(p.rot, rev);
          a.set(lx + p.def.rc * Math.cos(ang), ly + p.def.rc * Math.sin(ang), lp.z);
          b.set(a.x, a.y - LEG_LEN, lp.z);
          rodBetween(lp.rod, a, b);
          lp.foot.position.set(b.x - 0.15, b.y + 0.11, lp.z);
          return { rc: p.def.rc, ang };
        }
        const off = lp.dv.layer === legs[0].layer ? -0.2 : 0.2;
        a.set(lx + off, ly - 1.55, lp.z);
        b.set(lx + off, groundY, lp.z);
        rodBetween(lp.rod, a, b);
        lp.foot.position.set(b.x - 0.15, groundY + 0.11, lp.z);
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
      const k = Math.min(1, S.dt * 10);
      bob = lerp(bob, tb, k); roll = lerp(roll, tr, k); tilt = lerp(tilt, tt, k);
      if (!(moving && kind === 'limp')) yaw = lerp(yaw, Math.round(yaw / TAU) * TAU, Math.min(1, S.dt * 3));
      let hop = 0, headYaw = yaw;
      if (aliveT >= 0) {
        const t = aliveT;
        headYaw = yaw + (Math.PI / 2) * Math.min(1, t / 0.6);
        hop = t < 1.2 ? 0.45 * Math.max(0, Math.sin((t - 0.6) * Math.PI / 0.6)) * (t > 0.6 ? 1 : 0) : 0;
      }
      body.position.y = ly + bob + hop;
      body.rotation.x = roll;
      body.rotation.z = tilt;
      head.rotation.y = headYaw;
      marks.forEach((m, i) => {
        const span = SPACING * NM;
        let x = ((i * SPACING + scroll) % span + span) % span;
        m.position.x = lx - span / 2 + x;
      });
    },
    alive(t) {
      aliveT = t;
      if (!ctx.ghost) {
        eyeMat.emissive.setHex(STATE.gold);
        eyeMat.emissiveIntensity = 1.2 * Math.min(1, t / 0.6);
      }
    },
    endAlive() {
      aliveT = -1;
      if (!ctx.ghost) { eyeMat.emissive.setHex(0x88b8d0); eyeMat.emissiveIntensity = 0.4; }
    },
  };
}

// ---------------------------------------------------------------- flower on a cam follower
function flower(cfg, ctx) {
  const lv = ctx.level;
  const dv = lv.drivens.find((d) => d.id === cfg.driven);
  const [cx, cy] = lv.pos[dv.shaft];
  const z = layerZ(dv.layer);
  const g = new THREE.Group();
  const steel = ctx.mat(0x9aa2ab, { metal: 0.7, rough: 0.35 });
  const ROD = 2.6;
  const follower = new THREE.Group();
  follower.rotation.z = ((dv.axisDeg - 90) * Math.PI) / 180;
  g.add(follower);
  follower.position.set(cx, cy, z);
  const slide = new THREE.Group(); // moves along the follower axis (local +y)
  follower.add(slide);
  const rod = mesh(new THREE.BoxGeometry(0.18, ROD, 0.18), steel);
  rod.position.y = ROD / 2;
  slide.add(rod);
  const roller = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.3, 14).rotateX(Math.PI / 2), steel);
  slide.add(roller);
  const stem = mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.0, 8), ctx.mat(0x6f9a5a));
  stem.position.y = ROD + 0.5;
  slide.add(stem);
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0); leafShape.quadraticCurveTo(0.35, 0.18, 0.6, 0); leafShape.quadraticCurveTo(0.35, -0.12, 0, 0);
  const leafGeo = new THREE.ShapeGeometry(leafShape);
  const leafMat = ctx.mat(0x6f9a5a, { side: THREE.DoubleSide });
  for (const [s, yy] of [[1, ROD + 0.25], [-1, ROD + 0.55]]) {
    const l = mesh(leafGeo, leafMat, false);
    l.position.set(0.05 * s, yy, 0);
    l.scale.x = s;
    l.rotation.z = 0.35 * s;
    slide.add(l);
  }
  const head = new THREE.Group();
  head.position.y = ROD + 1.0;
  slide.add(head);
  head.add(mesh(new THREE.SphereGeometry(0.26, 16, 12), ctx.mat(0xf0cf8a)));
  const petalShape = new THREE.Shape();
  petalShape.moveTo(0, 0);
  petalShape.bezierCurveTo(0.42, 0.25, 0.36, 0.95, 0, 1.15);
  petalShape.bezierCurveTo(-0.36, 0.95, -0.42, 0.25, 0, 0);
  const petalGeo = new THREE.ShapeGeometry(petalShape, 10);
  const petalMat = ctx.mat(0xe9a0b6, { side: THREE.DoubleSide, rough: 0.7 });
  const petals = [];
  const NP = 7;
  for (let i = 0; i < NP; i++) {
    const pv = new THREE.Group();
    pv.rotation.order = 'YXZ';
    pv.rotation.y = (i * TAU) / NP;
    const m = mesh(petalGeo, petalMat);
    m.position.y = 0.08;
    pv.add(m);
    head.add(pv);
    petals.push(pv);
  }
  // guide on the backplate the rod slides through
  if (!ctx.ghost) {
    const gy = 3.15;
    const block = mesh(new THREE.BoxGeometry(0.3, 0.3, z), ctx.mat(0x6b4529));
    block.position.set(0.32, gy, -z / 2);
    follower.add(block);
    const ring = mesh(new THREE.TorusGeometry(0.17, 0.05, 8, 18), steel);
    ring.position.set(0, gy, 0);
    follower.add(ring);
  }
  let sway = 0, glow = 0, aliveT = -1;
  return {
    group: g, shaft: dv.shaft, driven: dv.id, counterShaft: null, label: '花',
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
        sway = 0.22 * Math.sin(aliveT * 3.2) * Math.min(1, aliveT);
      } else sway *= 0.9;
      head.rotation.z = sway;
      const a = (open * Math.PI) / 180;
      for (const pv of petals) pv.rotation.x = a;
      if (!ctx.ghost && glow > 0) setTint(head, STATE.gold, glow);
    },
    alive(t) { aliveT = t; glow = 0.45 * Math.max(0, Math.sin(Math.min(t, 3) * Math.PI / 3)); },
    endAlive() { aliveT = -1; glow = 0; if (!ctx.ghost) setTint(head, null); },
  };
}

// ---------------------------------------------------------------- sun and moon dials
function sunDial(cfg, ctx) { return orb(cfg, ctx, 'sun'); }
function moonDial(cfg, ctx) { return orb(cfg, ctx, 'moon'); }
function orb(cfg, ctx, kind) {
  const [x, y] = ctx.level.pos[cfg.shaft];
  const g = new THREE.Group();
  g.position.set(x, y, ctx.front(cfg.shaft) + 0.1);
  const spin = new THREE.Group();
  g.add(spin);
  const ink = ctx.mat(0x3a3833);
  if (kind === 'sun') {
    const m = ctx.mat(0xe7873a, { rough: 0.5 });
    spin.add(mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.12, 40).rotateX(Math.PI / 2), m));
    const ray = new THREE.Shape();
    ray.moveTo(-0.13, 0.88); ray.lineTo(0.13, 0.88); ray.lineTo(0, 1.25); ray.closePath();
    const rg = new THREE.ShapeGeometry(ray);
    for (let i = 0; i < 12; i++) {
      const r = mesh(rg, m, false);
      r.rotation.z = (i * TAU) / 12;
      spin.add(r);
    }
  } else {
    spin.add(mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.12, 40).rotateX(Math.PI / 2), ctx.mat(0xd9dde6, { rough: 0.5 })));
    const shade = mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.02, 40).rotateX(Math.PI / 2), ctx.mat(0x8d93a3), false);
    shade.position.set(0.24, 0, 0.07);
    spin.add(shade);
  }
  const mark = mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 16).rotateX(Math.PI / 2), ink, false);
  mark.position.set(0, kind === 'sun' ? 0.6 : -0.5, 0.08);
  spin.add(mark);
  let glow = 0;
  return {
    group: g, shaft: cfg.shaft, counterShaft: cfg.counter ? cfg.shaft : null, label: kind === 'sun' ? '太阳' : '月亮',
    anchor: () => g.getWorldPosition(new THREE.Vector3()),
    labelAt: () => new THREE.Vector3(x, y + 1.7, g.position.z),
    update(S) {
      spin.rotation.z = TAU * S.angle(cfg.shaft);
      if (!ctx.ghost && glow > 0) setTint(spin, STATE.gold, glow);
    },
    alive(t) { glow = 0.7 * Math.max(0, Math.sin(Math.min(t, 3) * Math.PI / 3)); },
    endAlive() { glow = 0; if (!ctx.ghost) setTint(spin, null); },
  };
}

// frame extents a display needs, in backplate coordinates (for sizing the backplate)
export function displayExtent(cfg, level) {
  const pos = level.pos;
  const box = (x0, x1, y0, y1) => ({ minX: x0, maxX: x1, minY: y0, maxY: y1 });
  if (cfg.type === 'pinwheel' || cfg.type === 'arrowDial' || cfg.type === 'sunDial' || cfg.type === 'moonDial') {
    const [x, y] = pos[cfg.shaft];
    return box(x - 1.9, x + 1.9, y - 1.9, y + 2.4);
  }
  if (cfg.type === 'hammerBell') {
    const dv = level.drivens.find((d) => d.id === cfg.driven);
    const [x, y] = pos[dv.shaft];
    return box(x - 1.8, x + cfg.bellAt + 1.6, y - 1.6, y + 2.3);
  }
  if (cfg.type === 'robot') {
    const dv = level.drivens.find((d) => d.id === cfg.legs[0]);
    const [x, y] = pos[dv.shaft];
    return box(x - 4.2, x + 4.2, y - 1 - LEG_LEN - 0.4, y + 4.0);
  }
  if (cfg.type === 'flower') {
    const dv = level.drivens.find((d) => d.id === cfg.driven);
    const [x, y] = pos[dv.shaft];
    return box(x - 1.6, x + 1.6, y - 2.4, y + dv.d0 + dv.travel + 2.6 + 1.0 + 1.3);
  }
  return box(0, 0, 0, 0);
}
