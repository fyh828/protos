// Test run, light pulse, result card, the awakening orb, the "watch goal" ghost and the
// revolution counters. Works on the shared game state G built by game.js.
import * as THREE from 'three';
import * as Lg from './logic.js';
import { setSaturation, getSaturation, setWave, disposeTree } from './paint.js';
import { createOrb, lightOrb, createVeil, KIND, GOLD, CREAM, WARM, JAM } from './fx.js';
import { createDisplay, ghostPaint } from './displays.js';
import { createPower } from './meshes.js';
import { describeRun, inputName } from './feedback-text.js';
import { loadProgress, saveProgress, flowerWords } from './progress.js';
import * as UI from './ui.js';

const TAU = Math.PI * 2;
const INPUT_SPEED = 0.5; // input revolutions per second (Shift = x3)
const RESET_TIME = 0.3;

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
  G.run = null;
  G.resetAnim = null;
  endGhost(G);
  removeOrb(G);
  if (G.colorAnim) endColorAnim(G); // leaving mid-flood: the world is already repaired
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
    // colour floods outward from the flower, slowly at first, until it has washed over the sky
    const c = G.colorAnim;
    c.t += dt;
    setWave(c.center, 60 * Math.pow(Math.min(1, c.t / FLOOD_TIME), 2.2));
    if (c.t >= FLOOD_TIME) endColorAnim(G);
  }
}

const FLOOD_TIME = 2.8;
function endColorAnim(G) { G.colorAnim = null; setWave(null, -1); setSaturation(1); }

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
  return { segs, t: 0, jam: ev.jam };
}

// a bright bead with a fading tail runs down each path, then lingers where the motion ends
const Q = new THREE.Vector3();
function updatePulse(G, dt) {
  const p = G.run.pulse, c = p.jam ? JAM : WARM;
  p.t += dt;
  for (const sg of p.segs) {
    const u = p.t - sg.t0;
    if (u < 0) continue;
    const len = Math.max(0.01, pathLen(sg.pts)), head = u / sg.dur;
    for (let i = 0; i < 12; i++) { // tail: 1.6 u long, still draining after the head arrives
      const k = head - (i * 0.14) / len;
      if (k < 0 || (k > 1 && i === 0)) continue;
      if (k > 1) continue;
      pointAlong(sg.pts, k, Q);
      const f = 1 - i / 12;
      G.fx.add(Q, i === 0 ? 0.66 : 0.4 * f + 0.06, c, i === 0 ? 1.5 : 0.95 * f * f, i === 0 ? 2.2 : 0.9, true, 0.75);
    }
    if (head >= 1 && sg.end) {
      const since = u - sg.dur, end = sg.pts[sg.pts.length - 1];
      if (p.jam) { // redrawn eight times a second, like a hand-animated impact
        const step = Math.floor(G.t * 8), pop = 1 + 0.9 * Math.max(0, 1 - since / 0.18);
        G.fx.add(end, (0.78 + 0.1 * Math.sin(step * 2.1)) * pop, JAM, 1, 0, true, 1, KIND.CLASH, step * 1.3);
      } else {
        G.fx.add(end, 0.7 * (1 + 0.18 * Math.sin(since * 8)), c, Math.max(0, 1 - since / 1.8) * 1.4, 1.6, true, 0.7);
      }
    }
  }
}

// ---------------------------------------------------------------- awakening
function spawnOrb(G) {
  const P = G.level.pos[G.level.power.shaft];
  const g = createOrb();
  g.position.set(P[0], P[1] + 2.7, G.frontZ + 0.9);
  G.root.add(g);
  G.awaken = { stage: 'orb', group: g, hit: g.userData.hit, base: g.position.clone(), t: 0, trail: [], ev: G.run.ev };
  G.fx.burst(g.position, { n: 26, speed: 2.4, life: 0.8, size: 0.09, gravity: 0.2 });
}

function removeOrb(G) {
  const a = G.awaken;
  if (!a) return;
  if (a.group) { a.group.parent?.remove(a.group); disposeTree(a.group); }
  lightOrb(null, 0);
  G.awaken = null;
}

// halo, slow rays of light and a ring of sparkles around the pearl
function drawOrb(G, a, power) {
  const p = a.group.position, t = a.t;
  const grow = Math.min(1, t / 0.45), beat = 1 + 0.08 * Math.sin(t * 5);
  lightOrb(p, 1.15 * power * grow * beat);
  // the halo sits at the pearl's centre, so depth keeps it behind the pearl's front half
  G.fx.add(p, 2.1 * beat * grow, GOLD, 0.6 * power, 0, false, 0.8, KIND.RAYS, t * 0.35);
  G.fx.add(p, 1.7 * grow, GOLD, 0.5 * power, 0, false, 0.8, KIND.RAYS, 1 - t * 0.22);
  G.fx.add(p, 1.15 * beat * grow, GOLD, 0.8 * power, 0, false, 0.8);
  for (let i = 0; i < 9; i++) {
    const ang = t * (0.9 + 0.06 * i) + i * 2.399, r = (0.62 + 0.24 * Math.sin(t * 1.7 + i * 1.9)) * grow, tilt = 0.5 + 0.35 * Math.sin(i * 1.3);
    Q.set(p.x + r * Math.cos(ang), p.y + r * Math.sin(ang) * tilt, p.z + r * Math.sin(ang) * (1 - tilt));
    G.fx.add(Q, 0.1 + 0.05 * Math.sin(t * 6 + i * 2), CREAM, power * (0.7 + 0.5 * Math.sin(t * 4 + i * 1.7)), 1.8, true, 0.3);
  }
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
  UI.beginAwakening();
  G.sfx.whoosh();
  G.tele.log('awaken', { run: G.stats.runs });
}

