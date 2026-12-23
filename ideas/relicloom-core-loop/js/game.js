// RelicLoom core-loop prototype: boot, level building, the assemble / disassemble interaction
// and the frame loop. Running, results, the awakening and the goal ghost live in run.js.
import * as THREE from 'three';
import * as Lg from './logic.js';
import { createRenderer, fitLight, Rig } from './scene.js';
import { STATE, WORLD, setSaturation, setTint, disposeTree } from './paint.js';
import { createPartMesh, createGhostMesh, partBounds, createShaft, createBearing, createCollar, createSlotHit, createPower } from './meshes.js';
import { createDisplay, displayExtent } from './displays.js';
import { buildStage, stageMetrics, packTray, TRAY_TILT } from './stage.js';
import { createBackdrop } from './backdrop.js';
import { Fx, WARM, CREAM } from './fx.js';
import { Thumbs } from './thumbs.js';
import { Sfx } from './audio.js';
import { Telemetry } from './telemetry.js';
import * as Run from './run.js';
import * as UI from './ui.js';
import { loadProgress } from './progress.js';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const url = new URLSearchParams(location.search);
const intParam = (k, d) => { const v = parseInt(url.get(k), 10); return Number.isFinite(v) ? v : d; };

export const G = {
  params: {
    fb: Math.max(0, Math.min(2, intParam('fb', 1))),
    debug: url.get('debug') === '1',
    showSpecs: url.get('specs') !== '0',
    speedMul: 1,
  },
  sfx: new Sfx(),
  tele: new Telemetry(url.get('tester')),
  t: 0,
  angles: {},
  tweens: [],
  onChange: [],
  shift: false,
  mouse: new THREE.Vector2(9, 9),
  mousePx: { x: -999, y: -999 },
  ray: new THREE.Raycaster(),
  conflictObjs: [],
  hoverObj: null,
  menuOpen: true,
};
window.__relic = G; // handy for debugging in the console

// ---------------------------------------------------------------- boot
async function loadData() {
  const get = (p) => fetch(p).then((r) => { if (!r.ok) throw new Error(p + ' ' + r.status); return r.json(); });
  const parts = Lg.buildParts(await get('./data/parts.json'));
  const ids = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'L8'];
  const levels = await Promise.all(ids.map((id) => get(`./data/levels/${id}.json`)));
  const expected = await get('./data/expected.json');
  G.parts = parts;
  G.levelOrder = ids;
  G.levels = Object.fromEntries(levels.map((j) => [j.id, Lg.prepareLevel(j, parts)]));
  G.expected = expected;
}

// the page keeps its loading state, so no dead buttons show around the message
function bootFailed(msg) {
  document.getElementById('loader')?.remove();
  UI.fatal(msg);
}

async function boot() {
  const canvas = document.getElementById('c');
  try {
    Object.assign(G, createRenderer(canvas));
  } catch {
    bootFailed('浏览器没能启动三维画面（需要 WebGL 2）。请换用新版 Chrome、Edge 或 Firefox，并确认硬件加速是打开的。');
    return;
  }
  G.rig = new Rig(G.camera);
  G.backdrop = createBackdrop();
  G.fx = new Fx();
  G.scene.add(G.backdrop.mesh, G.fx.mesh);
  resize();
  window.addEventListener('resize', resize);
  setSaturation(loadProgress().color ? 1 : 0.35);
  UI.initUI({
    ghost: () => { if (blocked()) return; if (G.held) returnHeld(); Run.startGhost(G); },
    run: () => toggleRun(),
    reset: () => resetLevel(),
    levels: () => openMenu(),
    pickLevel: (id) => { G.sfx.unlock(); loadLevel(id); },
    exportTele: () => G.tele.export(),
    next: () => nextLevel(),
    closeMenu: () => { G.menuOpen = false; UI.hideMenu(); goLive(); },
  });
  bindInput(canvas);
  try {
    await loadData();
  } catch (e) {
    bootFailed('关卡数据加载失败：请用本地静态服务器打开（python3 -m http.server），不要直接双击文件。\n' + e.message);
    return;
  }
  const start = url.get('level') && G.levels[url.get('level')] ? url.get('level') : 'L1';
  G.urlLevel = url.get('level') && G.levels[url.get('level')] ? start : null;
  loadLevel(start, { silent: true });
  G.thumbs = new Thumbs(G);
  openMenu();
  if (G.params.debug) window.__relicApi = debugApi;
  if (G.params.debug) import('./debug.js').then((m) => m.initDebug(G, debugApi)).catch((e) => console.warn('debug panel failed', e));
  G.last = performance.now();
  frame(G.last); // compiles the shaders, so the first thing shown is a finished picture
  await Promise.race([G.backdrop.ready, new Promise((r) => setTimeout(r, 3000))]); // painted sky, or go on without it
  document.body.classList.remove('loading');
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  G.pipeline.resize(w, h);
  G.camera.aspect = w / h;
  G.camera.updateProjectionMatrix();
  if (G.level) placeCamera(0);
}

export function openMenu() {
  G.menuOpen = true;
  UI.showMenu(G, loadProgress());
}

