// Line icons from Lucide (https://lucide.dev, ISC license), inlined so the site needs
// no CDN and works offline. icon('play') returns an <svg> that takes the text colour.
const NS = 'http://www.w3.org/2000/svg';

const ICONS = {
  house: [['path', { d: 'M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8' }], ['path', { d: 'M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' }]],
  library: [['path', { d: 'm16 6 4 14' }], ['path', { d: 'M12 6v14' }], ['path', { d: 'M8 8v12' }], ['path', { d: 'M4 4v16' }]],
  layers: [['path', { d: 'M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z' }], ['path', { d: 'm22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65' }], ['path', { d: 'm22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65' }]],
  'book-open': [['path', { d: 'M12 7v14' }], ['path', { d: 'M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z' }]],
  'audio-lines': [['path', { d: 'M2 10v3' }], ['path', { d: 'M6 6v11' }], ['path', { d: 'M10 3v18' }], ['path', { d: 'M14 8v7' }], ['path', { d: 'M18 5v13' }], ['path', { d: 'M22 10v3' }]],
  'volume-2': [['path', { d: 'M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z' }], ['path', { d: 'M16 9a5 5 0 0 1 0 6' }], ['path', { d: 'M19.364 18.364a9 9 0 0 0 0-12.728' }]],
  play: [['polygon', { points: '6 3 20 12 6 21 6 3' }]],
  pause: [['rect', { x: '14', y: '4', width: '4', height: '16', rx: '1' }], ['rect', { x: '6', y: '4', width: '4', height: '16', rx: '1' }]],
  'rotate-ccw': [['path', { d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' }], ['path', { d: 'M3 3v5h5' }]],
  snail: [['path', { d: 'M2 13a6 6 0 1 0 12 0 4 4 0 1 0-8 0 2 2 0 0 0 4 0' }], ['circle', { cx: '10', cy: '13', r: '8' }], ['path', { d: 'M2 21h12c4.4 0 8-3.6 8-8V7a2 2 0 1 0-4 0v6' }], ['path', { d: 'M18 3 19.1 5.2' }], ['path', { d: 'M22 3 20.9 5.2' }]],
  settings: [['path', { d: 'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z' }], ['circle', { cx: '12', cy: '12', r: '3' }]],
  'log-out': [['path', { d: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4' }], ['polyline', { points: '16 17 21 12 16 7' }], ['line', { x1: '21', x2: '9', y1: '12', y2: '12' }]],
  user: [['path', { d: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2' }], ['circle', { cx: '12', cy: '7', r: '4' }]],
  smartphone: [['rect', { width: '14', height: '20', x: '5', y: '2', rx: '2', ry: '2' }], ['path', { d: 'M12 18h.01' }]],
  palette: [['circle', { cx: '13.5', cy: '6.5', r: '1', fill: 'currentColor' }], ['circle', { cx: '17.5', cy: '10.5', r: '1', fill: 'currentColor' }], ['circle', { cx: '8.5', cy: '7.5', r: '1', fill: 'currentColor' }], ['circle', { cx: '6.5', cy: '12.5', r: '1', fill: 'currentColor' }], ['path', { d: 'M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 11.995 2z' }]],
  shield: [['path', { d: 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z' }]],
  mic: [['path', { d: 'M12 19v3' }], ['path', { d: 'M19 10v2a7 7 0 0 1-14 0v-2' }], ['rect', { x: '9', y: '2', width: '6', height: '13', rx: '3' }]],
  square: [['rect', { x: '4', y: '4', width: '16', height: '16', rx: '3' }]],
  x: [['path', { d: 'M18 6 6 18' }], ['path', { d: 'm6 6 12 12' }]],
  'chevron-right':[['path', { d: 'm9 18 6-6-6-6' }]],
  'graduation-cap': [['path', { d: 'M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z' }], ['path', { d: 'M22 10v6' }], ['path', { d: 'M6 12.5V16a6 3 0 0 0 12 0v-3.5' }]],
};

// Icons that read better filled (play / pause).
const FILLED = new Set(['play', 'pause', 'square']);

export function icon(name, cls = '') {
  const svg = document.createElementNS(NS, 'svg');
  const attrs = {
    viewBox: '0 0 24 24', width: '1em', height: '1em', fill: FILLED.has(name) ? 'currentColor' : 'none',
    stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    class: ('ic ic-' + name + ' ' + cls).trim(), 'aria-hidden': 'true', focusable: 'false',
  };
  for (const [k, v] of Object.entries(attrs)) svg.setAttribute(k, v);
  for (const [tag, a] of ICONS[name] || []) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(a)) el.setAttribute(k, v);
    svg.append(el);
  }
  return svg;
}

// The site logo (same drawing as icon.svg): a speech-bubble blob with an open book that is also
// a speech bubble, with sound bars. Its gradient follows the season (--accent → --accent3).
const LOGO_BLOB = 'M92 158C134 78 236 50 312 74C352 87 372 104 412 116C470 134 500 192 492 262C486 318 458 352 428 376C412 390 414 412 436 446C450 468 440 484 418 476C372 460 340 440 296 444C222 452 128 440 76 380C30 326 50 236 92 158Z';
const LOGO_GLYPH = [
  'M254 166C236 152 212 146 188 146C140 146 112 182 112 226C112 260 126 284 146 300C146 318 136 332 120 342C150 346 172 338 186 322C214 326 236 334 254 352',
  'M254 166C274 152 300 148 330 148H346C362 148 370 156 370 172V306C370 322 362 330 346 330H330C300 330 274 336 254 352Z',
  'M384 166C394 168 398 174 398 186V318C398 336 388 344 372 344H362',
];
let logoSeq = 0;
export function logoMark(cls = 'logo-mark') {
  const id = 'logo-g' + ++logoSeq;
  const el = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
  const svg = el('svg', { viewBox: '0 0 512 512', class: cls, 'aria-hidden': 'true' });
  const grad = el('linearGradient', { id, x1: '0.1', y1: '0.1', x2: '0.9', y2: '0.9' });
  grad.append(el('stop', { offset: '0', style: 'stop-color: var(--logo1, #7c5cff)' }), el('stop', { offset: '1', style: 'stop-color: var(--logo2, #ff6a9e)' }));
  const defs = el('defs', {});
  defs.append(grad);
  const g = el('g', { transform: 'translate(16 10)', fill: 'none', stroke: '#fff', 'stroke-width': '19', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  for (const d of LOGO_GLYPH) g.append(el('path', { d }));
  g.append(el('path', { d: 'M286 236V268M314 212V292M342 236V268', 'stroke-width': '16' }));
  svg.append(defs, el('path', { d: LOGO_BLOB, fill: `url(#${id})` }), g);
  return svg;
}
