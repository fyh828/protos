// Test run, light pulse, result card, the awakening orb, the "watch goal" ghost and the
// revolution counters. Works on the shared game state G built by game.js.
import * as THREE from 'three';
import * as Lg from './logic.js';
import { STATE, setSaturation, getSaturation, releaseMaterials } from './scene.js';
import { createDisplay, ghostMaterial } from './displays.js';
import { createPower } from './meshes.js';
import { describeRun, inputName } from './feedback-text.js';
import { loadProgress, saveProgress, flowerWords } from './progress.js';
import * as UI from './ui.js';

const TAU = Math.PI * 2;
const INPUT_SPEED = 0.5; // input revolutions per second (Shift = x3)
const RESET_TIME = 0.3;

// ---------------------------------------------------------------- shared sprite texture
let glowTex = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,255,255,0.85)');
  grd.addColorStop(0.6, 'rgba(255,255,255,0.25)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

function makeSprite(color, scale = 0.9) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  s.scale.setScalar(scale);
  s.renderOrder = 30;
  return s;
}

function pathLen(pts) {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += pts[i].distanceTo(pts[i - 1]);
  return l;
}

function pointAlong(pts, k, out = new THREE.Vector3()) {
  if (pts.length === 1) return out.copy(pts[0]);
  const total = pathLen(pts);
  let d = Math.max(0, Math.min(1, k)) * total;
  for (let i = 1; i < pts.length; i++) {
    const seg = pts[i].distanceTo(pts[i - 1]);
    if (d <= seg || i === pts.length - 1) return out.lerpVectors(pts[i - 1], pts[i], seg > 0 ? Math.min(1, d / seg) : 1);
    d -= seg;
  }
  return out.copy(pts[pts.length - 1]);
}

const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

function shaftPoint(G, id, z) {
  const p = G.level.pos[id];
  return new THREE.Vector3(p[0], p[1], z);
}

// ---------------------------------------------------------------- run control
export function startRun(G) {
  if (G.awaken && G.awaken.stage !== 'orb') return;
  endGhost(G);
  clearOutcome(G);
  G.resetAnim = null;
  for (const id in G.angles) G.angles[id] = 0;
  const lv = G.level;
  const ev = Lg.evaluate(lv, G.cache.placed);
  const assign = lv.slots.map((sl) => { const it = G.slots[sl.id].item; return it ? { part: it.part, rot: it.rot } : null; });
  const hash = Lg.configHash(lv, assign);
  G.stats.runs++;
  G.stats.configs.add(hash);
  G.tele.log('runStart', { configHash: hash, run: G.stats.runs });
  const r = { theta: 0, ev, evaluated: false, tick: 0, outRev: {}, jamObjs: null, pulse: null, jamPlayed: false };
  if (ev.jam) {
    const loop = Lg.conflictLoop(ev.sol);
    const objs = new Set();
    for (const mi of loop.meshes) {
      const m = ev.sol.meshes[mi];
      objs.add(G.cache.refs[m.a].mesh);
      objs.add(G.cache.refs[m.b].mesh);
    }
    for (const s of loop.shafts) objs.add(G.shaftMeshes[s]);
    r.jamObjs = [...objs];
  }
  r.outputs = G.displays.filter((d) => ['pinwheel', 'arrowDial', 'sunDial', 'moonDial'].includes(d.type)).map((d) => d.shaft);
  if (G.params.fb >= 1) r.pulse = buildPulse(G, ev);
  G.run = r;
  G.counts = null;
  UI.setRunButton(true);
}

export function stopRun(G) {
  if (!G.run) return;
  const r = G.run;
  G.counts = r.ev.jam ? null : Object.fromEntries(Object.entries(G.angles).map(([k, v]) => [k, Math.abs(v)]));
  const from = {};
  for (const id in G.angles) { const a = G.angles[id]; from[id] = a - Math.round(a); }
  removePulse(G);
  G.run = null;
  if (G.awaken && G.awaken.stage === 'orb') removeOrb(G);
  G.resetAnim = { t: 0, from };
  UI.setRunButton(false);
}

// result card and orb go away whenever the machine changes
export function clearOutcome(G) {
  UI.clearResult();
  if (G.awaken && G.awaken.stage === 'orb') removeOrb(G);
}

