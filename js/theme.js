// Seasonal themes (winter / spring / summer / autumn) and day / night mode.
// "auto" picks the season from the current month and day/night from the clock.
// Settings are a per-device preference, so they live in localStorage.
import { h, toast } from './ui.js';
import { PRESETS, TIER_LABEL, currentTier, deviceInfo, loadPerf, runCheck, checkOnFirstVisit, watchJank } from './perf.js';

const KEY = 'efp_theme';
// fx = falling snow / petals / leaves; deco = card decorations, icicles, the tree;
// ui = task animations (tick, choice, typing, items appearing); blur = glass blur.
// Each can be turned off on a slow device (Настройки → Оформление).
// parallax = 'off' | 'lite' | 'full' (old saved true/false mean full/off); gyro = phone tilt moves it.
// auto = effects follow the device check (js/perf.js); any manual change turns it off.
const DEFAULTS = { season: 'auto', time: 'auto', auto: true, fx: true, deco: true, ui: true, parallax: 'full', gyro: true, blur: true };
const ANIM_KEYS = ['fx', 'deco', 'ui', 'parallax', 'gyro', 'blur'];
const pxMode = (v) => (v === true ? 'full' : v === false || !v ? 'off' : v);
const touchDevice = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
// iPhone/iPad ask for permission before giving the tilt sensor (only after a tap).
const gyroNeedsPermission = () => typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function';

export const SEASONS = {
  winter: { label: 'Зима', icon: '❄️', particles: ['❄', '❅', '❆', '•'] },
  spring: { label: 'Весна', icon: '🌸', particles: ['🌸', '✿', '🌱', '❀'] },
  summer: { label: 'Лето', icon: '☀️', particles: ['✦', '•', '☀', '✧'] },
  autumn: { label: 'Осень', icon: '🍂', particles: ['🍂', '🍁', '🍃', '🍂'] },
  newyear: { label: 'Новый год', icon: '🎄', particles: ['❄', '🎄', '❅', '✨', '🎁', '❆'] },
};

const GARLAND_BULBS = 28;

export function loadSettings() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY)); } catch {}
  // Saved before "auto" existed: if the user had turned something off, keep their choice.
  if (saved && !('auto' in saved)) saved.auto = ['fx', 'deco', 'ui', 'blur'].every((k) => saved[k] !== false) && pxMode(saved.parallax ?? 'full') === 'full';
  return { ...DEFAULTS, ...saved };
}
// In "auto" the effects come from the device check; the season and time stay the user's.
const effective = (s) => (s.auto ? { ...s, ...PRESETS[currentTier()] } : s);

function saveSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
}

export function seasonFor(date = new Date()) {
  const m = date.getMonth(); // 0 = January
  const d = date.getDate();
  // New Year holidays: 20 December – 14 January.
  if ((m === 11 && d >= 20) || (m === 0 && d <= 14)) return 'newyear';
  if (m === 11 || m <= 1) return 'winter';
  if (m <= 4) return 'spring';
  if (m <= 7) return 'summer';
  return 'autumn';
}

export const isNightNow = (date = new Date()) => date.getHours() < 7 || date.getHours() >= 19;

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function resolved(saved = loadSettings()) {
  const s = effective(saved);
  return {
    season: s.season === 'auto' ? seasonFor() : s.season,
    night: s.time === 'auto' ? isNightNow() : s.time === 'night',
    fx: s.fx && !reducedMotion(),
    deco: s.deco && !reducedMotion(),
    ui: s.ui && !reducedMotion(),
    parallax: reducedMotion() ? 'off' : pxMode(s.parallax),
    gyro: s.gyro && !reducedMotion(),
    blur: s.blur,
  };
}

let fxKey = '';
export function applyTheme() {
  const r = resolved();
  const root = document.documentElement;
  root.dataset.season = r.season;
  root.dataset.time = r.night ? 'night' : 'day';
  root.style.colorScheme = r.night ? 'dark' : 'light';
  // Card and interface decorations (css: "seasonal cards") only animate when fx is on.
  root.dataset.fx = r.fx ? 'on' : 'off';
  root.dataset.deco = r.deco ? 'on' : 'off';
  root.dataset.ui = r.ui ? 'on' : 'off';
  root.dataset.blur = r.blur ? 'on' : 'off';
  root.dataset.parallax = r.parallax === 'off' ? 'off' : 'on';
  root.dataset.pxmode = r.parallax;
  drawParallax(r);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = getComputedStyle(root).getPropertyValue('--bg').trim() || '#ffffff';
  const key = `${r.season}|${r.night}|${r.fx}|${r.deco}`;
  if (key !== fxKey) { fxKey = key; drawParticles(r); drawTree(r); }
}