function updateAwaken(G, dt) {
  const a = G.awaken;
  a.t += dt;
  if (a.stage === 'orb') {
    a.group.position.y = a.base.y + 0.16 * Math.sin(a.t * 3);
    drawOrb(G, a, 1);
  } else if (a.stage === 'fly') {
    const k = Math.min(1, a.t / a.dur);
    pointAlong(a.path, easeInOut(k), a.group.position);
    a.trail.unshift(a.group.position.clone());
    a.trail.length = Math.min(a.trail.length, 26);
    a.trail.forEach((p, i) => { const f = 1 - i / 26; G.fx.add(p, 0.55 * f + 0.05, GOLD, 0.7 * f * f, 0.5, false, 0.6); });
    drawOrb(G, a, 1);
    if (k >= 1) {
      const at = a.group.position.clone();
      a.stage = 'alive';
      a.t = 0;
      G.sfx.awaken();
      G.fx.burst(at, { n: 110, speed: 5.5, life: 1.7, size: 0.15, gravity: 1.8 });
      if (G.level.id === 'L6') {
        const p = loadProgress();
        if (!p.color) { p.color = true; saveProgress(p); }
        if (getSaturation() < 1) G.colorAnim = { t: 0, center: at };
      }
    }
  } else if (a.stage === 'alive') {
    for (const d of G.displays) d.alive(a.t);
    const s = Math.max(0, 1 - a.t / 0.6), p = a.group.position, w = a.t / 0.7;
    a.group.scale.setScalar(Math.max(0.001, s));
    lightOrb(p, 1.35 * s + 1.1 * Math.max(0, Math.sin(Math.min(1, a.t / 2.6) * Math.PI)));
    if (w < 1) { // flash and an opening ring
      const open = 1 - (1 - w) * (1 - w), late = Math.max(0, (w - 0.18) / 0.82);
      G.fx.add(p, 1.2 + 3.2 * w, GOLD, 1.8 * (1 - w) * (1 - w), 0, true);
      G.fx.add(p, 0.6 + 3.9 * open, GOLD, 1.5 * (1 - w), 0.075 * (1 - 0.7 * w), true, 0.6, KIND.RING, 0.4);
      if (late > 0) G.fx.add(p, 0.4 + 2.5 * (1 - (1 - late) * (1 - late)), CREAM, 1.1 * (1 - late), 0.05 * (1 - 0.6 * late), true, 0.3, KIND.RING, 2.6);
    }
    if (a.t >= 2.8) finishLevel(G);
  }
}

function finishLevel(G) {
  const a = G.awaken;
  a.stage = 'card';
  a.group.parent?.remove(a.group);
  disposeTree(a.group);
  a.group = null;
  lightOrb(null, 0);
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
    if (!o.isMesh || o.userData.isPowerHit) return;
    o.material.dispose();
    o.material = ghostPaint({ pal: 'brass' }); o.renderOrder = 20; o.castShadow = false; o.receiveShadow = false;
  });
  pg.add(pw);
  group.add(pg);
  const veil = createVeil();
  group.add(veil);
  let wmin = Infinity;
  for (const d of displays) { const w = Math.abs(ev.omega[d.shaft] || 0); if (w > 1e-9) wmin = Math.min(wmin, w); }
  const revs = Math.min(8, Math.max(2, Number.isFinite(wmin) ? 2 / wmin : 2));
  const angles = {};
  G.ghostView = { t: 0, revs, speed: 1, group, displays, ev, at, gait, angles, pg, veil };
  showOutputs(G, false);
  G.tele.log('ghostView');
}

function updateGhost(G, dt) {
  const gv = G.ghostView;
  gv.t += dt;
  gv.veil.userData.fade(easeInOut(Math.min(1, gv.t / 0.35)));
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
  disposeTree(gv.group);
  G.ghostView = null;
  showOutputs(G, true);
}

// the demo stands in for the real output objects and handle; showing both would read as two machines
function showOutputs(G, on) {
  for (const d of G.displays) d.group.visible = on;
  G.power.visible = on;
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
    const text = `${c.name}<b>${v.toFixed(1)}</b>圈`;
    if (el.dataset.text !== text) { el.innerHTML = text; el.dataset.text = text; }
    el.classList.toggle('ghost', !!G.ghostView);
  }
}
