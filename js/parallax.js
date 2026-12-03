// Parallax effects (Настройки → «Анимация и эффекты» → «Параллакс»). Loaded only when on.
//
// 1. A background scene behind the page, in layers that move at different speeds when you
//    scroll and follow the mouse (or the phone's tilt): far glow, two rows of hills, floating
//    seasonal shapes at many depths, and big blurred shapes close to the screen.
// 2. Cards (books, units, Words/Grammar/Sounds tiles, the test header) tilt under the mouse with
//    a light glare, and their parts move by different amounts.
// 3. Test items: the number and tag float against the text while scrolling, answer options lag
//    one after another, and a soft light follows the mouse over the item.
// 4. Page tops: the title moves slower than the page and fades out; the test header's circles
//    drift at their own speeds.
//
// One requestAnimationFrame loop; it runs only while something moves. Everything is
// transform/opacity, so it stays on the compositor.
import { h } from './ui.js';

const SHAPES = {
  winter: ['❄', '❅', '❆', '✦', '◯', '•'],
  spring: ['🌸', '✿', '❀', '🌱', '◯', '•'],
  summer: ['☀', '✦', '✧', '🌊', '◯', '•'],
  autumn: ['🍂', '🍁', '🍃', '✦', '◯', '•'],
  newyear: ['❄', '✨', '🎁', '⭐', '◯', '❅'],
};
const TILT = '.book-card[href], .unit-card, .bank-tile, .unit-header, .stat-card';

let on = false;
let scene = null;
let layers = []; // { el, s: scroll speed, d: mouse depth, wrap: recycle height in vh or 0, top, r: rotate per px, hills }
let raf = 0;
let dirtyItems = true;
let items = [];
let heads = [];
let mo = null;
const st = { mx: 0, my: 0, tx: 0, ty: 0, sy: -1, v: 0 };
const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let mode = 'full';
let useGyro = true;
let lastInput = 0; // time of the last mouse/tilt input (the idle sway waits for none)
let gyroSeen = false;
export function enableParallax({ season, night, parallax, gyro }) {
  mode = parallax === 'lite' ? 'lite' : 'full';
  useGyro = gyro !== false;
  if (!on) {
    on = true;
    addEventListener('scroll', kick, { passive: true });
    addEventListener('resize', kick, { passive: true });
    addEventListener('pointermove', onPointer, { passive: true });
    addEventListener('deviceorientation', onTilt, { passive: true });
    document.addEventListener('pointerover', onOver, { passive: true });
    document.addEventListener('pointerout', onOut, { passive: true });
    document.addEventListener('pointerdown', onDown, { passive: true });
    addEventListener('pointerup', onUp, { passive: true });
    addEventListener('pointercancel', onUp, { passive: true });
    mo = new MutationObserver(() => { dirtyItems = true; kick(); });
    mo.observe(document.getElementById('app') || document.body, { childList: true, subtree: true });
  }
  build(season, night);
  st.sy = -1;
  kick();
}

export function disableParallax() {
  if (!on) return;
  on = false;
  removeEventListener('scroll', kick);
  removeEventListener('resize', kick);
  removeEventListener('pointermove', onPointer);
  removeEventListener('deviceorientation', onTilt);
  document.removeEventListener('pointerover', onOver);
  document.removeEventListener('pointerout', onOut);
  document.removeEventListener('pointerdown', onDown);
  removeEventListener('pointerup', onUp);
  removeEventListener('pointercancel', onUp);
  mo?.disconnect();
  cancelAnimationFrame(raf);
  raf = 0;
  scene?.remove();
  scene = null;
  layers = [];
  for (const el of document.querySelectorAll('.px-tilt, .px-hot')) untilt(el);
  for (const el of document.querySelectorAll('.item, .unit-header, .hero')) { el._px = null; for (const v of ['--ip', '--iv', '--ix', '--iy', '--hs', '--mx', '--my']) el.style.removeProperty(v); }
}

// ---------- background scene ----------
function hills(cls, d) {
  // Two soft rows of hills (snowdrifts in winter, waves in summer — the colour comes from css).
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 1200 200');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('class', 'px-hills ' + cls);
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', d);
  svg.append(p);
  return svg;
}