// ---------------------------------------------------------------- level building
function levelFrame(lv) {
  const f = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  const grow = (x0, x1, y0, y1) => { f.minX = Math.min(f.minX, x0); f.maxX = Math.max(f.maxX, x1); f.minY = Math.min(f.minY, y0); f.maxY = Math.max(f.maxY, y1); };
  const pool = Object.keys(Lg.poolOf(lv));
  for (const s of lv.shafts) {
    let R = 0.6;
    for (const sl of lv.slots) if (sl.shaft === s.id) for (const p of pool) R = Math.max(R, lv.parts[p].R);
    for (const fx of lv.fixed) if (fx.shaft === s.id) R = Math.max(R, lv.parts[fx.part].R);
    if (s.id === lv.power.shaft) R = Math.max(R, 1.7);
    grow(s.pos[0] - R, s.pos[0] + R, s.pos[1] - R, s.pos[1] + R);
  }
  for (const d of lv.display) { const e = displayExtent(d, lv); grow(e.minX, e.maxX, e.minY, e.maxY); }
  return f;
}

// how a part lies in its tray cell: centred by its outline, whatever way it was last turned
const cellSide = (def) => { if (def.kind === 'gear') return 2 * def.R; const b = partBounds(def); return Math.max(b.maxX - b.minX, b.maxY - b.minY); };
function trayHome(it) {
  const b = partBounds(it.def), a = it.rot * DEG, c = Math.cos(a), s = Math.sin(a);
  const mx = (b.minX + b.maxX) / 2, my = (b.minY + b.maxY) / 2;
  return new THREE.Vector3(it.cell.x - (mx * c - my * s), G.bench.traySurfaceY + 0.26, -it.cell.y + (mx * s + my * c));
}

// Camera distance and target so every corner fits between the HUD margins (fractions of the
// window). A squarish window has no room beside the slab, so the goal card gets a strip on top.
const MARGIN = { top: 0.045, bottom: 0.115, side: 0.035 };
const VIEW = { az: -13 * DEG, el: 24 * DEG }; // default view: turned and raised enough to see every empty slot
const topMargin = () => MARGIN.top + 0.105 * THREE.MathUtils.smoothstep(1.62 - G.camera.aspect, 0, 0.26);
function fitView(corners, az, el, margin, target) {
  const c = target ? target.clone() : new THREE.Box3().setFromPoints(corners).getCenter(new THREE.Vector3());
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize();
  const up = new THREE.Vector3().crossVectors(dir, right), tan = Math.tan((G.camera.fov / 2) * DEG);
  const top = topMargin(), tv = tan * (1 - top - MARGIN.bottom), th = tan * G.camera.aspect * (1 - 2 * MARGIN.side);
  const pts = corners.map((p) => { const d = p.clone().sub(c); return [d.dot(right), d.dot(up), d.dot(dir)]; });
  let dist = 1;
  for (let pass = 0; pass < 6; pass++) { // recentre on what perspective actually shows
    dist = 1;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y, z] of pts) dist = Math.max(dist, Math.abs(x) / th + z, Math.abs(y) / tv + z);
    if (target) break;
    for (const [x, y, z] of pts) { const k = dist / (dist - z); x0 = Math.min(x0, x * k); x1 = Math.max(x1, x * k); y0 = Math.min(y0, y * k); y1 = Math.max(y1, y * k); }
    const sx = (x0 + x1) / 2, sy = (y0 + y1) / 2;
    c.addScaledVector(right, sx).addScaledVector(up, sy);
    for (const p of pts) { p[0] -= sx; p[1] -= sy; }
  }
  dist *= margin;
  if (!target) c.addScaledVector(up, -(MARGIN.bottom - top) * tan * dist);
  return { az, el, dist, target: c };
}

function mechCorners(f) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  return [V(f.minX - 1, f.minY - 0.6, 0), V(f.maxX + 1, f.minY - 0.6, 0), V(f.minX - 1, f.maxY + 0.5, 0), V(f.maxX + 1, f.maxY + 0.5, 0),
    V(f.minX - 1, f.minY, 3), V(f.maxX + 1, f.maxY, 3)];
}

// presets fitted to the slab and the tray; refitted when the window changes shape
function placeCamera(dur) {
  const f = G.frame, mid = new THREE.Vector3((f.minX + f.maxX) / 2, (f.minY + f.maxY) / 2, 0.8);
  G.rig.setPresets({
    1: fitView(G.bench.corners, VIEW.az, VIEW.el, 1.0),
    2: fitView(mechCorners(f), 58 * DEG, 14 * DEG, 1.05, mid),
    3: fitView(G.bench.corners, -4 * DEG, 76 * DEG, 1.0),
  });
  G.rig.minDist = G.rig.presets[1].dist * 0.32; G.rig.maxDist = G.rig.presets[1].dist * 1.7;
  G.rig.animateTo(G.rig.presets[1], dur);
}

// Drawn depth of a part. Every shaft sits a hair further forward than the one before, so teeth
// that overlap in a jam or a preview never share a plane and flicker.
const partZ = (shaft, layer) => Lg.layerZ(layer) + 0.006 * G.level.shafts.findIndex((s) => s.id === shaft);