export function abortAll(G) {
  removePulse(G);
  G.run = null;
  G.resetAnim = null;
  endGhost(G);
  if (G.awaken) {
    if (G.awaken.group) G.awaken.group.parent?.remove(G.awaken.group);
    if (G.awaken.burst) G.awaken.burst.parent?.remove(G.awaken.burst);
    G.awaken = null;
  }
  UI.hideAwakenCard();
  UI.setRunButton(false);
  UI.clearResult();
}

export function update(G, dt) {
  if (G.run) updateRun(G, dt);
  if (G.resetAnim) {
    const ra = G.resetAnim;
    ra.t += dt;
    const k = Math.min(1, ra.t / RESET_TIME);
    const e = 1 - Math.pow(1 - k, 3);
    for (const id in ra.from) G.angles[id] = ra.from[id] * (1 - e);
    if (k >= 1) G.resetAnim = null;
  }
  if (G.run && G.run.pulse) updatePulse(G, dt);
  if (G.awaken) updateAwaken(G, dt);
  if (G.ghostView) updateGhost(G, dt);
  if (G.colorAnim) {
    const c = G.colorAnim;
    c.t += dt;
    const k = Math.min(1, c.t / 2);
    setSaturation(c.from + (1 - c.from) * k);
    if (k >= 1) G.colorAnim = null;
  }
}

function updateRun(G, dt) {
  const r = G.run;
  const lv = G.level;
  r.theta += dt * INPUT_SPEED * G.params.speedMul * (G.shift ? 3 : 1);
  const om = r.ev.omega;
  if (!r.ev.jam) {
    for (const id in G.angles) G.angles[id] = (om[id] || 0) * r.theta;
    const tk = Math.floor(r.theta * 8);
    if (tk !== r.tick) { r.tick = tk; G.sfx.tick(); }
    for (const s of r.outputs) {
      const n = Math.floor(Math.abs(G.angles[s]) + 1e-9);
      if (n !== (r.outRev[s] || 0)) { r.outRev[s] = n; G.sfx.chime(); }
    }
  } else {
    let i = 0;
    for (const id of r.ev.sol.reached) G.angles[id] = 0.005 * Math.sin(G.t * 70 + 1.7 * i++);
    if (!r.jamPlayed && r.theta > 0.12) { r.jamPlayed = true; G.sfx.jam(); }
  }
  if (!r.evaluated && r.theta >= lv.goal.evalInputRevs) {
    r.evaluated = true;
    const ev = r.ev;
    UI.showResult(describeRun(lv, ev, G.params.fb));
    G.tele.log('runResult', {
      category: ev.category,
      preds: ev.preds.map((p) => ({ type: p.type, ok: p.ok, measured: typeof p.measured === 'number' ? +p.measured.toFixed(4) : null })),
    });
    if (ev.category === 'success') {
      G.sfx.success();
      spawnOrb(G);
    }
  }
}

// ---------------------------------------------------------------- light pulse (F1 / F2)
function buildPulse(G, ev) {
  const lv = G.level, sol = ev.sol;
  const V = 7;
  const ps = lv.power.shaft;
  const arrive = { [ps]: { t: 0, z: G.frontZ + 0.5 } };
  const segs = [];
  const children = {};
  for (const s of sol.order) {
    const par = sol.parent[s];
    if (!par) continue;
    children[par.from] = (children[par.from] || 0) + 1;
    const A = arrive[par.from];
    const z = Lg.layerZ(par.layer) + 0.25;
    const pts = [shaftPoint(G, par.from, A.z), shaftPoint(G, par.from, z), shaftPoint(G, s, z)];
    const dur = pathLen(pts) / V;
    segs.push({ pts, t0: A.t, dur, end: false, shaft: s });
    arrive[s] = { t: A.t + dur, z };
  }
  if (!ev.jam) {
    for (const d of G.displays) {
      if (!(d.shaft in arrive)) continue;
      const dvId = d.driven || (d.cfg.legs ? d.cfg.legs[0] : null);
      let moves = true;
      if (d.driven) moves = !!ev.traces[d.driven]?.moves;
      if (d.cfg.legs) moves = d.cfg.legs.some((id) => ev.traces[id]?.moves);
      if (!moves) continue;
      const A = arrive[d.shaft];
      const z0 = dvId ? Lg.layerZ(lv.drivens.find((x) => x.id === dvId).layer) + 0.25 : A.z;
      const pts = [shaftPoint(G, d.shaft, A.z), shaftPoint(G, d.shaft, z0), d.anchor()];
      segs.push({ pts, t0: A.t, dur: pathLen(pts) / V, end: true });
      children[d.shaft] = (children[d.shaft] || 0) + 1;
    }
  }
  for (const sg of segs) if (sg.shaft && !children[sg.shaft]) sg.end = true;
  if (!segs.length) segs.push({ pts: [shaftPoint(G, ps, G.frontZ + 0.5)], t0: 0, dur: 0.01, end: true });
  if (ev.jam) {
    const c = sol.conflicts[0];
    const A = arrive[c.from];
    const z = Lg.layerZ(c.layer) + 0.25;
    const pts = [shaftPoint(G, c.from, A.z), shaftPoint(G, c.from, z), shaftPoint(G, c.to, z).lerp(shaftPoint(G, c.from, z), 0.5)];
    segs.push({ pts, t0: A.t, dur: pathLen(pts) / V, end: true });
  }
  const group = new THREE.Group();
  G.root.add(group);
  const color = ev.jam ? STATE.red : 0xcffaff;
  for (const sg of segs) {
    sg.sprite = makeSprite(color, ev.jam ? 1.0 : 0.85);
    sg.sprite.visible = false;
    group.add(sg.sprite);
  }
  return { segs, t: 0, group, jam: ev.jam };
}