function build(season, night) {
  scene?.remove();
  layers = [];
  scene = h('div', { id: 'parallax-scene', class: 'pxs-' + season + (night ? ' night' : ''), 'aria-hidden': 'true' });
  const add = (el, o) => { scene.append(el); layers.push({ el, ...o }); };
  const small = innerWidth < 640;
  const lite = mode === 'lite';
  scene.classList.toggle('lite', lite);

  // Far: big soft glows (radial gradients, no blur filter: cheap on phones).
  for (let i = 0; i < (lite ? 2 : 4); i++) {
    add(h('span', { class: 'px-orb o' + (i % 3), style: { left: rand(-10, 80) + 'vw', top: rand(-10, 70) + 'vh', width: rand(30, 55) + 'vmax', height: rand(30, 55) + 'vmax' } }),
      { s: rand(0.03, 0.08), d: rand(10, 24), wrap: 0 });
  }
  // Hills: far and near rows.
  add(hills('far', 'M0 120 C150 60 300 70 420 110 C560 150 680 50 820 80 C960 110 1060 60 1200 90 V200 H0Z'), { s: 0.05, d: 14, hills: true });
  add(hills('mid', 'M0 150 C120 110 260 100 380 140 C520 180 640 110 780 130 C920 150 1040 100 1200 130 V200 H0Z'), { s: 0.11, d: 28, hills: true });
  // Floating shapes at many depths; they come round again as you scroll (recycled).
  const set = SHAPES[season] || SHAPES.winter;
  const n = lite ? (small ? 7 : 12) : (small ? 18 : 26);
  for (let i = 0; i < n; i++) {
    const depth = Math.random();
    const g = set[i % set.length];
    const size = 10 + depth * (small ? 26 : 38);
    add(h('span', { class: 'px-shape' + (g === '◯' ? ' ring' : '') + (depth > 0.75 ? ' near' : ''),
      style: { left: rand(0, 96) + 'vw', fontSize: size + 'px', opacity: String(0.18 + depth * 0.4), filter: depth > 0.85 && !lite ? 'blur(1.5px)' : '' } }, g === '◯' ? '' : g),
    { s: 0.12 + depth * 0.65, d: 8 + depth * 46, wrap: 140, top: rand(0, 140), r: rand(-0.08, 0.08) });
  }
  // Near: a few large blurred shapes at the edges, moving faster than the page.
  for (let i = 0; i < (lite ? 0 : small ? 3 : 4); i++) {
    add(h('span', { class: 'px-shape bokeh', style: { left: (i % 2 ? rand(80, 95) : rand(-6, 8)) + 'vw', fontSize: rand(70, 120) + 'px' } }, set[i % 3]),
      { s: rand(1.05, 1.3), d: rand(55, 80), wrap: 180, top: rand(0, 180), r: rand(-0.05, 0.05) });
  }
  document.body.prepend(scene);
}

// ---------- input ----------
function onPointer(e) {
  if (e.pointerType && e.pointerType !== 'mouse') return touchMove(e);
  lastInput = performance.now();
  st.tx = (e.clientX / innerWidth - 0.5) * 2;
  st.ty = (e.clientY / innerHeight - 0.5) * 2;
  const card = tiltEl;
  if (card) tiltMove(card, e);
  const it = hotItem;
  if (it) {
    const r = it.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    it.style.setProperty('--ix', ((x - 0.5) * 2).toFixed(3));
    it.style.setProperty('--iy', ((y - 0.5) * 2).toFixed(3));
    it.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
    it.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
  }
  kick();
}
// Phones: tilt the device instead of moving a mouse (no permission prompt; iOS just skips it).
function onTilt(e) {
  if (e.gamma == null || !useGyro) return;
  gyroSeen = true;
  lastInput = performance.now();
  st.tx = clamp(e.gamma / 25, -1, 1);
  st.ty = clamp((e.beta - 40) / 25, -1, 1);
  kick();
}

let tiltEl = null;
let hotItem = null;
function onOver(e) {
  if (e.pointerType && e.pointerType !== 'mouse') return;
  const card = e.target.closest?.(TILT);
  if (card !== tiltEl) {
    if (tiltEl) untilt(tiltEl);
    tiltEl = card;
    if (card) {
      card.classList.add('px-tilt');
      if (!card.querySelector(':scope > .px-glare')) card.append(h('span', { class: 'px-glare', 'aria-hidden': 'true' }));
    }
  }
  const it = e.target.closest?.('.item');
  if (it !== hotItem) {
    if (hotItem) untilt(hotItem);
    hotItem = it;
    if (it) it.classList.add('px-hot');
  }
}
function onOut(e) {
  const to = e.relatedTarget;
  if (tiltEl && !tiltEl.contains(to)) { untilt(tiltEl); tiltEl = null; }
  if (hotItem && !hotItem.contains(to)) { untilt(hotItem); hotItem = null; }
}
function tiltMove(card, e, boost = 1) {
  const r = card.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  const big = r.width > 500; // wide cards tilt less
  const max = (big ? 2.5 : 9) * boost;
  card.style.transform = `perspective(900px) rotateX(${((0.5 - y) * max).toFixed(2)}deg) rotateY(${((x - 0.5) * max).toFixed(2)}deg) translateY(-3px)`;
  card.style.setProperty('--tx', ((x - 0.5) * 2).toFixed(3));
  card.style.setProperty('--ty', ((y - 0.5) * 2).toFixed(3));
  card.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
  card.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
}
function untilt(el) {
  el.classList.remove('px-tilt', 'px-hot');
  el.style.transform = '';
  for (const v of ['--tx', '--ty', '--ix', '--iy']) el.style.removeProperty(v);
}

