// HTML overlay: goal card and results, action buttons, hint line, tooltip, counters,
// level select menu and the awakening card.
import { loadProgress, flowerWords } from './progress.js';
import { brushTexture } from './paint.js';

const $ = (id) => document.getElementById(id);
let H = {};
let hintMsg = null;
const icon = (name) => `<svg class="i"><use href="#i-${name}"/></svg>`;
// Chinese may break a line anywhere; keep short clauses and bracketed notes whole instead
const phrases = (t) => (String(t).match(/（[^）]*）[，。；：、！？]*|[^，。；：、！？（]+[，。；：、！？]*/g) || [])
  .map((x) => (x.length <= 15 ? `<span class="nb">${escapeHtml(x)}</span>` : escapeHtml(x))).join('<wbr>');

// the same brush dabs that shade the 3D models, as a faint grain on the panels
function brushGrain() {
  const src = brushTexture().image, c = document.createElement('canvas');
  c.width = c.height = src.width;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < d.data.length; i += 4) d.data[i] = d.data[i + 1] = d.data[i + 2]; // tone channel only
  g.putImageData(d, 0, 0);
  c.toBlob((b) => { if (b) document.documentElement.style.setProperty('--dabs', `url("${URL.createObjectURL(b)}")`); }, 'image/webp', 0.8);
}

export function initUI(handlers) {
  H = handlers;
  brushGrain();
  for (const el of document.querySelectorAll('.sub, .menuControls span')) el.innerHTML = phrases(el.textContent);
  setRunButton(false);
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
  $('goalText').innerHTML = phrases(lv.goalText);
  const free = lv.goal.predicates[0]?.type === 'free';
  $('btnGhost').style.display = free ? 'none' : '';
  clearResult();
  setRunButton(false);
  hintMsg = null;
}

export function setRunButton(running) {
  $('btnRun').innerHTML = `${icon(running ? 'stop' : 'play')}${running ? '停止' : '试运转'}<kbd>空格</kbd>`;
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
    h.innerHTML = phrases(desc.head);
    box.appendChild(h);
  }
  for (const l of desc.lines) {
    const d = document.createElement('div');
    d.className = 'check ' + (l.ok ? 'ok' : 'bad');
    d.innerHTML = `<span class="mark">${icon(l.ok ? 'ok' : 'bad')}</span><span></span>`;
    d.lastChild.innerHTML = phrases(l.text);
    box.appendChild(d);
  }
  if (desc.symptom) {
    $('symptom').innerHTML = phrases(desc.symptom);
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
    card.className = 'lvcard' + (done ? ' done' : '') + (G.stats && G.live && G.level?.id === id ? ' cur' : '');
    card.dataset.level = id;
    let meta = [bonus ? '加分关' : '', lv.chapter || ''].filter(Boolean).join(' · ');
    if (done) meta = `用时 ${fmtTime(done.time)} · 试运转 ${done.runs} 次`;
    let extra = meta && `<div class="meta">${meta}</div>`;
    if (id === 'L8' && prog.flower) extra = `<div class="meta fl" title="${escapeHtml('你的花：' + flowerWords(prog.flower))}">${escapeHtml(flowerWords(prog.flower))}</div>`;
    card.innerHTML = `<div class="thumb"><img alt=""><span class="id">${id}</span>${done ? `<span class="seal">${icon('ok')}</span>` : ''}</div>
      <div class="cap"><div class="title">${escapeHtml(lv.title)}</div>${extra}</div>`;
    card.onclick = () => H.pickLevel(id);
    grid.appendChild(card);
    setThumb(id, G.thumbs?.url[id]);
  }
  const allDone = G.levelOrder.every((id) => prog.done[id]);
  const start = G.urlLevel || firstOpen || G.levelOrder.find((id) => !prog.done[id]) || 'L1';
  grid.querySelector(`[data-level="${start}"]`)?.classList.add('next');
  $('menuStart').innerHTML = `${icon('play')}${allDone ? '重玩' : prog.done.L1 ? '继续' : '开始'} · ${start} ${escapeHtml(G.levels[start]?.title || '')}`;
  $('menuStart').onclick = () => { G.urlLevel = null; H.pickLevel(start); };
  $('menuInfo').textContent = `反馈 F${G.params.fb} · 规格提示${G.params.showSpecs ? '开' : '关'} · 试玩者 ${G.tele.testerId}${prog.color ? ' · 世界已恢复色彩' : ''}`;
  $('menuClose').style.display = G.level && G.stats ? '' : 'none';
  $('menu').style.display = 'flex';
  document.body.classList.add('menu-open');
}

export function setThumb(id, url) {
  const img = url && document.querySelector(`.lvcard[data-level="${id}"] img`);
  if (!img || img.src === url) return;
  img.src = url;
  img.decode().catch(() => {}).then(() => img.classList.add('in'));
}

export function hideMenu() { $('menu').style.display = 'none'; document.body.classList.remove('menu-open'); }

// ---------------------------------------------------------------- awakening
// buttons and key legend step aside from the moment the orb is clicked until the card is answered
export function beginAwakening() { document.body.classList.add('awakening'); }

export function showAwakenCard(info) {
  $('awTitle').textContent = info.title;
  $('awSub').textContent = info.sub;
  $('awStats').textContent = `用时 ${fmtTime(info.time)} · 试运转 ${info.runs} 次`;
  $('awExtra').textContent = info.extra || (info.color ? '世界恢复了色彩。' : '');
  $('awExtra').style.display = info.extra || info.color ? '' : 'none';
  $('awNext').innerHTML = info.last ? `${icon('grid')}返回选关` : `下一关${icon('next')}`;
  $('awMenu').style.display = info.last ? 'none' : '';
  $('awaken').style.display = 'flex';
}

export function hideAwakenCard() { $('awaken').style.display = 'none'; document.body.classList.remove('awakening'); }

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