function updatePulse(G, dt) {
  const p = G.run.pulse;
  p.t += dt;
  for (const sg of p.segs) {
    const s = sg.sprite;
    if (p.t < sg.t0) { s.visible = false; continue; }
    const k = (p.t - sg.t0) / sg.dur;
    if (k < 1) {
      s.visible = true;
      pointAlong(sg.pts, k, s.position);
      s.material.opacity = 1;
    } else if (sg.end) {
      s.visible = true;
      s.position.copy(sg.pts[sg.pts.length - 1]);
      const since = p.t - sg.t0 - sg.dur;
      s.material.opacity = p.jam ? 0.55 + 0.45 * Math.sin(G.t * 10) : Math.max(0, 1 - since / 1.8);
      s.scale.setScalar((p.jam ? 1.0 : 0.85) * (1 + 0.25 * Math.sin(since * 8)));
    } else s.visible = false;
  }
}

function removePulse(G) {
  const p = G.run && G.run.pulse;
  if (p) { p.group.parent?.remove(p.group); p.group.traverse((o) => o.material && o.material.dispose()); G.run.pulse = null; }
}

// ---------------------------------------------------------------- awakening
function spawnOrb(G) {
  const lv = G.level;
  const P = lv.pos[lv.power.shaft];
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 16), new THREE.MeshBasicMaterial({ color: 0xfff3cc }));
  const halo = makeSprite(STATE.gold, 2.3);
  const light = new THREE.PointLight(STATE.gold, 10, 8, 1.5);
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
  hit.userData.isOrbHit = true;
  g.add(core, halo, light, hit);
  g.position.set(P[0], P[1] + 2.7, G.frontZ + 0.9);
  G.root.add(g);
  G.awaken = { stage: 'orb', group: g, halo, light, core, hit, base: g.position.clone(), t: 0, ev: G.run.ev };
}

function removeOrb(G) {
  const a = G.awaken;
  if (!a) return;
  a.group.parent?.remove(a.group);
  G.awaken = null;
}

function awakenTarget(G, ev) {
  const sol = ev.sol;
  const ds = G.displays.filter((d) => d.shaft in sol.omega);
  ds.sort((a, b) => (sol.depth[b.shaft] || 0) - (sol.depth[a.shaft] || 0));
  return ds[0] || G.displays[0];
}

export function clickOrb(G) {
  const a = G.awaken;
  if (!a || a.stage !== 'orb') return;
  const sol = a.ev.sol;
  const target = awakenTarget(G, a.ev);
  const chain = [];
  for (let s = target.shaft; s != null; s = sol.parent[s] ? sol.parent[s].from : null) chain.unshift(s);
  const pts = [a.group.position.clone()];
  for (const s of chain) pts.push(shaftPoint(G, s, G.frontZ + 0.7));
  pts.push(target.anchor());
  a.stage = 'fly';
  a.t = 0;
  a.path = pts;
  a.dur = Math.max(1.3, pathLen(pts) / 6);
  a.target = target;
  G.sfx.whoosh();
  G.tele.log('awaken', { run: G.stats.runs });
}