// Touch: pressing a card tilts it towards the finger and it springs back on release;
// pressing an item lights it up under the finger. Scrolling cancels the press (pointercancel).
let touchCard = null;
let touchItem = null;
function onDown(e) {
  if (e.pointerType === 'mouse') return;
  const card = e.target.closest?.(TILT);
  if (card) {
    touchCard = card;
    card.classList.add('px-tilt', 'px-touch');
    if (!card.querySelector(':scope > .px-glare')) card.append(h('span', { class: 'px-glare', 'aria-hidden': 'true' }));
    tiltMove(card, e, 1.4);
  }
  const it = e.target.closest?.('.item');
  if (it) {
    touchItem = it;
    it.classList.add('px-hot');
    spot(it, e);
  }
  // A tap also nudges the background a little towards the finger.
  st.tx = (e.clientX / innerWidth - 0.5) * 0.8;
  st.ty = (e.clientY / innerHeight - 0.5) * 0.8;
  lastInput = performance.now();
  kick();
}
function touchMove(e) {
  if (touchCard) tiltMove(touchCard, e, 1.4);
  if (touchItem) spot(touchItem, e);
}
function onUp() {
  if (touchCard) { const c = touchCard; c.classList.remove('px-touch'); setTimeout(() => untilt(c), 120); touchCard = null; }
  if (touchItem) { const it = touchItem; setTimeout(() => untilt(it), 500); touchItem = null; }
}
function spot(it, e) {
  const r = it.getBoundingClientRect();
  it.style.setProperty('--gx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
  it.style.setProperty('--gy', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
}

// ---------- frame ----------
function kick() {
  if (on && !raf) raf = requestAnimationFrame(frame);
}

// Writes a style value only when it changed (fewer style recalculations).
function put(el, prop, val) {
  const c = el._px || (el._px = {});
  if (c[prop] === val) return;
  c[prop] = val;
  if (prop === 'transform') el.style.transform = val;
  else el.style.setProperty(prop, val);
}

function frame() {
  raf = 0;
  if (!on) return;
  const now = performance.now();
  // Phones without a mouse or tilt: in "Максимум" the background sways slowly by itself.
  const idle = mode === 'full' && touch && !gyroSeen && now - lastInput > 2500;
  if (idle) { st.tx = Math.sin(now / 2600) * 0.45; st.ty = Math.cos(now / 3400) * 0.3; }
  st.mx += (st.tx - st.mx) * 0.08;
  st.my += (st.ty - st.my) * 0.08;
  const sy = scrollY;
  const vh = innerHeight;
  // Scroll inertia: on a fast swipe the layers lag behind and settle back.
  const v = st.sy < 0 ? 0 : sy - st.sy;
  st.v += (clamp(v, -80, 80) - st.v) * 0.18;
  if (Math.abs(st.v) < 0.05) st.v = 0;
  const moving = idle || Math.abs(st.tx - st.mx) > 0.002 || Math.abs(st.ty - st.my) > 0.002 || st.v !== 0;

  // 1. Read all layout first (no style writes before this, so no forced re-layout).
  if (dirtyItems) {
    items = Array.from(document.querySelectorAll('.lesson-body > .item'));
    heads = Array.from(document.querySelectorAll('.unit-header, .hero'));
    dirtyItems = false;
  }
  const seen = [];
  for (const it of items) {
    const r = it.getBoundingClientRect();
    if (r.bottom < -100 || r.top > vh + 100) continue;
    seen.push([it, clamp((r.top + r.height / 2 - vh / 2) / (vh / 2), -1.3, 1.3)]);
  }

  // 2. Then write: background layers (transform only, on the compositor).
  for (const L of layers) {
    const x = -st.mx * L.d;
    let y = -st.my * L.d * 0.6 + st.v * L.d * 0.04;
    if (L.hills) y += -Math.min(sy * L.s, vh * 0.2);
    else if (L.wrap) {
      let pos = (L.top - (sy * L.s) / vh * 100) % L.wrap;
      if (pos < 0) pos += L.wrap;
      y += (pos - 20) * vh / 100;
    } else y += -sy * L.s;
    const rot = L.r ? ` rotate(${(sy * L.r).toFixed(0)}deg)` : '';
    put(L.el, 'transform', `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)${rot}`);
  }
  // Items: how far each visible one is from the middle of the screen (-1 above … 1 below).
  const iv = (st.v / 80).toFixed(2);
  for (const [it, ip] of seen) {
    put(it, '--ip', ip.toFixed(2));
    put(it, '--iv', iv);
  }
  // Page tops: only while they can still be on screen.
  if (sy < vh * 1.6) {
    for (const el of heads) {
      put(el, '--hs', String(Math.round(sy)));
      put(el, '--mx', st.mx.toFixed(2));
      put(el, '--my', st.my.toFixed(2));
    }
  }
  st.sy = sy;
  if (moving) kick();
}
