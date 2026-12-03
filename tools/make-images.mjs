// Renders the share image and PNG app icons with headless Chrome/Edge.
//   node tools/make-images.mjs
// Output: og-image.png (1200×630), icon-192.png, icon-512.png, apple-touch-icon.png (180×180),
//         icon-maskable-512.png (Android adaptive icon), logo.png (1024×1024, transparent)
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = 9555;
const chrome = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium']
  .filter(Boolean).find((p) => existsSync(p));
if (!chrome) { console.error('Chrome/Edge not found. Set CHROME_PATH.'); process.exit(1); }

const proc = spawn(chrome, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'img-'))}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 50 && !target; i++) {
  try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === 'page'); } catch { await sleep(200); }
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { pending.get(m.id)?.(m.result); pending.delete(m.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

async function shoot(url, width, height, out, { transparent = false } = {}) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  // Transparent PNG: no white page behind the rounded logo.
  await send('Emulation.setDefaultBackgroundColorOverride', transparent ? { color: { r: 0, g: 0, b: 0, a: 0 } } : {});
  await send('Page.navigate', { url });
  await sleep(1500);
  const { data } = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width, height, scale: 1 } });
  writeFileSync(join(ROOT, out), Buffer.from(data, 'base64'));
  console.log('saved', out);
}

await send('Page.enable');
await shoot(pathToFileURL(join(ROOT, 'tools', 'og.html')).href, 1200, 630, 'og-image.png');

// Icons: the SVG icon drawn full-size on a page of the right size.
const svg = readFileSync(join(ROOT, 'icon.svg'), 'utf8');
// icon-*.png and logo.png have transparent corners (no background).
for (const [size, out] of [[192, 'icon-192.png'], [512, 'icon-512.png'], [1024, 'logo.png']]) {
  const html = `<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`;
  await shoot('data:text/html;base64,' + Buffer.from(html).toString('base64'), size, size, out, { transparent: true });
}
// iPhone and the Android "maskable" icon need a full-bleed square: the system cuts the shape
// itself (rounded square, circle, squircle) and paints transparent pixels black. The gradient
// fills the square; the book-and-bubble glyph (#glyph of icon.svg) stays in the 80% safe zone.
const defs = svg.match(/<defs>[\s\S]*?<\/defs>/)[0];
const glyph = svg.match(/<g id="glyph"[\s\S]*?<\/g>/)[0];
const squareSvg = (size, scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}">${defs}` +
  `<rect width="512" height="512" fill="url(#g)"/><g transform="translate(256 256) scale(${scale}) translate(-271 -259)">${glyph}</g></svg>`;
const page = (body) => 'data:text/html;base64,' + Buffer.from(`<html><body style="margin:0">${body}</body></html>`).toString('base64');
await shoot(page(squareSvg(180, 1.15)), 180, 180, 'apple-touch-icon.png');
await shoot(page(squareSvg(512, 1)), 512, 512, 'icon-maskable-512.png');
ws.close();
proc.kill();
process.exit(0);