function teardown() {
  if (!G.root) return;
  Run.abortAll(G);
  G.scene.remove(G.root);
  disposeTree(G.root);
  for (const t of G.bench.group.userData.textures) t.dispose();
  G.fx.clear();
  G.root = null;
  G.tweens = [];
  G.held = null;
  G.conflictObjs = [];
  G.hoverObj = null;
  UI.clearLabels();
}

export function loadLevel(id, opts = {}) {
  teardown();
  const lv = G.levels[id];
  G.level = lv;
  G.tele.level = id;
  const root = new THREE.Group();
  G.root = root;
  G.scene.add(root);
  const frame = levelFrame(lv);
  G.frame = frame;
  G.frontZ = Lg.layerZ(lv.layers - 1) + 0.2 + 0.3;

  // physical items: tray parts plus preassembled parts, tray order shuffled by level id.
  // Brass or steel is decoration, never a hint; this seed just happens to mix them well.
  const metalRnd = Lg.mulberry32(Lg.hashString(id + ':metal592'));
  const pool = [...lv.tray.map((p) => ({ part: p, initial: null })), ...lv.initial.map((i) => ({ part: i.part, initial: i }))];
  const shuffled = Lg.seededShuffle(pool.map((e, i) => ({ ...e, uid: i })), id);
  G.items = shuffled.map((e) => ({
    uid: e.uid, part: e.part, def: lv.parts[e.part], metal: metalRnd() < 0.5 ? 'brass' : 'steel',
    where: 'tray', slot: null, rot: 0, initial: e.initial, mesh: null, ghost: null, cell: null,
  }));
  const tray = packTray(G.items.map((it) => cellSide(it.def)), (t) => fitView(stageMetrics(frame, t).corners, VIEW.az, VIEW.el, 1).dist);
  G.items.forEach((it, i) => { it.cell = tray.cells[i]; });
  const bench = buildStage(frame, tray, Lg.hashString(id) % 1000 + 1);
  G.bench = bench;
  root.add(bench.group);
  const box = new THREE.Box3().setFromPoints(bench.corners), ball = box.getBoundingSphere(new THREE.Sphere());
  fitLight(G.sun, ball.center, ball.radius + 1.5);

  // shafts, bearings, slots
  G.shaftGroups = {}; G.shaftMeshes = {}; G.slots = {};
  for (const s of lv.shafts) {
    const g = new THREE.Group();
    g.position.set(s.pos[0], s.pos[1], 0);
    const m = createShaft(G.frontZ);
    g.add(m);
    root.add(g);
    const b = createBearing();
    b.position.set(s.pos[0], s.pos[1], b.position.z);
    root.add(b);
    G.shaftGroups[s.id] = g;
    G.shaftMeshes[s.id] = m;
  }
  for (const sl of lv.slots) {
    const [x, y] = lv.pos[sl.shaft];
    const z = Lg.layerZ(sl.layer);
    const collar = createCollar();
    collar.position.set(x, y, z);
    root.add(collar);
    const hit = createSlotHit();
    hit.position.set(x, y, z);
    hit.userData.slotId = sl.id;
    root.add(hit);
    G.slots[sl.id] = { slot: sl, collar, hit, item: null };
  }
  // power source on the front end of the power shaft
  G.power = createPower(lv.power.type);
  G.power.position.z = G.frontZ - 0.05;
  G.shaftGroups[lv.power.shaft].add(G.power);
  // fixed parts
  const fixedRnd = Lg.mulberry32(Lg.hashString(id + ':fixed'));
  G.fixed = lv.fixed.map((f, i) => {
    const mesh = createPartMesh(lv.parts[f.part], fixedRnd() < 0.5 ? 'brass' : 'steel', 300 + i);
    mesh.position.z = partZ(f.shaft, f.layer);
    mesh.userData.pick = { kind: 'fixed', def: lv.parts[f.part] };
    G.shaftGroups[f.shaft].add(mesh);
    return { placed: { shaft: f.shaft, layer: f.layer, part: f.part, rot: 0, slot: null }, mesh };
  });
  // items: into the tray, or straight into their preassembled slot
  for (const it of G.items) {
    it.mesh = createPartMesh(it.def, it.metal, 200 + it.uid);
    it.mesh.userData.pick = { kind: 'item', item: it };
    if (it.initial) {
      it.rot = it.initial.rot || 0;
      mountItem(it, it.initial.slot, false);
    } else {
      bench.trayGroup.add(it.mesh);
      it.mesh.position.copy(trayHome(it));
      it.mesh.quaternion.copy(LYING);
    }
  }
  // displays
  const dctx = { level: lv, ghost: false, front: () => G.frontZ, floorY: bench.tableY };
  G.displays = lv.display.map((d) => {
    const disp = createDisplay(d, dctx);
    root.add(disp.group);
    return disp;
  });
  G.tintables = [
    ...G.items.map((i) => i.mesh), ...G.fixed.map((f) => f.mesh), ...Object.values(G.shaftMeshes), G.power,
    ...G.displays.filter((d) => d.followerMesh).map((d) => d.followerMesh),
  ];
  G.angles = Object.fromEntries(lv.shafts.map((s) => [s.id, 0]));

  placeCamera(0);

  G.stats = { start: performance.now(), runs: 0, rejects: 0, configs: new Set(), help: 0 };
  G.held = null;
  G.cand = { ids: [], idx: 0, slotId: null, violations: [], legal: false };
  G.counts = null;
  refreshCache();
  UI.setLevel(G, lv);
  Run.setupLabels(G);
  G.live = false;
  if (!opts.silent) {
    G.menuOpen = false;
    UI.hideMenu();
    if (!opts.reset) goLive();
    else G.live = true;
  }
}

