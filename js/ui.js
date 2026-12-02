// Tiny DOM helpers. All user text goes through text nodes, never innerHTML.

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') {
      // CSS custom properties (--uc) need setProperty; Object.assign ignores them.
      for (const [p, val] of Object.entries(v)) {
        if (val == null) continue;
        if (p.startsWith('--')) el.style.setProperty(p, val);
        else el.style[p] = val;
      }
    }
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    // <textarea> ignores a value attribute; its text must be set as a property.
    else if (k === 'value' && tag === 'textarea') el.value = String(v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

// Renders text with **bold** and _italic_ markers.
export function rich(text) {
  const frag = document.createDocumentFragment();
  String(text ?? '').split(/(\*\*[^*]+\*\*|_[^_\s][^_]*_)/g).forEach((part) => {
    if (!part) return;
    if (part.startsWith('**')) frag.append(h('b', null, part.slice(2, -2)));
    else if (part.length > 2 && part.startsWith('_') && part.endsWith('_')) frag.append(h('i', null, part.slice(1, -1)));
    else frag.append(part);
  });
  return frag;
}

let toastTimer;
export function toast(msg, kind = 'info') {
  let el = document.getElementById('toast');
  if (!el) {
    el = h('div', { id: 'toast', role: 'status' });
    document.body.append(el);
  }
  el.textContent = msg;
  el.className = 'show ' + kind;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = ''), 3200);
}

// Deterministic shuffle so options stay in the same order on every device.
export function seededShuffle(arr, seed) {
  let s = 0;
  for (const ch of String(seed)) s = (s * 31 + ch.charCodeAt(0)) | 0;
  const rnd = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function fmtDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function debounce(fn, ms) {
  let t;
  const wrapped = (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
  wrapped.flush = (...a) => {
    clearTimeout(t);
    return fn(...a);
  };
  wrapped.cancel = () => clearTimeout(t);
  return wrapped;
}

// Our own confirm window instead of the browser's confirm(). Resolves true on OK.
// ask({ title, text, ok, cancel, danger })
export function ask({ title = 'Подтвердите', text = '', ok = 'OK', cancel = 'Отмена', danger = false } = {}) {
  return new Promise((resolve) => {
    let result = false;
    const dlg = h('dialog', { class: 'ask', 'aria-labelledby': 'ask-title' },
      h('div', { class: 'ask-ico' + (danger ? ' danger' : '') }, danger ? '!' : '?'),
      h('h3', { id: 'ask-title', class: 'ask-title' }, title),
      text ? h('p', { class: 'ask-text' }, text) : null,
      h('div', { class: 'ask-actions' },
        h('button', { type: 'button', class: 'btn ghost ask-cancel', onclick: () => dlg.close() }, cancel),
        h('button', { type: 'button', class: 'btn ' + (danger ? 'danger' : 'primary') + ' ask-ok', onclick: () => { result = true; dlg.close(); } }, ok)));
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // tap outside = cancel
    dlg.addEventListener('close', () => { dlg.remove(); resolve(result); });
    document.body.append(dlg);
    dlg.showModal();
    dlg.querySelector('.ask-ok').focus();
  });
}

// Loader between pages: a thin bar at the top that runs while a page loads, and a small
// "Загрузка…" pill in the middle if loading takes longer than a moment.
// const stop = pageLoading(); … stop();
let loadSeq = 0;
export function pageLoading() {
  const seq = ++loadSeq;
  let bar = document.getElementById('page-progress');
  if (!bar) {
    bar = h('div', { id: 'page-progress', 'aria-hidden': 'true' }, h('i'));
    document.body.append(bar);
  }
  let pill = document.getElementById('page-busy');
  if (!pill) {
    pill = h('div', { id: 'page-busy', role: 'status' }, h('span', { class: 'pb-spin', 'aria-hidden': 'true' }), 'Загрузка…');
    document.body.append(pill);
  }
  bar.className = '';
  void bar.offsetWidth; // restart the run
  bar.className = 'run';
  const slow = setTimeout(() => { if (seq === loadSeq) pill.classList.add('show'); }, 350);
  return () => {
    clearTimeout(slow);
    if (seq !== loadSeq) return; // a newer page is already loading
    bar.className = 'done';
    pill.classList.remove('show');
    const main = document.querySelector('main.page');
    if (main) main.classList.add('page-in');
  };
}
