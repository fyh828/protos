// ?debug=1 panel (lil-gui): input speed, feedback level, showSpecs, collision circles,
// transmission graph, slot hit volumes, one-click solve, level jump, validator report,
// moderator help counter and telemetry export.
import * as THREE from 'three';
import * as Lg from './logic.js';

const LIL_GUI = 'https://cdn.jsdelivr.net/npm/lil-gui@0.21.0/dist/lil-gui.esm.min.js';

function textSprite(text) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(20,24,30,0.8)';
  g.fillRect(0, 8, 256, 48);
  g.fillStyle = '#fff';
  g.font = 'bold 30px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 33);
  const tex = new THREE.CanvasTexture(c);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(2.4, 0.6, 1);
  s.renderOrder = 40;
  return s;
}

function circle(r, color, z) {
  const pts = [];
  for (let i = 0; i <= 64; i++) { const a = (i / 64) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, z)); }
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.9 }));
  l.renderOrder = 40;
  return l;
}

export async function initDebug(G, api) {
  const { GUI } = await import(LIL_GUI);
  const gui = new GUI({ title: '调试面板 (debug=1)' });
  gui.domElement.style.top = '64px';  // keep the action buttons visible
  const st = {
    speed: 1, fb: G.params.fb, showSpecs: G.params.showSpecs,
    collision: false, graph: false, hits: false,
    level: G.level.id, tester: G.tele.testerId,
  };
  let overlay = null;

  function rebuild() {
    if (overlay) { overlay.parent?.remove(overlay); overlay = null; }
    if (!G.root || (!st.collision && !st.graph)) return;
    overlay = new THREE.Group();
    const lv = G.level;
    if (st.collision) {
      for (const p of G.cache.placed) {
        const def = G.parts[p.part];
        const [x, y] = lv.pos[p.shaft];
        const z = Lg.layerZ(p.layer) + 0.22;
        const g = new THREE.Group();
        g.position.set(x, y, 0);
        g.add(circle(def.R, 0xffffff, z));
        if (def.kind === 'gear') g.add(circle(def.r, 0x99ccff, z));
        overlay.add(g);
      }
      for (const s of lv.shafts) {
        const c = circle(Lg.K.SHAFT_R + Lg.K.SHAFT_CLEAR, 0xffaa55, G.frontZ);
        c.position.set(s.pos[0], s.pos[1], 0);
        overlay.add(c);
      }
      for (const dv of lv.drivens) {
        if (dv.type !== 'follower') continue;
        const { tip, top } = Lg.followerSegment(lv, dv);
        const z = Lg.layerZ(dv.layer) + 0.22;
        const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(tip[0], tip[1], z), new THREE.Vector3(top[0], top[1], z)]),
          new THREE.LineBasicMaterial({ color: 0xffaa55, depthTest: false }));
        l.renderOrder = 40;
        overlay.add(l);
      }
    }
    if (st.graph) {
      const z = G.frontZ + 0.4;
      for (const m of G.cache.sol.meshes) {
        const a = lv.pos[m.sa], b = lv.pos[m.sb];
        const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a[0], a[1], z), new THREE.Vector3(b[0], b[1], z)]),
          new THREE.LineBasicMaterial({ color: 0x66ffcc, depthTest: false }));
        l.renderOrder = 40;
        overlay.add(l);
        const s = textSprite(`${m.za}→${m.zb}  ×${(m.za / m.zb).toFixed(2)}`);
        s.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.4, z);
        overlay.add(s);
      }
      for (const [id, w] of Object.entries(G.cache.sol.omega)) {
        const p = lv.pos[id];
        const s = textSprite(`${id} ω=${(+w).toFixed(3)}${G.cache.sol.jam ? ' 卡死' : ''}`);
        s.position.set(p[0], p[1] - 0.7, z);
        overlay.add(s);
      }
    }
    G.root.add(overlay);
  }

  function applyHits() {
    if (!G.slots) return;
    for (const s of Object.values(G.slots)) s.hit.material.opacity = st.hits ? 0.22 : 0;
  }

  function showReport(text) {
    let el = document.getElementById('dbgReport');
    if (!el) {
      el = document.createElement('pre');
      el.id = 'dbgReport';
      el.title = '点击关闭';
      el.onclick = () => el.remove();
      document.body.appendChild(el);
    }
    el.textContent = text;
  }

  function reportFor(lv) {
    const r = Lg.validateLevel(lv);
    const c = r.counts, e = G.expected[lv.id];
    const diff = e ? Lg.compareCounts(c, e) : [];
    const ok = diff.length === 0 && r.solutionOk && r.initialOk && r.distractorOk;
    const lines = [
      `${lv.id} ${lv.title}: ${ok ? 'OK' : 'FAIL'}`,
      `  全部 / 合法 / 成功 / 能转但不对 / 只有动力在转 / 卡死`,
      `  ${c.configs} / ${c.legal} / ${c.success} / ${c.runsWrong} / ${c.idle} / ${c.jam}` + (e ? `   期望 ${e.configs} / ${e.legal} / ${e.success} / ${e.runsWrong} / ${e.idle} / ${e.jam}` : ''),
      `  solution 成功: ${r.solutionOk}  开局非成功: ${r.initialOk}  干扰项可运转: ${r.distractorOk} (${r.distractorRunsWrong})`,
      `  非法原因计数: ${JSON.stringify(r.illegal)}`,
      `  干扰零件: ${r.distractors.join(', ') || '-'}`,
    ];
    if (r.solutions.length <= 12) for (const s of r.solutions) lines.push('  解: ' + Lg.configHash(lv, s));
    else lines.push(`  解: ${r.solutions.length} 种`);
    return { ok, text: lines.join('\n') };
  }

  gui.add(st, 'speed', 0.1, 3, 0.1).name('输入速度 ×').onChange((v) => { G.params.speedMul = v; });
  gui.add(st, 'fb', { 'F0 只有画面': 0, 'F1 光脉冲+观测值': 1, 'F2 +症状描述': 2 }).name('反馈分级').onChange((v) => api.setFb(+v));
  gui.add(st, 'showSpecs').name('showSpecs 规格提示').onChange((v) => api.setSpecs(v));
  const vis = gui.addFolder('显示');
  vis.add(st, 'collision').name('碰撞圆').onChange(rebuild);
  vis.add(st, 'graph').name('传动图').onChange(rebuild);
  vis.add(st, 'hits').name('插槽命中体').onChange(applyHits);
  const ops = gui.addFolder('操作');
  ops.add({ f: () => api.solve() }, 'f').name('一键摆好');
  ops.add(st, 'level', G.levelOrder).name('跳关').onChange((id) => api.loadLevel(id));
  ops.add({ f: () => showReport(reportFor(G.level).text) }, 'f').name('校验报告（本关）');
  ops.add({ f: () => showReport(G.levelOrder.map((id) => reportFor(G.levels[id]).text).join('\n\n')) }, 'f').name('校验报告（全部）');
  ops.add({ f: () => api.help() }, 'f').name('记一次主持人求助');
  const tl = gui.addFolder('埋点');
  tl.add(st, 'tester').name('testerId').onFinishChange((v) => G.tele.setTester(v));
  tl.add({ f: () => api.exportTele() }, 'f').name('导出 JSON');
  tl.add({ f: () => { if (confirm('清空本机保存的全部埋点？')) G.tele.clear(); } }, 'f').name('清空埋点');

  G.onChange.push(() => {
    rebuild();
    applyHits();
    st.level = G.level.id;
    gui.controllersRecursive().forEach((c) => c.updateDisplay());
  });
}
