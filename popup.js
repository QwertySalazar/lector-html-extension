const $ = id => document.getElementById(id);
const codeEl = $('code');

let tab = null;
let info = null;                       // título, url, estadísticas
const texts = { dom: null, source: null, sel: { msg: 'Escribe una class o selector CSS arriba (ej. div.question-card o .titulo) y pulsa «Sacar».' }, el: null };
let mode = 'dom';
let marks = [];
let markIdx = -1;

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// ---------- Colores ----------
function hlTag(t) {
  if (t.startsWith('<!--')) return '<span class="cm">' + esc(t) + '</span>';
  if (t.startsWith('<!')) return '<span class="dt">' + esc(t) + '</span>';
  const m = /^(<\/?)([^\s>\/]+)([\s\S]*?)(\/?>)$/.exec(t);
  if (!m) return esc(t);
  const attrs = m[3].replace(/([^\s=]+)(\s*=\s*)?("[^"]*"|'[^']*'|[^\s"'>]+)?|([\s\S])/g,
    (all, name, eq, val, other) => {
      if (other !== undefined) return esc(other);
      let s = '<span class="at">' + esc(name) + '</span>';
      if (eq) s += '<span class="pu">' + esc(eq) + '</span>';
      if (val) s += '<span class="va">' + esc(val) + '</span>';
      return s;
    });
  return '<span class="pu">' + esc(m[1]) + '</span><span class="tg">' + esc(m[2]) + '</span>' +
    attrs + '<span class="pu">' + esc(m[4]) + '</span>';
}

function highlight(src) {
  const re = /<!--[\s\S]*?-->|<![^>]*>|<\/?[a-zA-Z][^>]*>/g;
  let out = '', last = 0, m;
  while ((m = re.exec(src))) {
    out += esc(src.slice(last, m.index)) + hlTag(m[0]);
    last = re.lastIndex;
  }
  return out + esc(src.slice(last));
}

// ---------- Pintar ----------
function message(text) {
  codeEl.className = 'msg';
  codeEl.textContent = text;
  $('count').textContent = '';
  marks = [];
}

function render() {
  const text = texts[mode];
  const q = $('q').value;
  updateStatus();
  if (text == null) return;
  if (typeof text === 'object') { message(text.msg); return; }

  codeEl.className = $('wrap').checked ? 'wrapped' : '';
  marks = []; markIdx = -1;

  if (q) {
    const low = text.toLowerCase(), ql = q.toLowerCase();
    let out = '', i = 0, pos, n = 0;
    while ((pos = low.indexOf(ql, i)) !== -1 && n < 5000) {
      out += esc(text.slice(i, pos)) + '<mark>' + esc(text.slice(pos, pos + q.length)) + '</mark>';
      i = pos + q.length; n++;
    }
    codeEl.innerHTML = out + esc(text.slice(i));
    marks = [...codeEl.querySelectorAll('mark')];
    $('count').textContent = n ? '1/' + n + (n >= 5000 ? '+' : '') : '0';
    if (n) go(0);
  } else {
    codeEl.innerHTML = text.length <= 400000 ? highlight(text) : esc(text);
    $('count').textContent = '';
  }
}

function go(i) {
  if (!marks.length) return;
  if (markIdx >= 0) marks[markIdx].classList.remove('cur');
  markIdx = (i + marks.length) % marks.length;
  const mk = marks[markIdx];
  mk.classList.add('cur');
  mk.scrollIntoView({ block: 'center', inline: 'nearest' });
  $('count').textContent = (markIdx + 1) + '/' + marks.length;
}

function updateStatus() {
  const text = texts[mode];
  const parts = [];
  if (typeof text === 'string') {
    parts.push(text.split('\n').length.toLocaleString('es') + ' líneas');
    parts.push((new Blob([text]).size / 1024).toFixed(1) + ' KB');
  }
  if (info && (mode === 'dom' || mode === 'source')) {
    const s = info.stats;
    parts.push(`${s.elements} elementos · ${s.links} enlaces · ${s.images} imágenes · ${s.scripts} scripts · ${s.styles} CSS · ${s.forms} formularios`);
  }
  if (mode === 'el' && info && info.pickedSel) parts.push(info.pickedSel);
  if (mode === 'sel' && info && info.selDesc) parts.push(info.selDesc);
  $('status').textContent = parts.join('  ·  ');
}

function setMode(m) {
  mode = m;
  document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.mode === m));
  if (m === 'source' && texts.source == null) loadSource();
  render();
}

// ---------- Leer la página ----------
async function inject(opts) {
  const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, ...opts });
  return r && r.result;
}

async function loadSource() {
  message('Descargando el código original…');
  try {
    const r = await inject({
      func: async () => {
        try {
          const res = await fetch(location.href, { cache: 'force-cache', credentials: 'include' });
          return { ok: true, text: await res.text() };
        } catch (e) { return { ok: false, error: String(e) }; }
      }
    });
    texts.source = r && r.ok ? r.text
      : { msg: 'No se pudo descargar el código original (' + (r ? r.error : 'error') + '). Usa la pestaña «Página».' };
  } catch (e) {
    texts.source = { msg: 'No se pudo descargar el código original: ' + e.message };
  }
  if (mode === 'source') render();
}

