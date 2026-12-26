// Convierte un nodo del DOM en HTML ordenado y con sangría.
(() => {
  if (window.__lhSerialize) return;

  const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
    'link', 'meta', 'param', 'source', 'track', 'wbr']);
  const RAW = new Set(['script', 'style', 'pre', 'textarea', 'template']);

  const escText = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const escAttr = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

  function openTag(el) {
    let s = '<' + el.localName;
    for (const a of el.attributes) {
      s += ' ' + a.name + (a.value === '' ? '' : '="' + escAttr(a.value) + '"');
    }
    return s + '>';
  }

  function ser(node, depth, out) {
    const ind = '  '.repeat(depth);
    if (node.nodeType === 3) {
      const t = node.data.replace(/\s+/g, ' ').trim();
      if (t) out.push(ind + escText(t));
      return;
    }
    if (node.nodeType === 8) {
      out.push(ind + '<!--' + node.data + '-->');
      return;
    }
    if (node.nodeType !== 1) return;

    const name = node.localName;
    const open = openTag(node);
    const close = '</' + name + '>';
    if (VOID.has(name)) { out.push(ind + open); return; }
    if (RAW.has(name)) { out.push(ind + open + node.innerHTML + close); return; }

    const kids = [...node.childNodes].filter(n =>
      n.nodeType === 1 || n.nodeType === 8 || (n.nodeType === 3 && n.data.trim()));

    if (kids.length === 0) { out.push(ind + open + close); return; }
    if (kids.length === 1 && kids[0].nodeType === 3) {
      const t = kids[0].data.replace(/\s+/g, ' ').trim();
      if (t.length <= 120) { out.push(ind + open + escText(t) + close); return; }
    }
    out.push(ind + open);
    for (const k of kids) ser(k, depth + 1, out);
    out.push(ind + close);
  }

  window.__lhSerialize = function (root) {
    const out = [];
    if (root === document.documentElement && document.doctype) {
      out.push('<!DOCTYPE ' + document.doctype.name + '>');
    }
    ser(root, 0, out);
    return out.join('\n');
  };
})();
