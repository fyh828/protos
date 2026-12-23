// Player-facing result text (plan 6.6): F1 = one line per goal with a countable observation,
// F2 = plus one symptom sentence that names what happened, never what to do. Pure: no DOM.
import { K, gaitKind, mod, conflictLoop } from './logic.js';

const SHAFT_NAMES = { pinwheel: '风车', arrowDial: '转盘', sunDial: '太阳', moonDial: '月亮' };

export function shaftName(level, id) {
  for (const d of level.display) if (d.shaft === id && SHAFT_NAMES[d.type]) return SHAFT_NAMES[d.type];
  if (level.drivens.some((dv) => dv.type === 'leg' && dv.shaft === id)) return '腿轴';
  if (id === level.power.shaft) return inputName(level);
  return null;
}

export const inputName = (level) => (level.power.type === 'windUpKey' ? '发条' : '摇柄');
const inputVerb = (level) => (level.power.type === 'windUpKey' ? '拧' : '摇');

export function fmt(x) {
  if (Math.abs(x - Math.round(x)) < 0.005) return String(Math.round(x));
  return (Math.round(x * 100) / 100).toString();
}

// smallest whole number of input turns for which every ratio target is a whole number
function ratioBase(level) {
  const vals = level.goal.predicates.filter((p) => p.type === 'ratio').map((p) => p.value);
  for (let n = 1; n <= 12; n++) if (vals.every((v) => Math.abs(v * n - Math.round(v * n)) < 1e-9)) return n;
  return 1;
}

const flowerCfg = (level) => level.display.find((d) => d.type === 'flower');
const petalAngle = (level, lift) => 75 * Math.min(lift / (flowerCfg(level)?.fullOpenLift || 0.8), 1);
const dirWord = (w) => (w > 0 ? '逆时针' : '顺时针');

function targetDirWord(level, dir) {
  const cw = level.power.dir === 'cw';
  return (dir === 'opposite') === cw ? '逆时针' : '顺时针';
}

function gaitObservation(level, ev, pr) {
  const a = ev.traces[pr.legs[0]], b = ev.traces[pr.legs[1]];
  const kind = gaitKind(ev.traces, pr.legs);
  if (kind === 'none') return '两条腿都没有挂上东西';
  if (kind === 'still') return '腿轴没有转，腿不动';
  if (kind === 'single') return `只有${a.attached ? '左' : '右'}腿在动`;
  const d = mod(a.rot - b.rot, 360);
  const phase = d === 0 ? '同时抬起、同时落下' : d === 180 ? '一前一后，相差半圈' : '相差 1/4 圈';
  return `左脚步幅 ${fmt(2 * a.rc)}，右脚步幅 ${fmt(2 * b.rc)}；两脚${phase}`;
}

export function observe(level, ev, p) {
  const pr = p.pred, w = typeof p.measured === 'number' ? p.measured : 0;
  switch (p.type) {
    case 'turns': {
      const name = shaftName(level, pr.shaft) || '输出轴';
      if (ev.jam) return `${name}卡住不动`;
      if (Math.abs(w) > K.EPS) return `${name}转起来了：${inputVerb(level)} 1 圈，${name}转 ${fmt(Math.abs(w))} 圈`;
      return `${name}没有转`;
    }
    case 'ratio': {
      const name = shaftName(level, pr.shaft) || '输出轴';
      const n = ratioBase(level);
      return `${inputVerb(level)} ${n} 圈，${name}转了 ${fmt(Math.abs(w) * n)} 圈（目标 ${fmt(pr.value * n)} 圈）`;
    }
    case 'direction': {
      const name = shaftName(level, pr.shaft) || '输出轴';
      const tgt = targetDirWord(level, pr.dir);
      if (Math.abs(w) <= K.EPS) return `${name}没有转（箭头：${tgt}）`;
      return `${name}${dirWord(w)}转（箭头：${tgt}）`;
    }
    case 'sliderMax': {
      const d = ev.traces[pr.driven];
      const bell = level.display.find((x) => x.type === 'hammerBell');
      if (!d.moves) return '锤子没有动';
      return `锤头最远到 ${d.max.toFixed(1)}（铃铛在 ${(bell ? bell.bellAt : pr.min).toFixed(1)}）`;
    }
    case 'gait': return gaitObservation(level, ev, pr);
    case 'cycles':
      return `${inputVerb(level)} ${pr.perInputRevs} 圈，花开合 ${fmt(p.measured || 0)} 次（目标 ${pr.count} 次）`;
    case 'peakLift': {
      const d = ev.traces[pr.driven];
      return `花瓣最大张开 ${Math.round(petalAngle(level, d.moves ? d.max : 0))}°（目标 ≥ ${Math.round(petalAngle(level, pr.min))}°）`;
    }
    case 'dwell':
      return `开到最大时停留了 ${Math.round((p.measured || 0) * 100)}% 的时间（目标 ≥ ${Math.round(pr.minFraction * 100)}%）`;
    case 'free': {
      if (ev.jam) return '卡住了';
      return p.ok ? '花动起来了' : '花没有动';
    }
    default: return p.type;
  }
}

