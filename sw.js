// Offline: precache the app shell, serve it cache-first, refresh the cache in the background.
// Bump VERSION when you change any file in SHELL so phones pick up the new build.
const VERSION = 'streak-v1';
const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'assets/nova.css',
  'assets/app.css',
  'assets/app.js',
  'assets/fonts/fraunces-opsz.woff2',
  'assets/fonts/geist.woff2',
  'assets/fonts/geist-mono.woff2',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const hit = await cache.match(req, { ignoreSearch: true });
      const net = fetch(req)
        .then((res) => { if (res.ok) cache.put(req, res.clone()); return res; })
        .catch(() => null);
      if (hit) { e.waitUntil(net); return hit; }
      const res = await net;
      if (res) return res;
      if (req.mode === 'navigate') return cache.match('index.html');
      return new Response('', { status: 504, statusText: 'offline' });
    }),
  );
});