// the level's clock starts (and levelStart is logged) when it is first shown without the menu
function goLive() {
  if (G.live) return;
  G.live = true;
  G.stats.start = performance.now();
  G.tele.log('levelStart', { title: G.level.title, fb: G.params.fb, showSpecs: G.params.showSpecs });
}

function resetLevel() {
  if (!G.level) return;
  G.tele.log('levelReset');
  const keepStats = G.stats;
  loadLevel(G.level.id, { reset: true });
  G.stats = keepStats; // the attempt keeps its clock and counters
}

function nextLevel() {
  const i = G.levelOrder.indexOf(G.level.id);
  UI.hideAwakenCard();
  if (i >= 0 && i < G.levelOrder.length - 1) loadLevel(G.levelOrder[i + 1]);
  else openMenu();
}

// ---------------------------------------------------------------- placement model
export function currentPlaced() {
  const placed = [], refs = [];
  for (const f of G.fixed) { placed.push(f.placed); refs.push({ mesh: f.mesh, fixed: true }); }
  for (const sl of G.level.slots) {
    const it = G.slots[sl.id].item;
    if (!it) continue;
    placed.push({ shaft: sl.shaft, layer: sl.layer, part: it.part, rot: it.rot, slot: sl.id });
    refs.push({ mesh: it.mesh, item: it });
  }
  return { placed, refs };
}

export function currentAssign() {
  return G.level.slots.map((sl) => { const it = G.slots[sl.id].item; return it ? { part: it.part, rot: it.rot } : null; });
}

export function refreshCache() {
  const { placed, refs } = currentPlaced();
  const sol = Lg.solve(G.level, placed);
  const traces = Lg.traceDrivens(G.level, placed, sol.omega, 1);
  const robot = G.level.display.find((d) => d.type === 'robot');
  const at = new Map();
  placed.forEach((p) => at.set(p.shaft + '|' + p.layer, { def: G.parts[p.part], rot: p.rot }));
  G.cache = { placed, refs, sol, traces, at, gait: robot ? Lg.gaitKind(traces, robot.legs) : null };
  updateGearPhases();
  for (const sl of G.level.slots) G.slots[sl.id].collar.visible = !G.slots[sl.id].item;
  G.onChange.forEach((f) => f());
}

// Tooth phases so meshing gears interlock at angle 0 (and therefore at every angle).
function gearPhaseFrom(level, pa, phaseA, pb) {
  const A = level.pos[pa.shaft], B = level.pos[pb.shaft];
  const za = G.parts[pa.part].z, zb = G.parts[pb.part].z;
  const beta = Math.atan2(B[1] - A[1], B[0] - A[0]);
  let fa = ((beta - phaseA) * za) / TAU;
  fa -= Math.floor(fa);
  return beta + Math.PI - ((0.5 - fa) * TAU) / zb;
}

function updateGearPhases() {
  const { placed, refs } = G.cache;
  const meshes = Lg.meshesOf(G.level, placed);
  const adj = placed.map(() => []);
  for (const m of meshes) { adj[m.a].push(m.b); adj[m.b].push(m.a); }
  const ps = G.level.power.shaft;
  const gears = placed.map((p, i) => i).filter((i) => G.parts[placed[i].part].kind === 'gear');
  gears.sort((i, j) => (placed[j].shaft === ps) - (placed[i].shaft === ps));
  const phase = new Array(placed.length).fill(null);
  for (const root of gears) {
    if (phase[root] != null) continue;
    phase[root] = refs[root].mesh.userData.phase ?? 0;
    const q = [root];
    while (q.length) {
      const i = q.shift();
      for (const j of adj[i]) {
        if (phase[j] != null) continue;
        phase[j] = gearPhaseFrom(G.level, placed[i], phase[i], placed[j]);
        q.push(j);
      }
    }
  }
  placed.forEach((p, i) => {
    const ud = refs[i].mesh.userData;
    ud.phase = phase[i] ?? 0;
    ud.bodyTarget = G.parts[p.part].kind === 'gear' ? ud.phase : p.rot * DEG;
  });
}

// put an item onto a slot (animated snap or instant)
function mountItem(it, slotId, animate) {
  const s = G.slots[slotId];
  const sl = s.slot;
  s.item = it;
  it.where = 'slot';
  it.slot = slotId;
  const g = G.shaftGroups[sl.shaft];
  const z = partZ(sl.shaft, sl.layer);
  if (animate) {
    g.attach(it.mesh);
    it.mesh.position.set(0, 0, z + 0.9);
    it.mesh.quaternion.identity();
    tweenTo(it.mesh, new THREE.Vector3(0, 0, z), new THREE.Quaternion(), 0.12);
  } else {
    g.add(it.mesh);
    it.mesh.position.set(0, 0, z);
    it.mesh.quaternion.identity();
  }
}

