// Service worker: offline mode and an installable app (PWA).
// - App files (HTML, JS, CSS, data): network first, so a new deploy shows at once;
//   the cached copy is used when there is no internet (or the network is very slow).
// - Audio clips and images: cache first (their names never change for new content).
// - Fonts, the Supabase client and dictionary recordings: cached copy, refreshed in the background.
// - Supabase API calls are never cached.
// PRECACHE must list every file the app imports (tools/validate.mjs checks this).
// Change VERSION when PRECACHE changes, so old caches are cleaned up.
const VERSION = 'v17';
const APP_CACHE = 'efp-app-' + VERSION;
const MEDIA_CACHE = 'efp-media'; // shared with js/pwa.js ("Скачать аудио")
const CDN_CACHE = 'efp-cdn';

const PRECACHE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'apple-touch-icon.png',
  'css/style.css',
  'audio/manifest.json',
  'js/audio.js',
  'js/parallax.js',
  'js/perf.js',
  'js/wow.js',
  'js/audiokey.js',
  'js/banks.js',
  'js/config.js',
  'js/consent.js',
  'js/content.js',
  'js/fireworks.js',
  'js/grading.js',
  'js/icons.js',
  'js/legal.js',
  'js/main.js',
  'js/pwa.js',
  'js/sounds.js',
  'js/srs.js',
  'js/store.js',
  'js/tasks.js',
  'js/theme.js',
  'js/ui.js',
  'js/words.js',
  'data/books.js',
  'data/helpers.js',
  'data/bank/grammar.js',
  'data/bank/vocab.js',
  'data/units/index.js',
  'data/units/u01.js',
  'data/units/u02.js',
  'data/units/u03.js',
  'data/units/u04.js',
  'data/units/u05.js',
  'data/units/u06.js',
  'data/units/u07.js',
  'data/units/u08.js',
  'data/units/u09.js',
  'data/units/u10.js',
  'data/units/u11.js',
  'data/units/u12.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(APP_CACHE);
    // cache: 'reload' skips the HTTP cache, so the fresh files are stored.
    await Promise.all(PRECACHE.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = [APP_CACHE, MEDIA_CACHE, CDN_CACHE];
    for (const key of await caches.keys()) if (!keep.includes(key)) await caches.delete(key);
    await self.clients.claim();
  })());
});

const NETWORK_TIMEOUT = 4000;

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await Promise.race([
      fetch(request),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), NETWORK_TIMEOUT)),
    ]);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (e) {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    // A slow but working network: wait for it after all.
    if (e.message === 'timeout') return fetch(request);
    throw e;
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  // Opaque (no-cors) responses have status 0 but still play; keep them too.
  if (response.ok || response.type === 'opaque') cache.put(request, response.clone());
  return response;
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const fresh = fetch(request).then((response) => {
    if (response.ok || response.type === 'opaque') cache.put(request, response.clone());
    return response;
  }).catch(() => cached);
  return cached || fresh;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (url.origin === self.location.origin) {
    // Pages: any address inside the app opens index.html when offline.
    if (request.mode === 'navigate') {
      event.respondWith(networkFirst(request, APP_CACHE).catch(async () =>
        (await caches.match('index.html', { ignoreSearch: true })) || Response.error()));
      return;
    }
    if (/\.(mp3|png|jpg|jpeg|webp|svg)$/i.test(url.pathname) && !url.pathname.endsWith('manifest.json')) {
      event.respondWith(cacheFirst(request, MEDIA_CACHE));
      return;
    }
    event.respondWith(networkFirst(request, APP_CACHE));
    return;
  }

  // Third-party files that do not change: fonts, the Supabase client, dictionary recordings.
  if (/(^|\.)(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net)$/.test(url.hostname)) {
    event.respondWith(staleWhileRevalidate(request, CDN_CACHE));
    return;
  }
  if (url.hostname === 'api.dictionaryapi.dev' || /\.mp3$/i.test(url.pathname)) {
    event.respondWith(cacheFirst(request, MEDIA_CACHE).catch(() => Response.error()));
  }
  // Everything else (Supabase API, auth) goes straight to the network.
});