const GAIT_SYMPTOM = {
  hop: '两只脚同时抬起、同时落下，原地蹦跳',
  stagger: '两只脚的节拍错开了，身体左右摇晃',
  limp: '一步大一步小，原地打转',
  single: '只有一条腿在迈步',
  still: '腿轴没有转',
  none: '腿没有动',
  walk: '步子的大小不对',
};

export function symptom(level, ev) {
  if (ev.category === 'success') return null;
  if (ev.jam) {
    const loop = conflictLoop(ev.sol);
    let name = null;
    for (const d of level.display) if (d.shaft && loop.shafts.has(d.shaft)) name = SHAFT_NAMES[d.type];
    return `有两条路线要求${name ? name : '同一个齿轮'}往相反方向转`;
  }
  const p = ev.preds.find((x) => !x.ok);
  if (!p) return null;
  const pr = p.pred, w = typeof p.measured === 'number' ? p.measured : 0;
  switch (p.type) {
    case 'turns':
      return ev.movingShafts.length ? '动力传到一半就断了' : `除了${inputName(level)}，什么都没动`;
    case 'ratio': {
      const name = shaftName(level, pr.shaft) || '输出轴';
      if (Math.abs(w) <= K.EPS) return `${name}没有转`;
      return Math.abs(w) < pr.value ? `${name}转得太慢` : `${name}转得太快`;
    }
    case 'direction': {
      const name = shaftName(level, pr.shaft) || '输出轴';
      return Math.abs(w) <= K.EPS ? `${name}没有转` : `${name}转的方向和箭头相反`;
    }
    case 'sliderMax': {
      const d = ev.traces[pr.driven];
      if (!d.moves) return '锤子没有动';
      return d.max < pr.min ? '锤子够不着铃铛' : '锤子撞过了头';
    }
    case 'gait': return GAIT_SYMPTOM[gaitKind(ev.traces, pr.legs)];
    case 'cycles': {
      const d = ev.traces[pr.driven];
      if (!d.moves) return '花没有动';
      return p.measured > pr.count ? '花开合得太频繁' : '花开合得太慢';
    }
    case 'peakLift': return '花只开到一半';
    case 'dwell': return '花开到最大时没有停留';
    case 'free': return '花没有动';
    default: return null;
  }
}

// fb: 0 / 1 / 2. Returns null for F0.
export function describeRun(level, ev, fb) {
  if (fb <= 0) return null;
  const head = ev.category === 'success' ? '达成！' : ev.jam ? '卡死了：齿轮互相顶住，谁也转不动' : null;
  const lines = ev.preds.map((p) => ({ ok: p.ok, text: observe(level, ev, p) }));
  return { head, lines, symptom: fb >= 2 ? symptom(level, ev) : null, category: ev.category };
}