// ---------------------------------------------------------------- tweens
function tweenTo(obj, pos, quat, dur, done) {
  G.tweens = G.tweens.filter((t) => t.obj !== obj);
  G.tweens.push({ obj, p0: obj.position.clone(), p1: pos.clone(), q0: obj.quaternion.clone(), q1: quat.clone(), t: 0, dur, done });
}

function updateTweens(dt) {
  G.tweens = G.tweens.filter((tw) => {
    tw.t += dt;
    const k = Math.min(1, tw.t / tw.dur);
    const e = 1 - Math.pow(1 - k, 3);
    tw.obj.position.lerpVectors(tw.p0, tw.p1, e);
    tw.obj.quaternion.slerpQuaternions(tw.q0, tw.q1, e);
    if (k >= 1) { if (tw.done) tw.done(); return false; }
    return true;
  });
}

// ---------------------------------------------------------------- picking and placing
const LYING = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
const LYING_WORLD = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), TRAY_TILT - Math.PI / 2);
const STANDING = new THREE.Quaternion();

function pickItem(it) {
  if (G.run || G.resetAnim) Run.stopRun(G, true);
  Run.clearOutcome(G);
  const from = it.where === 'slot' ? it.slot : 'tray';
  if (it.where === 'slot') {
    G.slots[it.slot].item = null;
    G.tele.log('remove', { part: it.part, slot: it.slot });
    it.slot = null;
    refreshCache();
  }
  G.tweens = G.tweens.filter((t) => t.obj !== it.mesh);
  it.where = 'hand';
  G.root.attach(it.mesh);
  it.mesh.userData.bodyTarget = it.rot * DEG;
  G.held = it;
  if (!it.ghost) {
    it.ghost = createGhostMesh(it.def);
    it.ghost.visible = false;
    G.root.add(it.ghost);
  }
  G.cand = { ids: [], idx: 0, slotId: null, violations: [], legal: false };
  G.sfx.pick();
  G.tele.log('pick', { part: it.part, from });
}

export function returnHeld() {
  const it = G.held;
  if (!it) return;
  G.held = null;
  if (it.ghost) it.ghost.visible = false;
  it.mesh.visible = true;
  G.conflictObjs = [];
  it.where = 'tray';
  it.slot = null;
  G.bench.trayGroup.attach(it.mesh);
  tweenTo(it.mesh, trayHome(it), LYING, 0.25);
  UI.hideTooltip();
}

const REASON_ORDER = ['occupied', 'teeth', 'sweep', 'shaft', 'follower', 'overlift'];
const GENERIC = { gear: '旁边的齿轮', crank: '旁边的曲柄', cam: '旁边的凸轮' };
function reasonText(v, all) {
  const other = v.a === all.length - 1 ? v.b : v.a;
  const od = other != null ? G.parts[all[other].part] : null;
  const name = od ? (G.params.showSpecs ? od.name : GENERIC[od.kind]) : '';
  switch (v.type) {
    case 'occupied': return '这里已经有零件了';
    case 'teeth': return `和${name}的齿撞在一起了`;
    case 'sweep': return `转起来会撞到${name}`;
    case 'shaft': return '会碰到旁边的轴';
    case 'follower': return '会顶住从动杆';
    case 'overlift': return '凸轮太高，从动杆顶到头了';
    default: return v.type;
  }
}

function mainViolation(vs) {
  return vs.slice().sort((a, b) => REASON_ORDER.indexOf(a.type) - REASON_ORDER.indexOf(b.type))[0];
}

function screenOf(v3) {
  const p = v3.clone().project(G.camera);
  return { x: (p.x * 0.5 + 0.5) * window.innerWidth, y: (-p.y * 0.5 + 0.5) * window.innerHeight, behind: p.z > 1 };
}

function slotsNear(list, px) {
  const out = [];
  for (const sl of list) {
    const [x, y] = G.level.pos[sl.shaft];
    const s = screenOf(new THREE.Vector3(x, y, Lg.layerZ(sl.layer)));
    const d = Math.hypot(s.x - G.mousePx.x, s.y - G.mousePx.y);
    if (!s.behind && d <= px) out.push({ id: sl.id, d });
  }
  return out.sort((a, b) => a.d - b.d).map((e) => e.id);
}

function computeCandidates() {
  const lv = G.level;
  const empty = lv.slots.filter((sl) => !G.slots[sl.id].item);
  const hits = G.ray.intersectObjects(empty.map((sl) => G.slots[sl.id].hit), false).map((h) => h.object.userData.slotId);
  let ids = [...new Set([...hits, ...slotsNear(empty, 48)])];
  if (!ids.length) ids = slotsNear(lv.slots.filter((sl) => G.slots[sl.id].item), 48);
  const same = ids.length === G.cand.ids.length && ids.every((x, i) => x === G.cand.ids[i]);
  if (!same) { G.cand.ids = ids; G.cand.idx = 0; }
  const slotId = ids.length ? ids[G.cand.idx % ids.length] : null;
  if (slotId !== G.cand.slotId || G.cand.dirty) {
    G.cand.slotId = slotId;
    G.cand.dirty = false;
    evaluateCandidate(true);
  }
}

