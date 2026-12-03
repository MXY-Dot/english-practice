// "Wow" moments (part of «Анимация заданий»; loaded on first use).
// confetti(): a burst of confetti from a point, drawn on one canvas, gone in about 2 seconds.
// Used when a page of the test (10 items) is filled in, and as a big shower when all 50 are.

const COLORS = ['#ff5d8f', '#ffd23f', '#3ea6ff', '#22c38e', '#a66cff', '#ff8a3d'];
let canvas = null;
let ctx = null;
let parts = [];
let raf = 0;

function ensureCanvas() {
  if (canvas) return;
  canvas = document.createElement('canvas');
  canvas.id = 'confetti';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  ctx = canvas.getContext('2d');
  size();
  addEventListener('resize', size);
}
function size() {
  if (!canvas) return;
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

// x, y: screen point; count: pieces; up: shoot upwards (from a bar at the bottom) or all round.
export function confetti({ x = innerWidth / 2, y = innerHeight / 2, count = 90, up = false, power = 1 } = {}) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  ensureCanvas();
  const small = innerWidth < 640;
  const n = Math.round(count * (small ? 0.7 : 1));
  for (let i = 0; i < n; i++) {
    const a = up ? -Math.PI / 2 + (Math.random() - 0.5) * 1.6 : Math.random() * Math.PI * 2;
    const sp = (4 + Math.random() * 8) * power;
    parts.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - (up ? 4 : 2),
      w: 6 + Math.random() * 6, h: 3 + Math.random() * 5,
      r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.4,
      c: COLORS[i % COLORS.length],
      round: Math.random() < 0.3,
      life: 0, max: 90 + Math.random() * 50,
    });
  }
  if (!raf) raf = requestAnimationFrame(tick);
}

// Confetti falling from the top of the whole screen.
export function shower(count = 160) {
  for (let i = 0; i < 4; i++) setTimeout(() => confetti({ x: innerWidth * (0.15 + i * 0.23), y: -10, count: count / 4, up: false, power: 0.6 }), i * 120);
}

function tick() {
  raf = 0;
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  parts = parts.filter((p) => p.life < p.max && p.y < innerHeight + 40);
  for (const p of parts) {
    p.life++;
    p.vx *= 0.985;
    p.vy = p.vy * 0.985 + 0.28;
    p.x += p.vx + Math.sin(p.life / 9) * 0.6; // flutter
    p.y += p.vy;
    p.r += p.vr;
    ctx.save();
    ctx.globalAlpha = Math.min(1, (p.max - p.life) / 25);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.r);
    ctx.scale(1, Math.cos(p.life / 6)); // spinning flat pieces
    ctx.fillStyle = p.c;
    if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.h, 0, Math.PI * 2); ctx.fill(); } else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    ctx.restore();
  }
  if (parts.length) raf = requestAnimationFrame(tick);
  else {
    // Done: remove the full-screen canvas so it does not keep a layer in memory.
    removeEventListener('resize', size);
    canvas.remove();
    canvas = null;
    ctx = null;
  }
}
