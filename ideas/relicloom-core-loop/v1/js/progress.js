// Progress lives only in localStorage (no save system): finished levels, whether the world's
// colour came back (L6) and the player's own flower from L8.
const KEY = 'relicloom.progress.v1';

export function loadProgress() {
  const base = { done: {}, color: false, flower: null };
  try { return { ...base, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return base; }
}

export function saveProgress(p) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* ignore */ }
}

export function clearProgress() { localStorage.removeItem(KEY); }

// L8: how the player's own flower moves, in words
export function flowerWords(f) {
  if (!f) return '';
  const sp = f.speed > 1.5 ? '快' : f.speed < 0.75 ? '慢' : '中速';
  return `${sp}开合 · ${f.name}`;
}