function evaluateCandidate(log) {
  const it = G.held;
  const slotId = G.cand.slotId;
  G.conflictObjs = [];
  if (!slotId) { it.ghost.visible = false; return; }
  const sl = G.level.slotById[slotId];
  const { placed, refs } = G.cache;
  const cand = { shaft: sl.shaft, layer: sl.layer, part: it.part, rot: it.rot, slot: sl.id };
  const all = [...placed, cand];
  const vs = Lg.checkLegality(G.level, all, all.length - 1);
  G.cand.violations = vs;
  G.cand.legal = vs.length === 0;
  G.cand.all = all;
  // ghost at the real slot position
  const g = it.ghost;
  G.shaftGroups[sl.shaft].add(g);
  g.position.set(0, 0, partZ(sl.shaft, sl.layer));
  g.quaternion.identity();
  let ang = it.rot * DEG;
  if (it.def.kind === 'gear') {
    ang = 0;
    for (let j = 0; j < placed.length; j++) {
      const p = placed[j];
      if (p.layer !== sl.layer || p.shaft === sl.shaft || G.parts[p.part].kind !== 'gear') continue;
      const d = Lg.dist(G.level.pos[p.shaft], G.level.pos[sl.shaft]);
      if (Math.abs(d - (G.parts[p.part].r + it.def.r)) <= Lg.K.MESH_TOL) { ang = gearPhaseFrom(G.level, p, refs[j].mesh.userData.phase ?? 0, cand); break; }
    }
  }
  g.userData.body.rotation.z = ang;
  g.userData.setLegal(G.cand.legal);
  g.visible = true;
  for (const v of vs) {
    const other = v.a === all.length - 1 ? v.b : v.a;
    if (other != null && other < placed.length) G.conflictObjs.push(refs[other].mesh);
    if (v.type === 'shaft') G.conflictObjs.push(G.shaftMeshes[v.shaft]);
    if (v.type === 'follower' || v.type === 'overlift') {
      const d = G.displays.find((x) => x.followerMesh);
      if (d) G.conflictObjs.push(d.followerMesh);
    }
  }
  if (log) {
    const mv = vs.length ? mainViolation(vs) : null;
    G.tele.log('hoverSlot', { slot: slotId, part: it.part, legal: G.cand.legal, reason: mv ? mv.type : null });
  }
}

function tryPlace() {
  const it = G.held;
  const slotId = G.cand.slotId;
  if (!G.cand.legal) {
    const mv = mainViolation(G.cand.violations);
    UI.hint(reasonText(mv, G.cand.all), 'bad', 2800);
    G.sfx.reject();
    G.ghostShake = 0.32;
    G.stats.rejects++;
    G.tele.log('reject', { part: it.part, slot: slotId, rot: it.rot, reason: mv.type });
    return;
  }
  G.held = null;
  it.ghost.visible = false;
  G.conflictObjs = [];
  it.mesh.visible = true;
  mountItem(it, slotId, true);
  refreshCache();
  G.sfx.place();
  G.tele.log('place', { part: it.part, slot: slotId, rot: it.rot });
  UI.hideTooltip();
}

function rotateHeld() {
  const it = G.held;
  if (!it) return;
  it.rot = (it.rot + 90) % 360;
  it.mesh.userData.bodyTarget = (it.mesh.userData.bodyTarget ?? 0) + 90 * DEG;
  G.sfx.rotate();
  if (G.cand.slotId) evaluateCandidate(false);
}

export function toggleRun() {
  if (G.awaken && G.awaken.stage !== 'orb') return;
  if (G.ghostView) Run.endGhost(G);
  if (G.held) returnHeld();
  if (G.run) Run.stopRun(G);
  else Run.startRun(G);
}

// ---------------------------------------------------------------- hover and click targets
function hoverTarget() {
  const objs = [];
  if (G.awaken && G.awaken.stage === 'orb') objs.push(G.awaken.hit);
  objs.push(G.power.userData.hit);
  for (const it of G.items) if (it.where !== 'hand') objs.push(it.mesh);
  for (const f of G.fixed) objs.push(f.mesh);
  const hits = G.ray.intersectObjects(objs, true);
  for (const h of hits) {
    let o = h.object;
    if (o.userData.isOrbHit) return { kind: 'orb' };
    if (o.userData.isPowerHit) return { kind: 'power', obj: G.power };
    while (o && !o.userData.pick) o = o.parent;
    if (o) return { ...o.userData.pick, obj: o };
  }
  return null;
}

function updateHover() {
  const h = hoverTarget();
  G.hoverObj = null;
  if (!h) { UI.hideTooltip(); document.body.style.cursor = ''; return; }
  document.body.style.cursor = 'pointer';
  if (h.kind === 'orb') { UI.tooltip('点击光球', G.mousePx); return; }
  if (h.kind === 'power') { G.hoverObj = G.power; UI.tooltip(G.run ? '动力源：点击停止' : '动力源：点击试运转（空格）', G.mousePx); return; }
  if (h.kind === 'fixed') {
    document.body.style.cursor = '';
    if (G.params.showSpecs) UI.tooltip(h.def.name + '（固定）', G.mousePx); else UI.hideTooltip();
    return;
  }
  G.hoverObj = h.obj;
  if (G.params.showSpecs) UI.tooltip(h.item.def.name, G.mousePx); else UI.hideTooltip();
}