async function init() {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = (tab && tab.url) || '';
  if (!/^(https?|file|ftp):/i.test(url)) {
    disableAll();
    message('Chrome no deja leer esta página (páginas internas de Chrome, la Chrome Web Store, etc.). Abre una web normal y vuelve a pulsar la extensión.');
    return;
  }
  try {
    await inject({ files: ['serializer.js'] });
    info = await inject({
      func: () => ({
        title: document.title,
        url: location.href,
        html: window.__lhSerialize(document.documentElement),
        stats: {
          elements: document.getElementsByTagName('*').length,
          links: document.links.length,
          images: document.images.length,
          scripts: document.scripts.length,
          styles: document.querySelectorAll('link[rel~="stylesheet"], style').length,
          forms: document.forms.length
        }
      })
    });
    texts.dom = info.html;
  } catch (e) {
    disableAll();
    const extra = url.startsWith('file:')
      ? ' Para archivos locales: chrome://extensions → Lector HTML → Detalles → activa «Permitir acceso a URLs de archivo».'
      : '';
    message('No se pudo leer esta página: ' + e.message + extra);
    return;
  }

  const { picked } = await chrome.storage.local.get('picked');
  if (picked && picked.url === tab.url) {
    texts.el = picked.html;
    info.pickedSel = picked.selector;
    if (picked.fresh) {
      chrome.storage.local.set({ picked: { ...picked, fresh: false } });
      setMode('el');
      return;
    }
  } else {
    texts.el = { msg: 'Aún no has elegido ningún elemento. Pulsa «🎯 Elegir elemento», pasa el ratón por la página y haz clic en lo que quieras ver.' };
  }
  render();
}

function disableAll() {
  document.querySelectorAll('button, input').forEach(b => (b.disabled = true));
}

// ---------- Botones ----------
document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));

let t;
$('q').addEventListener('input', () => { clearTimeout(t); t = setTimeout(render, 200); });
$('q').addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); go(markIdx + (e.shiftKey ? -1 : 1)); }
});
$('next').onclick = () => go(markIdx + 1);
$('prev').onclick = () => go(markIdx - 1);
$('wrap').onchange = () => codeEl.classList.toggle('wrapped', $('wrap').checked);

function flash(btn, txt) {
  const old = btn.textContent;
  btn.textContent = txt;
  setTimeout(() => (btn.textContent = old), 1400);
}

$('copy').onclick = async () => {
  const text = texts[mode];
  if (typeof text !== 'string') return;
  await navigator.clipboard.writeText(text);
  flash($('copy'), '¡Copiado!');
};

$('download').onclick = () => {
  const text = texts[mode];
  if (typeof text !== 'string') return;
  const base = ((info && info.title) || 'pagina').replace(/[\\/:*?"<>|]+/g, '').trim().slice(0, 60) || 'pagina';
  const suffix = { dom: '', source: ' (original)', sel: ' (selector)', el: ' (elemento)' }[mode];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/html' }));
  a.download = base + suffix + '.html';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};

$('pick').onclick = async () => {
  try {
    await inject({ files: ['serializer.js', 'picker.js'] });
    window.close();
  } catch (e) {
    message('No se pudo activar el selector: ' + e.message);
  }
};

// ---------- Buscar por class / selector CSS ----------
async function runSelector() {
  let sel = $('sel').value.trim();
  if (!sel || !info) return;
  const textOnly = $('selText').checked;
  const query = s => inject({
    func: (s, textOnly) => {
      let els;
      try { els = [...document.querySelectorAll(s)]; }
      catch (e) { return { error: true }; }
      return { items: els.map(el => textOnly ? el.innerText.trim() : window.__lhSerialize(el)) };
    },
    args: [s, textOnly]
  });
  try {
    await inject({ files: ['serializer.js'] });
    let r = await query(sel);
    // Si escribió solo el nombre de la class (sin punto), probar como .class
    if ((r.error || !r.items.length) && /^[\w-]+$/.test(sel)) {
      const r2 = await query('.' + sel);
      if (!r2.error && r2.items.length) { r = r2; sel = '.' + sel; }
    }
    if (r.error) {
      texts.sel = { msg: '«' + sel + '» no es un selector válido. Ejemplos: div.mi-clase  ·  .mi-clase  ·  #id  ·  ul li.card' };
      info.selDesc = '';
    } else if (!r.items.length) {
      texts.sel = { msg: 'No hay ningún elemento que coincida con «' + sel + '».' };
      info.selDesc = '0 coincidencias';
    } else {
      const n = r.items.length;
      texts.sel = r.items.map((h, i) => (textOnly ? '──── ' + (i + 1) + '/' + n + ' ────' : '<!-- ' + (i + 1) + '/' + n + ' · ' + sel + ' -->') + '\n' + h).join('\n\n');
      info.selDesc = n + ' coincidencia' + (n === 1 ? '' : 's') + ' de ' + sel + (textOnly ? ' (solo texto)' : '');
    }
  } catch (e) {
    texts.sel = { msg: 'No se pudo buscar: ' + e.message };
  }
  setMode('sel');
}

$('selGo').onclick = runSelector;
$('sel').addEventListener('keydown', e => { if (e.key === 'Enter') runSelector(); });
$('selText').onchange = () => { if ($('sel').value.trim()) runSelector(); };

init();
