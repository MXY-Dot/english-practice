// Device check: picks recommended animation settings for this device, so the site starts
// smooth without the user touching anything (Настройки → «Подбор эффектов: Авто»).
//
// 1. Hardware signals at once: CPU cores, memory, touch screen, screen pixels, data saver,
//    slow network → a first guess: high / mid / low.
// 2. A short frame-rate test (about 1 s, when the page is idle) on the first visit: a device
//    that cannot keep a smooth picture goes one level down.
// 3. While the site is used: if the browser reports many long, janky frames, the level goes
//    down once more (the user sees a short note). It never goes up by itself; «Проверить заново»
//    in the settings runs the test again.
// The result is stored per device in localStorage (efp_perf).

const KEY = 'efp_perf';
const TIERS = ['low', 'mid', 'high'];
const nav = typeof navigator !== 'undefined' ? navigator : {};
const coarse = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

// What each level turns on. Blur (backdrop-filter) is the most expensive on phones.
export const PRESETS = {
  high: { fx: true, deco: true, ui: true, parallax: 'full', gyro: true, blur: true },
  mid: { fx: true, deco: true, ui: true, parallax: 'lite', gyro: false, blur: !coarse() },
  low: { fx: false, deco: false, ui: true, parallax: 'off', gyro: false, blur: false },
};
export const TIER_LABEL = { high: 'мощное', mid: 'среднее', low: 'слабое' };

export function deviceInfo() {
  const cores = nav.hardwareConcurrency || 0;
  const mem = nav.deviceMemory || 0; // Chrome/Android only, capped at 8
  const c = nav.connection || {};
  const dpr = typeof devicePixelRatio === 'number' ? devicePixelRatio : 1;
  const px = typeof screen !== 'undefined' ? Math.round(screen.width * screen.height * dpr * dpr) : 0;
  return { cores, mem, touch: coarse(), px, saveData: !!c.saveData, net: c.effectiveType || '' };
}

// First guess from the hardware alone.
export function hardwareTier(d = deviceInfo()) {
  if (d.saveData || /(^|-)2g$/.test(d.net)) return 'low';
  if ((d.cores && d.cores <= 2) || (d.mem && d.mem <= 2)) return 'low';
  let score = 0;
  score += d.cores >= 8 ? 2 : d.cores >= 6 ? 1 : d.cores >= 4 ? 0 : d.cores ? -1 : 0;
  score += d.mem >= 8 ? 1 : d.mem && d.mem <= 4 ? -1 : 0;
  if (d.touch) score -= 1; // phones and tablets: less power and heat to spare
  if (d.px > 6e6) score -= 1; // very many pixels to draw (e.g. 4K, dense phone screens)
  return score >= 2 ? 'high' : score >= 0 ? 'mid' : 'low';
}

export function loadPerf() {
  try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
}
function savePerf(p) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {}
}
export const currentTier = () => loadPerf()?.tier || hardwareTier();
const down = (t) => TIERS[Math.max(0, TIERS.indexOf(t) - 1)];

// Average frames per second over `ms` (rAF timestamps; nothing is drawn by the test itself).
export function measureFps(ms = 1000) {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== 'function' || document.hidden) return resolve(null);
    let n = 0, first = 0, worst = 0, last = 0;
    const step = (t) => {
      if (!first) first = last = t;
      else { worst = Math.max(worst, t - last); last = t; n++; }
      if (t - first < ms) requestAnimationFrame(step);
      else resolve(n ? { fps: Math.round((n * 1000) / (t - first)), worst: Math.round(worst) } : null);
    };
    requestAnimationFrame(step);
  });
}

// Runs the check: hardware guess, then the frame-rate test can lower it by one level.
export async function runCheck() {
  const hw = hardwareTier();
  const m = await measureFps(1000);
  let tier = hw;
  // Screens run at 60 Hz or more; under ~45 fps with only our light page means a busy device.
  if (m && (m.fps < 45 || m.worst > 120)) tier = down(hw);
  const p = { tier, hw, fps: m?.fps ?? null, at: new Date().toISOString(), v: 1 };
  savePerf(p);
  return p;
}

// After the first page: run the check once, when the browser is idle.
export function checkOnFirstVisit(onDone) {
  if (loadPerf()) return;
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 1));
  setTimeout(() => idle(() => runCheck().then(onDone)), 2500);
}

// Watches for janky frames while the site is used. Many long frames in a short time →
// one level down (only once per page load). Uses the browser's own reports, so it costs nothing.
export function watchJank(onDrop) {
  if (typeof PerformanceObserver === 'undefined') return;
  const types = PerformanceObserver.supportedEntryTypes || [];
  const type = types.includes('long-animation-frame') ? 'long-animation-frame' : types.includes('longtask') ? 'longtask' : '';
  if (!type) return;
  let hits = [];
  let done = false;
  // Building a new page is allowed to take a moment: frames right after a page change do not count.
  let lastNav = performance.now();
  addEventListener('hashchange', () => { lastNav = performance.now(); });
  const po = new PerformanceObserver((list) => {
    if (done || document.hidden) return;
    const now = performance.now();
    if (now - lastNav < 2500) return;
    for (const e of list.getEntries()) if (e.duration > 90) hits.push(now);
    hits = hits.filter((t) => now - t < 8000);
    // 8+ frames longer than 90 ms within 8 s: the page visibly stutters.
    if (hits.length >= 8) {
      const p = loadPerf() || { tier: hardwareTier(), v: 1 };
      if (p.tier === 'low') { done = true; po.disconnect(); return; }
      done = true;
      po.disconnect();
      const next = { ...p, tier: down(p.tier), lowered: new Date().toISOString() };
      savePerf(next);
      onDrop(next);
    }
  });
  try { po.observe({ type, buffered: false }); } catch {}
}
