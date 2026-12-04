// Pequenos utilitários de interface (sem framework).

// replaceChildren/append/prepend nativos escrevem "null" na tela quando recebem itens vazios;
// aqui eles passam a ignorar null/false e a aceitar listas aninhadas.
for (const fn of ['replaceChildren', 'append', 'prepend']) {
  const orig = Element.prototype[fn];
  Element.prototype[fn] = function (...kids) { return orig.apply(this, kids.flat(Infinity).filter((k) => k != null && k !== false)); };
}
export function h(tag, attrs, ...kids) {
  const [name, ...cls] = tag.split('.');
  const [t, id] = name.split('#');
  const el = document.createElement(t || 'div');
  if (id) el.id = id;
  if (cls.length) el.className = cls.join(' ');
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className += (el.className ? ' ' : '') + v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}

export function toast(msg, type = '') {
  const el = h('div.toast' + (type ? '.' + type : ''), msg);
  document.getElementById('toasts').append(el);
  setTimeout(() => el.remove(), type === 'err' ? 7000 : 3500);
}

export function modal(title, content, { wide = false, onClose } = {}) {
  const close = () => { bg.remove(); document.removeEventListener('keydown', esc); onClose?.(); };
  const esc = (e) => { if (e.key !== 'Escape') return; const all = document.querySelectorAll('.modal-bg'); if (all[all.length - 1] === bg) close(); };
  const box = h('div.modal' + (wide ? '.wide' : ''), h('div.modal-head', h('h2', title), h('button.btn.icon.ghost', { onclick: close, title: 'Fechar' }, '✕')), content);
  const bg = h('div.modal-bg', { onclick: (e) => e.target === bg && close() }, box);
  document.body.append(bg);
  document.addEventListener('keydown', esc);
  return { close, box };
}

export function confirmBox(msg) { return Promise.resolve(window.confirm(msg)); }

/** <select> a partir de lista [{id,label}] */
export function select(list, value, onchange, { empty = '— livre —' } = {}) {
  const s = h('select', { onchange: (e) => onchange(e.target.value || null) },
    empty !== null ? h('option', { value: '' }, empty) : null,
    list.map((o) => h('option', { value: o.id, selected: o.id === value }, o.label)));
  return s;
}

export function field(label, control) { return h('label.f', label, control); }

export function chips(list, value, onchange, { multi = false } = {}) {
  const wrap = h('div.chips');
  const render = () => {
    wrap.replaceChildren(...list.map((o) => {
      const on = multi ? (value || []).includes(o.id) : value === o.id;
      return h('button.chip' + (on ? '.on' : ''), {
        type: 'button',
        onclick: () => {
          if (multi) { value = on ? value.filter((x) => x !== o.id) : [...(value || []), o.id]; }
          else value = o.id;
          onchange(value); render();
        },
      }, o.icon || null, o.label);
    }));
  };
  render();
  return wrap;
}

export function ratioIcon(a) {
  const [w, hh] = a.split(':').map(Number);
  const s = 16 / Math.max(w, hh);
  return h('span.ratio', { style: { width: `${Math.round(w * s)}px`, height: `${Math.round(hh * s)}px` } });
}

export const fmtDate = (s) => new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
export const fmtCost = (c) => (c == null ? 'custo n/d' : `≈ US$ ${c.usd.toFixed(3)} · R$ ${c.brl.toFixed(2)}`);

export function card(title, icon, ...body) {
  return h('div.card', h('div.card-title', h('h3', h('span.dot', icon), title)), ...body);
}
export function fold(title, icon, open, ...body) {
  return h('details.card', { open }, h('summary', h('div.card-title', h('h3', h('span.dot', icon), title), h('span.chev', '⌄'))), ...body);
}

export function debounce(fn, ms = 400) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

export const store = {
  get(k, d) { try { const v = localStorage.getItem('lumi.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('lumi.' + k, JSON.stringify(v)); } catch { /* ok */ } },
};
