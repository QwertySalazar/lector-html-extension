// Selector de elementos: pasa el ratón, haz clic y ves el HTML de ese elemento.
(() => {
  if (window.__lhPickerStart) { window.__lhPickerStart(); return; }

  const Z = 2147483647;
  const ours = new Set();
  let box, label, hint, panel, cur = null, active = false;

  function describe(el) {
    let s = el.localName;
    if (el.id) s += '#' + el.id;
    if (el.classList && el.classList.length) s += '.' + [...el.classList].slice(0, 3).join('.');
    return s;
  }

  function mk(css) {
    const d = document.createElement('div');
    d.style.cssText = css;
    ours.add(d);
    document.documentElement.appendChild(d);
    return d;
  }

  function isOurs(el) {
    for (const o of ours) if (o === el || o.contains(el)) return true;
    return false;
  }

  function onMove(e) {
    const el = e.target;
    if (!el || isOurs(el) || el === document.documentElement) return;
    cur = el;
    const r = el.getBoundingClientRect();
    Object.assign(box.style, { top: r.top + 'px', left: r.left + 'px', width: r.width + 'px', height: r.height + 'px', display: 'block' });
    label.textContent = describe(el) + '  ' + Math.round(r.width) + '×' + Math.round(r.height);
    label.style.display = 'block';
    label.style.top = Math.max(0, r.top - 24) + 'px';
    label.style.left = Math.max(0, r.left) + 'px';
  }

  function block(e) {
    if (isOurs(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
  }

  function onClick(e) {
    if (isOurs(e.target)) return;
    block(e);
    if (!cur) return;
    const el = cur;
    const html = window.__lhSerialize(el);
    const sel = describe(el);
    stop();
    try {
      chrome.storage.local.set({ picked: { html, selector: sel, url: location.href, fresh: true } });
    } catch (_) { /* contexto de extensión recargado */ }
    showPanel(html, sel);
  }

  function onKey(e) {
    if (e.key === 'Escape') { block(e); stop(); }
  }

  const EVENTS = ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'dblclick', 'contextmenu'];

  function start() {
    if (active) return;
    active = true;
    if (panel) { panel.remove(); ours.delete(panel); panel = null; }
    box = mk(`position:fixed;z-index:${Z};pointer-events:none;outline:2px solid #4f8cff;background:rgba(79,140,255,.15);display:none;transition:all .05s`);
    label = mk(`position:fixed;z-index:${Z};pointer-events:none;background:#1e2533;color:#fff;font:12px/1.6 monospace;padding:1px 6px;border-radius:3px;display:none;white-space:nowrap`);
    hint = mk(`position:fixed;z-index:${Z};top:10px;left:50%;transform:translateX(-50%);background:#4f8cff;color:#fff;font:bold 13px sans-serif;padding:8px 14px;border-radius:6px;box-shadow:0 2px 10px rgba(0,0,0,.3);pointer-events:none`);
    hint.textContent = 'Haz clic en un elemento para ver su HTML · Esc para cancelar';
    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKey, true);
    EVENTS.forEach(ev => document.addEventListener(ev, block, true));
  }

  function stop() {
    active = false;
    document.removeEventListener('mousemove', onMove, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('keydown', onKey, true);
    EVENTS.forEach(ev => document.removeEventListener(ev, block, true));
    [box, label, hint].forEach(n => { if (n) { n.remove(); ours.delete(n); } });
    cur = null;
  }

  function copy(text, btn) {
    const done = () => { btn.textContent = '¡Copiado!'; setTimeout(() => (btn.textContent = 'Copiar'), 1500); };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, () => fallback());
    } else fallback();
    function fallback() {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      done();
    }
  }

  function showPanel(html, sel) {
    panel = mk(`position:fixed;z-index:${Z};right:16px;bottom:16px;width:min(680px,92vw);height:min(55vh,520px)`);
    const root = panel.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>
        .w{display:flex;flex-direction:column;height:100%;background:#151a23;color:#d7dde8;border:1px solid #2c3546;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.45);font:13px sans-serif;overflow:hidden}
        .h{display:flex;align-items:center;gap:6px;padding:8px 10px;background:#1e2533;border-bottom:1px solid #2c3546}
        .t{flex:1;font:bold 12px monospace;color:#8fb6ff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        button{background:#2c3546;color:#fff;border:0;border-radius:5px;padding:5px 10px;cursor:pointer;font:12px sans-serif}
        button:hover{background:#4f8cff}
        pre{flex:1;margin:0;padding:10px;overflow:auto;font:12px/1.5 Consolas,monospace;white-space:pre;color:#d7dde8}
        .n{padding:4px 10px;font-size:11px;color:#7d889b;border-top:1px solid #2c3546}
      </style>
      <div class="w">
        <div class="h"><span class="t"></span>
          <button id="c">Copiar</button><button id="o">Elegir otro</button><button id="x">✕</button></div>
        <pre></pre>
        <div class="n">También lo verás en la pestaña «Elemento» de la extensión.</div>
      </div>`;
    root.querySelector('.t').textContent = sel;
    root.querySelector('pre').textContent = html;
    root.getElementById('c').onclick = e => copy(html, e.currentTarget);
    root.getElementById('o').onclick = () => start();
    root.getElementById('x').onclick = () => { panel.remove(); ours.delete(panel); panel = null; };
  }

  window.__lhPickerStart = start;
  start();
})();