function makeBurst(G, at) {
  const N = 70;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3);
  const vel = [];
  for (let i = 0; i < N; i++) {
    pos.set([at.x, at.y, at.z], i * 3);
    const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar(2 + Math.random() * 3);
    vel.push(v);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({
    color: STATE.gold, size: 0.22, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, map: glowTexture(),
  }));
  pts.renderOrder = 31;
  pts.userData.vel = vel;
  G.root.add(pts);
  return pts;
}

function updateAwaken(G, dt) {
  const a = G.awaken;
  a.t += dt;
  if (a.stage === 'orb') {
    a.group.position.y = a.base.y + 0.16 * Math.sin(a.t * 3);
    a.halo.scale.setScalar(2.3 + 0.35 * Math.sin(a.t * 5));
  } else if (a.stage === 'fly') {
    const k = Math.min(1, a.t / a.dur);
    pointAlong(a.path, easeInOut(k), a.group.position);
    a.halo.scale.setScalar(1.8 + 0.3 * Math.sin(a.t * 12));
    if (k >= 1) {
      a.stage = 'alive';
      a.t = 0;
      G.sfx.awaken();
      a.burst = makeBurst(G, a.group.position.clone());
      if (G.level.id === 'L6') {
        const p = loadProgress();
        if (!p.color) { p.color = true; saveProgress(p); }
        G.colorAnim = { t: 0, from: getSaturation() };
      }
    }
  } else if (a.stage === 'alive') {
    for (const d of G.displays) d.alive(a.t);
    const s = Math.max(0, 1 - a.t / 0.6);
    a.group.scale.setScalar(Math.max(0.001, s));
    a.light.intensity = 10 * s;
    if (a.burst) {
      const arr = a.burst.geometry.attributes.position.array;
      a.burst.userData.vel.forEach((v, i) => {
        arr[i * 3] += v.x * dt; arr[i * 3 + 1] += v.y * dt; arr[i * 3 + 2] += v.z * dt;
        v.multiplyScalar(0.97);
        v.y -= 1.2 * dt;
      });
      a.burst.geometry.attributes.position.needsUpdate = true;
      a.burst.material.opacity = Math.max(0, 1 - a.t / 1.6);
    }
    if (a.t >= 2.8) finishLevel(G);
  }
}

function finishLevel(G) {
  const a = G.awaken;
  a.stage = 'card';
  a.group.parent?.remove(a.group);
  if (a.burst) a.burst.parent?.remove(a.burst);
  for (const d of G.displays) d.endAlive();
  const lv = G.level;
  const time = (performance.now() - G.stats.start) / 1000;
  const prog = loadProgress();
  prog.done[lv.id] = { time: Math.round(time), runs: G.stats.runs, rejects: G.stats.rejects, at: new Date().toISOString() };
  let flowerText = null;
  if (Lg.isFreeLevel(lv)) {
    const stem = a.ev.traces.stem;
    const cam = G.cache.at.get('C|1');
    const speed = Math.abs(stem.k);
    prog.flower = { speed, part: cam ? cam.def.id : null, name: cam ? cam.def.name : '' };
    flowerText = '你的花：' + flowerWords(prog.flower);
  }
  saveProgress(prog);
  G.tele.log('levelComplete', {
    time: +time.toFixed(1), runs: G.stats.runs, rejects: G.stats.rejects,
    distinctConfigs: G.stats.configs.size, help: G.stats.help,
  });
  UI.showAwakenCard({
    title: lv.worldGain ? `世界有了：${lv.worldGain}` : `完成：${lv.title}`,
    sub: `${lv.id} · ${lv.title}${lv.chapter ? ' · ' + lv.chapter : ''}`,
    time, runs: G.stats.runs, extra: flowerText,
    color: lv.id === 'L6',
    last: G.levelOrder.indexOf(lv.id) === G.levelOrder.length - 1,
  });
}

