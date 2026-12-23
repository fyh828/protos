// HTML overlay: goal card and results, action buttons, hint line, tooltip, counters,
// level select menu and the awakening card.
import { loadProgress, flowerWords } from './progress.js';

const $ = (id) => document.getElementById(id);
let H = {};
let hintMsg = null;

export function initUI(handlers) {
  H = handlers;
  $('btnGhost').onclick = () => H.ghost();
  $('btnRun').onclick = () => H.run();
  $('btnReset').onclick = () => H.reset();
  $('btnLevels').onclick = () => H.levels();
  $('awNext').onclick = () => H.next();
  $('awMenu').onclick = () => { hideAwakenCard(); H.levels(); };
  $('menuClose').onclick = () => H.closeMenu();
  $('btnExport').onclick = () => H.exportTele();
  for (const b of document.querySelectorAll('#hud button')) b.addEventListener('keydown', (e) => { if (e.key === ' ') e.preventDefault(); });
}

export function fatal(msg) {
  const el = $('fatal');
  el.textContent = msg;
  el.style.display = 'block';
}

const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function setLevel(G, lv) {
  $('lvTag').textContent = `${lv.id} · ${lv.title}${lv.chapter ? ' · ' + lv.chapter : ''}`;
  $('goalText').textContent = lv.goalText;
  const free = lv.goal.predicates[0]?.type === 'free';
  $('btnGhost').style.display = free ? 'none' : '';
  clearResult();
  setRunButton(false);
  hintMsg = null;
}

export function setRunButton(running) {
  $('btnRun').innerHTML = running ? '停止 <kbd>空格</kbd>' : '试运转 <kbd>空格</kbd>';
  $('btnRun').classList.toggle('on', running);
}

export function clearResult() {
  $('checks').innerHTML = '';
  $('symptom').textContent = '';
  $('symptom').style.display = 'none';
  $('goalCard').classList.remove('ok', 'jam');
}

export function showResult(desc) {
  clearResult();
  if (!desc) return;
  const box = $('checks');
  if (desc.head) {
    const h = document.createElement('div');
    h.className = 'head ' + (desc.category === 'success' ? 'ok' : 'bad');
    h.textContent = desc.head;
    box.appendChild(h);
  }
  for (const l of desc.lines) {
    const d = document.createElement('div');
    d.className = 'check ' + (l.ok ? 'ok' : 'bad');
    d.innerHTML = `<span class="mark">${l.ok ? '✓' : '✗'}</span><span></span>`;
    d.lastChild.textContent = l.text;
    box.appendChild(d);
  }
  if (desc.symptom) {
    $('symptom').textContent = desc.symptom;
    $('symptom').style.display = '';
  }
  $('goalCard').classList.toggle('ok', desc.category === 'success');
  $('goalCard').classList.toggle('jam', desc.category === 'jam');
}

// temporary message on the hint line; otherwise the line shows what to do next
export function hint(text, kind = 'info', ms = 2500) {
  hintMsg = { text, kind, until: performance.now() + ms };
}

export function updateHint(G) {
  const el = $('hint');
  let text, kind = 'info';
  if (hintMsg && performance.now() < hintMsg.until) { text = hintMsg.text; kind = hintMsg.kind; }
  else if (G.ghostView) text = '目标演示：只显示输出物件 · 点击任意处结束';
  else if (G.awaken && G.awaken.stage === 'orb') { text = '成了！点击发光的光球'; kind = 'gold'; }
  else if (G.awaken) text = '';
  else if (G.held) text = '移到轴上的插槽：青色能装，红色装不上 · R 旋转 · Tab 切换插槽 · 右键或 Esc 放回';
  else if (G.run) text = '试运转中 · 空格或点动力源停止 · 按住 Shift 加速';
  else if (!G.items.some((i) => i.where === 'slot') && !G.level.initial.length) text = '点托盘里的零件拿起来，装到轴上的空插槽（暗色轴套）';
  else text = '点动力源或按空格试运转 · 点已经装上的零件可以取下';
  if (el.dataset.text !== text || el.dataset.kind !== kind) {
    el.textContent = text;
    el.dataset.text = text;
    el.dataset.kind = kind;
    el.className = kind;
  }
}

export function tooltip(text, px, kind = '') {
  const el = $('tooltip');
  el.textContent = text;
  el.className = kind;
  el.style.display = 'block';
  el.style.transform = `translate(${px.x + 16}px, ${px.y + 14}px)`;
}

export function hideTooltip() { $('tooltip').style.display = 'none'; }

// counters drawn next to their objects
const labelEls = new Map();
export function label(key) {
  let el = labelEls.get(key);
  if (!el) {
    el = document.createElement('div');
    el.className = 'counter';
    $('labels').appendChild(el);
    labelEls.set(key, el);
  }
  return el;
}
export function clearLabels() { labelEls.forEach((el) => el.remove()); labelEls.clear(); }

// ---------------------------------------------------------------- menu
export function showMenu(G, prog = loadProgress()) {
  const grid = $('levelGrid');
  grid.innerHTML = '';
  let firstOpen = null;
  for (const id of G.levelOrder || []) {
    const lv = G.levels[id];
    const done = prog.done[id];
    const bonus = id === 'L7' || id === 'L8';
    if (!done && !bonus && !firstOpen) firstOpen = id;
    const card = document.createElement('button');
    card.className = 'lvcard' + (done ? ' done' : '');
    let extra = '';
    if (done) extra += `<div class="meta">✓ 用时 ${fmtTime(done.time)} · 试运转 ${done.runs} 次</div>`;
    if (id === 'L8' && prog.flower) extra += `<div class="meta">${escapeHtml('你的花：' + flowerWords(prog.flower))}</div>`;
    card.innerHTML = `<div class="id">${id}${bonus ? ' <span class="tag">加分</span>' : ''}${lv.chapter ? ` <span class="tag ch">${lv.chapter}</span>` : ''}</div>
      <div class="title">${escapeHtml(lv.title)}</div>${extra}`;
    card.onclick = () => H.pickLevel(id);
    grid.appendChild(card);
  }
  const start = G.urlLevel || firstOpen || 'L7';
  $('menuStart').textContent = G.urlLevel || prog.done.L1 ? `${prog.done.L1 ? '继续' : '开始'}（${start} ${G.levels[start]?.title || ''}）` : '开始（L1 咬合）';
  $('menuStart').onclick = () => { G.urlLevel = null; H.pickLevel(start); };
  $('menuInfo').textContent = `反馈 F${G.params.fb} · 规格提示${G.params.showSpecs ? '开' : '关'} · 试玩者 ${G.tele.testerId}${prog.color ? ' · 世界已恢复色彩' : ''}`;
  $('menuClose').style.display = G.level && G.stats ? '' : 'none';
  $('menu').style.display = 'flex';
}

export function hideMenu() { $('menu').style.display = 'none'; }

// ---------------------------------------------------------------- awakening card
export function showAwakenCard(info) {
  $('awTitle').textContent = info.title;
  $('awSub').textContent = info.sub;
  $('awStats').textContent = `用时 ${fmtTime(info.time)} · 试运转 ${info.runs} 次`;
  $('awExtra').textContent = info.extra || (info.color ? '世界恢复了色彩。' : '');
  $('awExtra').style.display = info.extra || info.color ? '' : 'none';
  $('awNext').textContent = info.last ? '返回选关' : '下一关';
  $('awMenu').style.display = info.last ? 'none' : '';
  $('awaken').style.display = 'flex';
}

export function hideAwakenCard() { $('awaken').style.display = 'none'; }

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