// Parallax (js/parallax.js) is loaded only when it is on; the scene is rebuilt when the season changes.
let pxMod = null;
let pxKey = '';
function drawParallax(r) {
  const on = r.parallax !== 'off';
  const key = on ? [r.season, r.night, r.parallax, r.gyro].join('|') : 'off';
  if (key === pxKey) return;
  pxKey = key;
  if (on) (pxMod ||= import('./parallax.js')).then((m) => { if (pxKey === key) m.enableParallax(r); }).catch(() => {});
  else pxMod?.then((m) => m.disableParallax());
}

// New Year: a small tree in the bottom-right corner. Tap it: it shakes and the lights change.
const TREE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 130" aria-hidden="true">
  <rect x="44" y="104" width="12" height="14" rx="2" fill="#8a5a33"/>
  <rect x="24" y="112" width="20" height="14" rx="2" fill="#d6283b"/><rect x="32" y="112" width="4" height="14" fill="#ffd23f"/>
  <rect x="58" y="114" width="18" height="12" rx="2" fill="#3ea6ff"/><rect x="65" y="114" width="4" height="12" fill="#fff"/>
  <path class="t-tier" d="M50 50 L84 106 H16 Z" fill="#1c7a45"/>
  <path class="t-tier" d="M50 32 L76 80 H24 Z" fill="#23934f"/>
  <path class="t-tier" d="M50 16 L68 56 H32 Z" fill="#2aa85b"/>
  <path d="M30 70 Q50 82 72 68" class="t-garland"/><path d="M22 96 Q50 110 80 94" class="t-garland"/><path d="M36 46 Q50 54 64 44" class="t-garland"/>
  <g class="t-lights">
    <circle cx="38" cy="48" r="3.2" class="l0"/><circle cx="58" cy="50" r="3.2" class="l1"/>
    <circle cx="34" cy="74" r="3.4" class="l2"/><circle cx="50" cy="78" r="3.4" class="l3"/><circle cx="66" cy="72" r="3.4" class="l0"/>
    <circle cx="26" cy="98" r="3.6" class="l1"/><circle cx="44" cy="102" r="3.6" class="l2"/><circle cx="62" cy="101" r="3.6" class="l3"/><circle cx="78" cy="96" r="3.6" class="l0"/>
  </g>
  <path class="t-star" d="M50 2 L54 11 L64 12 L56.5 18.5 L59 28 L50 23 L41 28 L43.5 18.5 L36 12 L46 11 Z" fill="#ffd23f"/>