// ---------------------------------------------------------------- watch goal (ghost demo)
export function startGhost(G) {
  const lv = G.level;
  if (Lg.isFreeLevel(lv) || G.ghostView || G.awaken) return;
  if (G.run) stopRun(G);
  const placed = Lg.toPlaced(lv, Lg.assignFromList(lv, lv.solution));
  const ev = Lg.evaluate(lv, placed);
  const at = new Map();
  placed.forEach((p) => at.set(p.shaft + '|' + p.layer, { def: G.parts[p.part], rot: p.rot }));
  const robot = lv.display.find((d) => d.type === 'robot');
  const gait = robot ? Lg.gaitKind(ev.traces, robot.legs) : null;
  const group = new THREE.Group();
  G.root.add(group);
  const ctx = { level: lv, ghost: true, front: () => G.frontZ };
  const displays = lv.display.map((d) => { const x = createDisplay(d, ctx); group.add(x.group); return x; });
  const P = lv.pos[lv.power.shaft];
  const pg = new THREE.Group();
  pg.position.set(P[0], P[1], G.frontZ - 0.05);
  const pw = createPower(lv.power.type);
  pw.traverse((o) => {
    if (!o.isMesh) return;
    if (o.userData.isPowerHit) { o.visible = false; return; }
    o.material = ghostMaterial; o.renderOrder = 20; o.castShadow = false;
  });
  pg.add(pw);
  group.add(pg);
  // screen-wide veil in front of the camera; the ghosts draw on top of it (depthTest off)
  const dim = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 4),
    new THREE.MeshBasicMaterial({ color: 0x0e1218, transparent: true, opacity: 0.55, depthWrite: false, depthTest: false }),
  );
  dim.renderOrder = 15;
  dim.frustumCulled = false;
  group.add(dim);
  placeVeil(G, dim);
  let wmin = Infinity;
  for (const d of displays) { const w = Math.abs(ev.omega[d.shaft] || 0); if (w > 1e-9) wmin = Math.min(wmin, w); }
  const revs = Math.min(8, Math.max(2, Number.isFinite(wmin) ? 2 / wmin : 2));
  const angles = {};
  G.ghostView = { t: 0, revs, speed: 1, group, displays, ev, at, gait, angles, pg, dim };
  G.tele.log('ghostView');
}

function placeVeil(G, dim) {
  const cam = G.camera;
  const fwd = new THREE.Vector3();
  cam.getWorldDirection(fwd);
  dim.position.copy(cam.position).addScaledVector(fwd, 1);
  dim.quaternion.copy(cam.quaternion);
  dim.scale.setScalar(Math.max(1, cam.aspect));
}

function updateGhost(G, dt) {
  const gv = G.ghostView;
  gv.t += dt;
  placeVeil(G, gv.dim);
  const theta = Math.max(0, gv.t - 0.3) * gv.speed;
  for (const s of G.level.shafts) gv.angles[s.id] = (gv.ev.omega[s.id] || 0) * Math.min(theta, gv.revs);
  const S = {
    angle: (id) => gv.angles[id] || 0,
    part: (shaft, layer) => gv.at.get(shaft + '|' + layer) || null,
    gait: gv.gait, dt, t: G.t,
    onBell: () => G.sfx.bell(),
  };
  for (const d of gv.displays) d.update(S);
  gv.pg.rotation.z = TAU * (gv.angles[G.level.power.shaft] || 0);
  if (theta >= gv.revs + 0.6) endGhost(G);
}

export function endGhost(G) {
  const gv = G.ghostView;
  if (!gv) return;
  gv.group.parent?.remove(gv.group);
  releaseMaterials(gv.group);
  G.ghostView = null;
}

// ---------------------------------------------------------------- revolution counters
export function setupLabels(G) {
  const lv = G.level;
  G.counters = [];
  const any = lv.display.some((d) => d.counter);
  if (any) {
    const P = lv.pos[lv.power.shaft];
    G.counters.push({ key: 'in', name: inputName(lv), shaft: lv.power.shaft, at: () => new THREE.Vector3(P[0] - 1.6, P[1] + 1.9, G.frontZ + 0.5) });
  }
  for (const d of G.displays) {
    if (d.counterShaft) G.counters.push({ key: d.type, name: d.label, shaft: d.counterShaft, at: d.labelAt });
  }
}

export function updateLabels(G) {
  const w = window.innerWidth, h = window.innerHeight;
  const hidden = G.menuOpen;
  for (const c of G.counters || []) {
    const el = UI.label(c.key);
    let v = 0;
    if (G.ghostView) v = Math.abs(G.ghostView.angles[c.shaft] || 0);
    else if (G.run) v = Math.abs(G.angles[c.shaft] || 0);
    else if (G.counts) v = G.counts[c.shaft] || 0;
    const p = c.at().project(G.camera);
    if (hidden || p.z > 1) { el.style.display = 'none'; continue; }
    el.style.display = '';
    el.style.transform = `translate(-50%, -100%) translate(${((p.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((-p.y * 0.5 + 0.5) * h).toFixed(1)}px)`;
    el.textContent = `${c.name} ${v.toFixed(1)} 圈`;
    el.classList.toggle('ghost', !!G.ghostView);
  }
}