function heldFollow(dt) {
  const it = G.held;
  const ray = G.ray.ray;
  const p = new THREE.Vector3();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -(G.frontZ + 1.7)); // just in front of the outputs
  let lying = false;
  if (!ray.intersectPlane(plane, p) || p.y < G.bench.tableY + 0.9) {
    const n = new THREE.Vector3(0, Math.cos(TRAY_TILT), Math.sin(TRAY_TILT));
    const origin = G.bench.trayGroup.position.clone().addScaledVector(n, 0.9);
    const tp = new THREE.Plane().setFromNormalAndCoplanarPoint(n, origin);
    if (ray.intersectPlane(tp, p)) lying = true;
  }
  it.mesh.position.copy(p);
  it.mesh.quaternion.slerp(lying ? LYING_WORLD : STANDING, Math.min(1, dt * 14));
}

function updateHeld(dt) {
  computeCandidates();
  const it = G.held;
  if (G.cand.slotId) {
    it.mesh.visible = false;
    const mv = G.cand.legal ? null : mainViolation(G.cand.violations);
    if (mv) UI.tooltip(reasonText(mv, G.cand.all), G.mousePx, 'bad');
    else if (G.cand.ids.length > 1) UI.tooltip(`Tab 切换插槽（${G.cand.idx % G.cand.ids.length + 1}/${G.cand.ids.length}）`, G.mousePx);
    else UI.hideTooltip();
  } else {
    it.mesh.visible = true;
    UI.hideTooltip();
  }
  heldFollow(dt);
  if (G.ghostShake > 0 && it.ghost.visible) {
    G.ghostShake -= dt;
    it.ghost.position.x = Math.sin(G.ghostShake * 60) * 0.12 * (G.ghostShake / 0.32);
  } else if (it.ghost.visible) it.ghost.position.x = 0;
}

// ---------------------------------------------------------------- input
function bindInput(canvas) {
  const setMouse = (e) => {
    G.mousePx = { x: e.clientX, y: e.clientY };
    G.mouse.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  };
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    setMouse(e);
    if (e.button === 2) G.rdrag = { x: e.clientX, y: e.clientY, moved: 0 };
    if (e.button === 0) G.ldown = true;
  });
  window.addEventListener('pointermove', (e) => {
    G.rig.leanTo((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    if (G.rdrag) {
      const dx = e.clientX - G.rdrag.x, dy = e.clientY - G.rdrag.y;
      G.rdrag.moved += Math.abs(dx) + Math.abs(dy);
      G.rdrag.x = e.clientX; G.rdrag.y = e.clientY;
      if (G.rdrag.moved > 4) G.rig.orbit(dx, dy);
    }
    if (e.target === canvas || G.held) setMouse(e);
  });
  window.addEventListener('pointerup', (e) => {
    if (e.button === 2 && G.rdrag) {
      const click = G.rdrag.moved <= 4;
      G.rdrag = null;
      if (click && e.target === canvas) onRightClick();
    }
    if (e.button === 0 && G.ldown) {
      G.ldown = false;
      if (e.target === canvas) onLeftClick();
    }
  });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); G.rig.zoom(Math.sign(e.deltaY)); }, { passive: false });
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.key === 'Shift') G.shift = true;
    if (G.menuOpen) return;
    if (e.key === 'Escape') {
      if (G.ghostView) Run.endGhost(G);
      else if (G.held) returnHeld();
      return;
    }
    if (blocked()) return;
    if (e.key === 'r' || e.key === 'R') rotateHeld();
    else if (e.key === 'Tab') {
      e.preventDefault();
      if (G.held && G.cand.ids.length > 1) { G.cand.idx = (G.cand.idx + 1) % G.cand.ids.length; G.cand.slotId = null; }
    } else if (e.key === ' ') { e.preventDefault(); toggleRun(); }
    else if (e.key === '1' || e.key === '2' || e.key === '3') G.rig.goPreset(e.key);
  });
  window.addEventListener('keyup', (e) => { if (e.key === 'Shift') G.shift = false; });
  window.addEventListener('blur', () => { G.shift = false; });
}

function blocked() {
  return G.menuOpen || (G.awaken && G.awaken.stage !== 'orb');
}

function onLeftClick() {
  if (blocked()) return;
  if (G.ghostView) { Run.endGhost(G); return; }
  if (G.held) {
    if (G.cand.slotId) { tryPlace(); return; }
    const h = hoverTarget();
    if (h && h.kind === 'power') { returnHeld(); Run.startRun(G); return; }
    returnHeld();
    return;
  }
  const h = hoverTarget();
  if (!h) return;
  if (h.kind === 'orb') Run.clickOrb(G);
  else if (h.kind === 'power') toggleRun();
  else if (h.kind === 'item') pickItem(h.item);
}