</svg>`;

function drawTree({ season, deco }) {
  document.getElementById('season-tree')?.remove();
  if (season !== 'newyear' || !deco) return;
  const svg = new DOMParser().parseFromString(TREE_SVG, 'image/svg+xml').documentElement;
  let mode = 0;
  const tree = h('button', { id: 'season-tree', type: 'button', title: 'С Новым годом!', 'aria-label': 'Новогодняя ёлка', onclick: () => {
    tree.classList.remove('shake');
    void tree.offsetWidth; // restart the animation
    tree.classList.add('shake');
    mode = (mode + 1) % 3;
    tree.dataset.lights = String(mode);
    // Fireworks with sound, rising from the tree (module loaded on the first tap).
    const r = tree.getBoundingClientRect();
    import('./fireworks.js').then((m) => m.fireworks({ from: { x: r.left + r.width / 2, y: r.top + 10 } })).catch(() => {});
  } });
  tree.append(document.importNode(svg, true));
  document.body.append(tree);
}

// Gentle falling snow / petals / leaves, or rising sparkles in summer. Purely decorative.
function drawParticles({ season, night, fx }) {
  document.getElementById('season-fx')?.remove();
  document.getElementById('season-garland')?.remove();
  if (!fx) return;
  const set = SEASONS[season].particles;
  const layer = h('div', { id: 'season-fx', 'aria-hidden': 'true', class: 'fx-' + season });
  const n = window.innerWidth < 640 ? 12 : 22;
  for (let i = 0; i < n; i++) {
    const size = 10 + Math.random() * (season === 'winter' ? 12 : 14);
    layer.append(h('span', {
      class: 'flake',
      style: {
        left: Math.random() * 100 + 'vw',
        fontSize: size + 'px',
        animationDuration: 12 + Math.random() * 16 + 's',
        animationDelay: -Math.random() * 25 + 's',
        opacity: String(0.35 + Math.random() * 0.45),
        '--drift': (Math.random() * 80 - 40) + 'px',
      },
    }, set[i % set.length]));
  }
  // The garland sits above the content (its own layer), just under the top bar.
  if (season === 'newyear') {
    document.body.append(h('div', { id: 'season-garland', 'aria-hidden': 'true' }, Array.from({ length: GARLAND_BULBS }, (_, i) =>
      h('span', { class: 'bulb b' + (i % 4), style: { animationDelay: (i % 4) * 0.35 + 's' } }))));
  }
  if (night) {
    for (let i = 0; i < 18; i++) {
      layer.append(h('span', { class: 'star', style: { left: Math.random() * 100 + 'vw', top: Math.random() * 60 + 'vh', animationDelay: -Math.random() * 4 + 's' } }, '✦'));
    }
  }
  // A strip along the bottom of the screen: snow drift, grass with flowers, waves, fallen leaves.
  layer.append(h('div', { class: 'fx-ground' }));
  document.body.prepend(layer);
}

// Hidden tab: pause all decorative animations (saves battery and CPU).
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => document.documentElement.toggleAttribute('data-hidden', document.hidden));
}

// Re-check "auto" every 5 minutes so evening switches to night without a reload.
export function startThemeClock() {
  applyTheme();
  // First visit: test the device and apply the recommended effects; later, step down on jank.
  checkOnFirstVisit(() => { if (loadSettings().auto) applyTheme(); });
  watchJank((p) => {
    if (!loadSettings().auto) return;
    applyTheme();
    toast('Эффекты упрощены, чтобы сайт не тормозил (' + TIER_LABEL[p.tier] + ' устройство). Изменить — в Настройках.');
  });
  setInterval(applyTheme, 5 * 60 * 1000);
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', applyTheme);
}

// Gear button with a settings popover.
export function themeButton() {
  const wrap = h('div', { class: 'theme-menu' });
  const panel = h('div', { class: 'theme-panel', role: 'dialog', 'aria-label': 'Оформление', hidden: true });
  const btn = h('button', { type: 'button', class: 'theme-btn', title: 'Оформление', 'aria-expanded': 'false',
    onclick: (e) => { e.stopPropagation(); toggle(panel.hidden); } }, currentIcon());

  function currentIcon() {
    const r = resolved();
    return (r.night ? '🌙' : '') + SEASONS[r.season].icon;
  }
  function toggle(open) {
    panel.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    if (open) draw();
  }
  function draw() {
    panel.replaceChildren(h('div', { class: 'tp-title' }, 'Оформление'), ...themeControls(() => { btn.textContent = currentIcon(); draw(); }));
  }
  wrap.close = () => toggle(false);
  wrap.append(btn, panel);
  return wrap;
}

// Season / time of day / animation controls. `redraw` is called after a change.
function themeControls(redraw) {
  const saved = loadSettings();
  const s = effective(saved); // what is on now (in auto: the recommended values)
  const r = resolved(saved);
  const set = (patch) => {
    saveSettings({ ...loadSettings(), ...patch });
    applyTheme();
    redraw();
  };
  // Changing any effect by hand means "manual": keep the current values, then apply the change.
  const setAnim = (patch) => set({ ...Object.fromEntries(ANIM_KEYS.map((k) => [k, s[k]])), ...patch, auto: false });
  const perf = loadPerf();
  const dev = deviceInfo();
  const tier = currentTier();
  const specs = [dev.cores ? dev.cores + ' ядер' : null, dev.mem ? '≥' + dev.mem + ' ГБ памяти' : null, perf?.fps ? '~' + perf.fps + ' кадров/с' : null].filter(Boolean).join(' · ');
  const seg = (options, value, onPick) => h('div', { class: 'seg theme-seg' }, options.map(([v, label]) =>
    h('button', { type: 'button', class: 'seg-btn' + (value === v ? ' active' : ''), onclick: () => onPick(v) }, label)));
  // replaceChildren() would print a null as the text "null", so drop empty entries.
  return [
    h('div', { class: 'tp-label' }, 'Сезон'),
    seg([['auto', 'Авто'], ...Object.entries(SEASONS).map(([k, v]) => [k, v.icon + ' ' + v.label])], s.season, (v) => set({ season: v })),
    s.season === 'auto' ? h('div', { class: 'tp-hint' }, 'Сейчас: ', SEASONS[r.season].label.toLowerCase(), ' (по текущему месяцу)') : null,
    h('div', { class: 'tp-label' }, 'Время суток'),
    seg([['auto', 'Авто'], ['day', '☀️ День'], ['night', '🌙 Ночь']], s.time, (v) => set({ time: v })),
    s.time === 'auto' ? h('div', { class: 'tp-hint' }, 'Ночная тема с 19:00 до 7:00. Сейчас: ', r.night ? 'ночь' : 'день') : null,
    h('div', { class: 'tp-label' }, 'Анимация и эффекты'),
    // Device check: recommended effects for this device, picked automatically.
    h('div', { class: 'anim-row perf-row' + (saved.auto ? ' on' : '') },
      h('div', { class: 'anim-txt' }, h('b', null, 'Подбор под устройство'),
        h('small', null, saved.auto
          ? `Авто: устройство ${TIER_LABEL[tier]}${specs ? ' (' + specs + ')' : ''} — включены рекомендуемые эффекты.`
          : 'Вручную: эффекты выбраны вами. Нажмите «Авто», чтобы вернуть рекомендуемые.')),
      h('div', { class: 'perf-actions' },
        seg([[true, 'Авто (рекомендуется)'], [false, 'Вручную']], saved.auto, (v) => set(v ? { auto: true } : { ...Object.fromEntries(ANIM_KEYS.map((k) => [k, s[k]])), auto: false })),
        h('button', { type: 'button', class: 'btn ghost small perf-recheck', onclick: async (e) => {
          const b = e.currentTarget;
          b.disabled = true;
          b.textContent = 'Проверяю…';
          const p = await runCheck();
          set({ auto: true });
          toast('Устройство: ' + TIER_LABEL[p.tier] + (p.fps ? ', ~' + p.fps + ' кадров/с' : '') + '. Рекомендуемые эффекты включены.', 'ok');
        } }, 'Проверить устройство заново'))),
    h('div', { class: 'anim-list' }, [
      ['fx', 'Фон', 'Снег, лепестки, листья'],
      ['deco', 'Украшения', 'Снег на карточках, иней, ёлка'],
      ['ui', 'Анимация заданий', 'Галочки, выбор ответа, ввод текста'],
      ['blur', 'Размытие фона', 'Эффект стекла у панелей'],
    ].map(([k, label, hint]) => h('div', { class: 'anim-row' },
      h('div', { class: 'anim-txt' }, h('b', null, label), h('small', null, hint)),
      seg([[true, 'Вкл'], [false, 'Выкл']], s[k], (v) => setAnim({ [k]: v })))),
      // Parallax has three levels, so a weak phone can keep a light version.
      h('div', { class: 'anim-row px-row' },
        h('div', { class: 'anim-txt' }, h('b', null, 'Параллакс'),
          h('small', null, { off: 'Выключен', lite: 'Лёгкий: меньше слоёв, без размытия — для слабых устройств', full: 'Максимум: все слои, размытие, живой фон' }[pxMode(s.parallax)])),
        seg([['off', 'Выкл'], ['lite', 'Лёгкий'], ['full', 'Максимум']], pxMode(s.parallax), (v) => setAnim({ parallax: v }))),
      touchDevice() && pxMode(s.parallax) !== 'off' ? h('div', { class: 'anim-row' },
        h('div', { class: 'anim-txt' }, h('b', null, 'Наклон телефона'), h('small', null, 'Фон двигается, когда наклоняете телефон')),
        seg([[true, 'Вкл'], [false, 'Выкл']], s.gyro, async (v) => {
          if (v && gyroNeedsPermission()) {
            try { if ((await DeviceOrientationEvent.requestPermission()) !== 'granted') return setAnim({ gyro: false }); } catch { return setAnim({ gyro: false }); }
          }
          setAnim({ gyro: v });
        })) : null),
    h('div', { class: 'anim-actions' },
      h('button', { type: 'button', class: 'btn soft small', onclick: () => setAnim({ ...Object.fromEntries(ANIM_KEYS.map((k) => [k, false])), parallax: 'off' }) }, 'Слабое устройство — выключить всё'),
      h('button', { type: 'button', class: 'btn soft small', onclick: () => setAnim({ fx: true, deco: false, ui: true, parallax: 'lite', gyro: false, blur: false }) }, 'Облегчённый режим'),
      h('button', { type: 'button', class: 'btn ghost small', onclick: () => setAnim({ ...Object.fromEntries(ANIM_KEYS.map((k) => [k, true])), parallax: 'full' }) }, 'Включить всё')),
    reducedMotion() ? h('div', { class: 'tp-hint' }, 'В системе включено «Уменьшить движение», поэтому анимация выключена.') : null,
  ].filter(Boolean);
}

// The same controls shown inline (the Настройки page).
export function themeSettings() {
  const box = h('div', { class: 'theme-settings' });
  const draw = () => box.replaceChildren(...themeControls(draw));
  draw();
  return box;
}

// One set of listeners closes any open theme menu (menus are rebuilt on every route).
function closeMenus(except) {
  document.querySelectorAll('.theme-menu').forEach((m) => { if (m !== except && !m.contains(except)) m.close?.(); });
}
document.addEventListener('click', (e) => closeMenus(e.target));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenus(null); });
