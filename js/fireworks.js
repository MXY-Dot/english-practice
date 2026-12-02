// New Year fireworks over the whole page, started by tapping the tree (js/theme.js).
// Drawn on one canvas, with sound made by Web Audio (no audio files):
// a rising whistle, a bang and crackling sparks for every rocket.
// Loaded only on the first tap, so it costs nothing on normal page loads.

const COLORS = ['#ff4757', '#ffd23f', '#2ed573', '#3ea6ff', '#ff8fd1', '#ffffff', '#a78bfa', '#ff9f43'];
let running = null;
let ctxAudio = null;

function audio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctxAudio) ctxAudio = new AC();
  if (ctxAudio.state === 'suspended') ctxAudio.resume();
  return ctxAudio;
}

function noiseBuffer(ac, seconds) {
  const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * seconds), ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

// Rising whistle while the rocket flies up.
function soundLaunch(ac, flight, pan) {
  const t = ac.currentTime;
  const o = ac.createOscillator();
  const g = ac.createGain();
  const p = ac.createStereoPanner ? ac.createStereoPanner() : null;
  o.type = 'sine';
  o.frequency.setValueAtTime(500 + Math.random() * 200, t);
  o.frequency.exponentialRampToValueAtTime(1800 + Math.random() * 600, t + flight);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.05, t + 0.05);
  g.gain.exponentialRampToValueAtTime(0.0001, t + flight);
  o.connect(g);
  if (p) { p.pan.value = pan; g.connect(p).connect(ac.destination); } else g.connect(ac.destination);
  o.start(t);
  o.stop(t + flight + 0.05);
}

// Bang (filtered noise + low thump) and crackle after it.
function soundBurst(ac, pan, big) {
  const t = ac.currentTime;
  const out = ac.createGain();
  out.gain.value = big ? 0.55 : 0.4;
  const p = ac.createStereoPanner ? ac.createStereoPanner() : null;
  if (p) { p.pan.value = pan; out.connect(p).connect(ac.destination); } else out.connect(ac.destination);

  const n = ac.createBufferSource();
  n.buffer = noiseBuffer(ac, 1.2);
  const f = ac.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(3000, t);
  f.frequency.exponentialRampToValueAtTime(200, t + 1);
  const g = ac.createGain();
  g.gain.setValueAtTime(1, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
  n.connect(f).connect(g).connect(out);
  n.start(t);

  const o = ac.createOscillator();
  const og = ac.createGain();
  o.frequency.setValueAtTime(120, t);
  o.frequency.exponentialRampToValueAtTime(40, t + 0.4);
  og.gain.setValueAtTime(0.9, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
  o.connect(og).connect(out);
  o.start(t);
  o.stop(t + 0.55);

  // Crackle: many tiny clicks.
  for (let i = 0; i < 26; i++) {
    const at = t + 0.25 + Math.random() * 0.9;
    const c = ac.createBufferSource();
    c.buffer = noiseBuffer(ac, 0.03);
    const cf = ac.createBiquadFilter();
    cf.type = 'highpass';
    cf.frequency.value = 2500;
    const cg = ac.createGain();
    cg.gain.setValueAtTime(0.25 * Math.random(), at);
    cg.gain.exponentialRampToValueAtTime(0.001, at + 0.03);
    c.connect(cf).connect(cg).connect(out);
    c.start(at);
  }
}

export function fireworks({ from, sound = true, rockets = 9 } = {}) {
  if (running) { running.more(rockets); return; }
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ac = sound ? audio() : null;
  if (still) {
    if (ac) soundBurst(ac, 0, true);
    return;
  }
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const canvas = document.createElement('canvas');
  canvas.id = 'fireworks';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  const g = canvas.getContext('2d');
  let W = 0;
  let H = 0;
  const resize = () => {
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  const start = from || { x: W - 50, y: H - 60 };
  const rocketsList = [];
  const sparks = [];
  let left = 0;

  function launch() {
    const tx = W * (0.15 + Math.random() * 0.7);
    const ty = H * (0.12 + Math.random() * 0.35);
    const flight = 0.9 + Math.random() * 0.5;
    const frames = flight * 60;
    rocketsList.push({ x: start.x, y: start.y, vx: (tx - start.x) / frames, vy: (ty - start.y) / frames, life: frames, color: COLORS[Math.random() * COLORS.length | 0], trail: [] });
    if (ac) soundLaunch(ac, flight, (tx / W) * 2 - 1);
  }
  function burst(r) {
    const big = Math.random() < 0.35;
    const count = big ? 130 : 80;
    const c2 = COLORS[Math.random() * COLORS.length | 0];
    const ring = Math.random() < 0.3;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const sp = ring ? (big ? 5 : 4) : Math.random() * (big ? 6.5 : 5) + 0.6;
      sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 60 + Math.random() * 40, max: 100, color: i % 3 ? r.color : c2, glitter: Math.random() < 0.3 });
    }
    if (ac) soundBurst(ac, (r.x / W) * 2 - 1, big);
  }
  function schedule(n) {
    for (let i = 0; i < n; i++) { left++; setTimeout(() => { left--; launch(); }, i * 320 + Math.random() * 200); }
  }
  schedule(rockets);

  let raf = 0;
  function frame() {
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = 'rgba(0, 0, 0, 0.22)';
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    for (let i = rocketsList.length - 1; i >= 0; i--) {
      const r = rocketsList[i];
      r.x += r.vx; r.y += r.vy; r.life--;
      g.fillStyle = r.color;
      g.beginPath(); g.arc(r.x, r.y, 2.4, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255, 220, 150, .5)';
      g.beginPath(); g.arc(r.x - r.vx * 2, r.y - r.vy * 2, 1.6, 0, Math.PI * 2); g.fill();
      if (r.life <= 0) { rocketsList.splice(i, 1); burst(r); }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.vx *= 0.97; s.vy = s.vy * 0.97 + 0.06; s.x += s.vx; s.y += s.vy; s.life--;
      const alpha = Math.max(0, s.life / s.max);
      if (s.glitter && Math.random() < 0.4) continue;
      g.globalAlpha = alpha;
      g.fillStyle = s.color;
      g.beginPath(); g.arc(s.x, s.y, 2, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    if (rocketsList.length || sparks.length || left) raf = requestAnimationFrame(frame);
    else stop();
  }
  function stop() {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    canvas.classList.add('is-out');
    setTimeout(() => canvas.remove(), 400);
    running = null;
  }
  running = { more: (n) => schedule(n) };
  raf = requestAnimationFrame(frame);
}