function onRightClick() {
  if (blocked()) return;
  if (G.held) returnHeld();
}

// ---------------------------------------------------------------- tints
function applyTints() {
  const want = new Map();
  if (G.hoverObj) want.set(G.hoverObj, [STATE.cyan, 0.35]);
  for (const o of G.conflictObjs) want.set(o, [STATE.red, 0.75]);
  if (G.run && G.run.jamObjs && G.run.theta > 0.15) {
    const k = 0.5 + 0.3 * Math.sin(G.t * 9);
    for (const o of G.run.jamObjs) want.set(o, [STATE.red, k]);
  }
  for (const o of G.tintables) {
    const w = want.get(o);
    const key = w ? w[0] + ':' + w[1].toFixed(2) : '';
    if (o.userData.tintKey !== key) {
      setTint(o, w ? w[0] : null, w ? w[1] : 0);
      o.userData.tintKey = key;
    }
  }
}

// ---------------------------------------------------------------- frame loop
function frame(now) {
  const raw = now - G.last, dt = Math.min(0.05, raw / 1000);
  G.last = now;
  G.t += dt;
  WORLD.uTime.value = G.t;
  G.fx.begin();
  if (G.level) {
    G.rig.update(dt);
    G.ray.setFromCamera(G.mouse, G.camera);
    updateTweens(dt);
    // parts ease toward their own angle (R rotation, gear tooth phase)
    for (const it of G.items) {
      const b = it.mesh.userData.body, tgt = it.mesh.userData.bodyTarget ?? 0;
      b.rotation.z += (tgt - b.rotation.z) * Math.min(1, dt * 18);
    }
    for (const f of G.fixed) f.mesh.userData.body.rotation.z = f.mesh.userData.bodyTarget ?? 0;
    if (!G.menuOpen && !blocked() && !G.ghostView) {
      if (G.held) updateHeld(dt);
      else updateHover();
    } else if (!G.held) { G.hoverObj = null; UI.hideTooltip(); document.body.style.cursor = ''; }
    Run.update(G, dt);
    for (const id in G.shaftGroups) G.shaftGroups[id].rotation.z = TAU * (G.angles[id] || 0);
    const S = {
      angle: (id) => G.angles[id] || 0,
      part: (shaft, layer) => G.cache.at.get(shaft + '|' + layer) || null,
      gait: G.cache.gait,
      dt, t: G.t,
      onBell: (p) => { G.sfx.bell(); G.fx.burst(p, { n: 16, speed: 3, life: 0.6, size: 0.1, gravity: 0.5, colors: [CREAM, WARM] }); },
    };
    for (const d of G.displays) d.update(S);
    applyTints();
    Run.updateLabels(G);
    UI.updateHint(G);
    G.fx.update(dt);
    G.fx.motes(G.t, { minX: G.bench.left - 5, maxX: G.bench.right + 5, minY: G.bench.lowY, maxY: G.bench.top + 1 });
  }
  G.fx.end();
  G.backdrop.update(G.camera, G.rig);
  const soft = G.menuOpen ? 1 : 0, k = Math.min(1, dt * 6);
  G.pipeline.blur += (soft - G.pipeline.blur) * k;
  G.pipeline.dim += (soft * 0.22 - G.pipeline.dim) * k;
  if (G.pipeline.blur < 0.002) G.pipeline.blur = 0;
  G.pipeline.render(G.scene, G.camera);
  G.pipeline.adapt(raw);
  if (G.menuOpen && G.thumbs && G.t > 0.1) { const id = G.thumbs.step(); if (id) UI.setThumb(id, G.thumbs.url[id]); }
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- debug hooks
const debugApi = {
  loadLevel: (id) => loadLevel(id),
  solve() { this.setLayout(G.level.solution); },
  // test hook: put parts straight into slots, e.g. [{slot:'s1', part:'gear_z16', rot:0}]
  setLayout(list) {
    this.clearSlots();
    for (const s of list) {
      const it = G.items.find((i) => i.where === 'tray' && i.part === s.part);
      if (!it) continue;
      it.rot = s.rot || 0;
      mountItem(it, s.slot, false);
    }
    refreshCache();
  },
  clearSlots() {
    if (G.run || G.resetAnim) Run.stopRun(G, true);
    if (G.held) returnHeld();
    Run.clearOutcome(G);
    for (const sl of G.level.slots) {
      const it = G.slots[sl.id].item;
      if (!it) continue;
      G.slots[sl.id].item = null;
      it.where = 'tray'; it.slot = null;
      G.bench.trayGroup.attach(it.mesh);
      it.mesh.position.copy(trayHome(it)); it.mesh.quaternion.copy(LYING);
    }
    refreshCache();
  },
  help() { G.stats.help++; G.tele.log('help', { count: G.stats.help }); UI.hint('已记录一次主持人求助', 'info', 1500); },
  exportTele: () => G.tele.export(),
  setFb(v) { G.params.fb = v; },
  setSpecs(v) { G.params.showSpecs = v; },
};

boot().catch((e) => { console.error(e); bootFailed('启动失败，请刷新页面再试。\n' + e.message); });
