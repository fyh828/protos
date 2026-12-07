// Version switcher for prototypes that keep older versions playable.
//
// Add it to every version's index.html, with the relative path to the repo root:
//   <script src="../../shared/versions.js" defer></script>
// and put <span data-proto-versions></span> where the dropdown should appear
// (without one, it floats in the bottom-left corner).
//
// It loads prototypes.js, finds the entry whose `versions` list contains this
// page, and shows a dropdown of those versions plus a "What's new" button that
// lists each version's notes. It shows nothing when the page is not listed or
// the prototype has only one version, and never throws into the game.
(function () {
  'use strict';
  const me = document.currentScript;
  if (!me) return;
  const root = new URL('../', me.src);
  const dir = p => p.replace(/index\.html$/, '');

  function find() {
    const here = dir(location.pathname);
    for (const p of window.PROTOTYPES || []) {
      const vs = p.versions || [];
      const i = vs.findIndex(v => dir(new URL(v.path, root).pathname) === here);
      if (i >= 0) return { vs, cur: i };
    }
    return null;
  }

  const CSS = `
.pv { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
.pv select, .pv button { font: inherit; color: inherit; background: transparent; border: 1px solid; border-color: inherit; border-radius: 4px; padding: 0 4px; cursor: pointer; }
.pv select option { color: #222; background: #fff; }
.pv-float { position: fixed; left: 8px; bottom: 8px; z-index: 2147483000; padding: 4px 8px; border-radius: 6px; background: rgba(16, 18, 22, .85); color: #e6e6e6; border-color: #667; font: 12px/1.4 system-ui, sans-serif; }
.pv-pop { position: fixed; z-index: 2147483001; width: max-content; max-width: min(420px, calc(100vw - 16px)); max-height: 60vh; overflow: auto; box-sizing: border-box; padding: 10px 14px; border: 1px solid #3a4652; border-radius: 8px; background: #161c22; color: #dfe6ec; font: 12.5px/1.55 "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; box-shadow: 0 10px 28px rgba(0, 0, 0, .45); }
.pv-pop h4 { margin: 10px 0 2px; font-size: 13px; }
.pv-pop h4:first-child { margin-top: 0; }
.pv-pop h4 span { font-weight: 400; opacity: .65; }
.pv-pop .pv-here { color: #ffc24b; }
.pv-pop ul { margin: 0; padding-left: 18px; }`;

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const label = (v, i) => `${v.name}${i === 0 ? ' (latest)' : ''} · ${v.date}`;

  function render({ vs, cur }) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    let mount = document.querySelector('[data-proto-versions]');
    if (!mount) {
      mount = document.createElement('div');
      mount.className = 'pv-float';
      document.body.appendChild(mount);
    }
    mount.classList.add('pv');

    const select = document.createElement('select');
    select.setAttribute('aria-label', 'Version');
    vs.forEach((v, i) => select.add(new Option(label(v, i), new URL(v.path, root).href, i === cur, i === cur)));
    select.addEventListener('change', () => { location.href = select.value; });
    // Keep game shortcuts (Space, Esc on window) from firing while the dropdown has focus.
    select.addEventListener('keydown', e => e.stopPropagation());
    // Coming back through the history cache shows the page's own version again.
    window.addEventListener('pageshow', () => { select.selectedIndex = cur; });

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = "What's new";
    const pop = document.createElement('div');
    pop.className = 'pv-pop';
    pop.hidden = true;
    pop.innerHTML = vs.map((v, i) => `<h4${i === cur ? ' class="pv-here"' : ''}>${esc(label(v, i))}${i === cur ? ' <span>· playing</span>' : ''}</h4>
      <ul>${(v.notes || []).map(n => `<li>${esc(n)}</li>`).join('')}</ul>`).join('');
    document.body.appendChild(pop);

    const close = () => { pop.hidden = true; };
    btn.addEventListener('click', e => {
      e.stopPropagation();
      if (!pop.hidden) return close();
      pop.hidden = false;
      const r = btn.getBoundingClientRect();
      pop.style.left = Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8)) + 'px';
      if (r.top > innerHeight / 2) { pop.style.top = 'auto'; pop.style.bottom = (innerHeight - r.top + 6) + 'px'; }
      else { pop.style.bottom = 'auto'; pop.style.top = (r.bottom + 6) + 'px'; }
    });
    pop.addEventListener('click', e => e.stopPropagation());
    document.addEventListener('click', close);
    window.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    window.addEventListener('resize', close);

    mount.append(select, btn);
  }

  // The switcher must never break a prototype, so any failure just leaves it out.
  function go() {
    try { const f = find(); if (f && f.vs.length > 1) render(f); } catch (e) { /* skip */ }
  }

  if (window.PROTOTYPES) go();
  else {
    const s = document.createElement('script');
    s.src = new URL('prototypes.js', root).href;
    s.onload = go;
    document.head.appendChild(s);
  }
})();
