/* Tallyday service worker (classic script, no imports, so it runs in every browser).
 *
 *  - install:  precache the app shell into a versioned cache. It does NOT skipWaiting by itself.
 *  - activate: delete caches from older versions, then claim open pages.
 *  - fetch:    navigation -> the shell (index.html) for the app's own URLs, offline.html for unknown routes;
 *              static assets -> cache first, network fills the cache.
 *  - message:  SKIP_WAITING (sent when the person presses "Reload to update"), GET_VERSION.
 *  - sync:     Background Sync tag "tallyday-outbox" flushes the IndexedDB outbox.
 *  - periodicsync: tag "tallyday-reminder" shows the daily reminder when the browser wakes us.
 *  - notificationclick: focus or open the app.
 *
 * Bump VERSION whenever a precached file changes. All URLs are relative to the worker's own location,
 * so the app also works from a sub-path such as /starter-pwa/.
 */
const VERSION = 'tallyday-v2';
const PRECACHE = [
  './',
  './index.html',
  './offline.html',
  './manifest.webmanifest',
  './assets/css/app.css',
  './assets/fonts/bricolage-grotesque-latin-wght-normal.woff2',
  './assets/fonts/figtree-latin-wght-normal.woff2',
  './assets/js/app.js',
  './assets/js/components.js',
  './assets/js/db.js',
  './assets/js/install.js',
  './assets/js/notify.js',
  './assets/js/sample.js',
  './assets/js/sheets.js',
  './assets/js/store.js',
  './assets/js/sync.js',
  './assets/js/ui.js',
  './assets/js/update.js',
  './assets/js/lib/backup.js',
  './assets/js/lib/dates.js',
  './assets/js/lib/dom.js',
  './assets/js/lib/outbox.js',
  './assets/js/lib/repeat.js',
  './assets/js/lib/streaks.js',
  './assets/js/views/habits.js',
  './assets/js/views/insights.js',
  './assets/js/views/settings.js',
  './assets/js/views/tasks.js',
  './assets/js/views/today.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/shortcut-task.png',
  './icons/shortcut-today.png',
];

const SCOPE = new URL('./', self.location).href; // e.g. https://host/starter-pwa/

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => Promise.all(PRECACHE.map(async (u) => { const r = await fetch(u, { cache: 'reload' }); if (!r.ok) throw new Error(u + ' ' + r.status); /* hosts with clean URLs redirect x.html -> x; a redirected response cannot answer a navigation, so store a plain copy */ await cache.put(u, r.redirected ? new Response(await r.blob(), { status: r.status, headers: r.headers }) : r); }))));
  // No self.skipWaiting() here on purpose: a new version waits until the person presses Reload.
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith('tallyday-') && n !== VERSION).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') self.skipWaiting();
  if (data.type === 'GET_VERSION' && event.ports[0]) event.ports[0].postMessage({ version: VERSION });
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // never touch other origins

  if (req.mode === 'navigate') {
    event.respondWith(handleNavigation(req, url));
    return;
  }
  event.respondWith(cacheFirst(req));
});

async function handleNavigation(req, url) {
  const cache = await caches.open(VERSION);
  const isAppUrl = url.href.startsWith(SCOPE) && (url.pathname === new URL(SCOPE).pathname || url.pathname.endsWith('/index.html'));
  if (isAppUrl) {
    // The shell is one page: ?source=pwa, ?action=add-task and #/routes all get the same cached document.
    // Cache first: the shell is versioned with the worker, so a new release arrives through the update prompt.
    return (await cache.match('./index.html')) || (await cache.match('./')) || fetch(req);
  }
  // Any other path inside the scope is not a real screen. Try the network, then the offline page.
  try {
    const res = await fetch(req);
    if (res.ok) return res;
  } catch { /* offline */ }
  return (await cache.match('./offline.html')) || Response.error();
}

async function cacheFirst(req) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(req, { ignoreSearch: true });
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res.ok && res.type === 'basic') cache.put(req, res.clone());
    return res;
  } catch {
    if (req.destination === 'image') return new Response('', { status: 404 });
    return Response.error();
  }
}

/* ---- Background Sync: flush the outbox ----------------------------------------------------------
 * A tiny IndexedDB reader/writer, because the worker cannot import the page's modules (classic script).
 * deliverToServer() must do the same as deliver() in assets/js/sync.js: keep the two in step.
 * Duplicate delivery is possible if the page and the worker both flush; send evt.uid so a server can ignore repeats. */
function idb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('tallyday'); // no version: open whatever exists, never create/upgrade from here
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
const wrap = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

async function deliverToServer(evt) {
  if (self.navigator && self.navigator.onLine === false) throw new Error('offline');
  // Real endpoint goes here, same as sync.js:  const res = await fetch(url, { method: 'POST', body: JSON.stringify(evt) }); if (!res.ok) throw new Error(res.status);
  await Promise.resolve();
}

async function flushOutbox() {
  let db;
  try { db = await idb(); } catch { return; }
  try {
    if (!db.objectStoreNames.contains('outbox')) return;
    const tx = db.transaction(['outbox'], 'readonly');
    const events = (await wrap(tx.objectStore('outbox').getAll())).sort((a, b) => a.id - b.id);
    for (const evt of events) {
      try {
        await deliverToServer(evt);
        const t = db.transaction(['outbox', 'synclog'], 'readwrite');
        t.objectStore('outbox').delete(evt.id);
        t.objectStore('synclog').put({ at: Date.now(), status: 'sent', type: evt.type, message: `Delivered ${evt.type} (background sync)` });
        await new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); });
      } catch (err) {
        throw err; // keep order: stop at the first failure so the browser retries the sync later
      }
    }
    const clients = await self.clients.matchAll({ type: 'window' });
    clients.forEach((c) => c.postMessage({ type: 'flush-outbox' })); // tell open pages to refresh their counters
  } finally {
    db.close();
  }
}

self.addEventListener('sync', (event) => {
  if (event.tag === 'tallyday-outbox') event.waitUntil(flushOutbox());
});

/* ---- Reminders ------------------------------------------------------------------------------------
 * Periodic Background Sync (Chromium, installed apps only). The browser decides when this fires. */
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'tallyday-reminder') event.waitUntil(maybeRemind());
});

async function maybeRemind() {
  let db;
  try { db = await idb(); } catch { return; }
  try {
    if (!db.objectStoreNames.contains('meta')) return;
    const tx = db.transaction(['meta', 'tasks'], 'readonly');
    const settings = (await wrap(tx.objectStore('meta').get('settings')))?.value;
    const last = (await wrap(tx.objectStore('meta').get('reminderLast')))?.value;
    if (!settings || !settings.reminderOn) return;
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    if (last === day || `${pad(now.getHours())}:${pad(now.getMinutes())}` < settings.reminderTime) return;
    const tasks = await wrap(tx.objectStore('tasks').getAll());
    const due = tasks.filter((t) => !t.done && t.due && t.due <= day).length;
    await self.registration.showNotification('Tallyday', {
      body: due ? `You have ${due} task${due === 1 ? '' : 's'} due and habits waiting.` : 'Take a minute to tick off your habits.',
      tag: 'tallyday-reminder', icon: './icons/icon-192.png', badge: './icons/icon-192.png', data: { url: './#/today' },
    });
    const w = db.transaction(['meta'], 'readwrite');
    w.objectStore('meta').put({ key: 'reminderLast', value: day });
  } finally {
    db.close();
  }
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || './', self.registration.scope).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (w.url.startsWith(SCOPE)) { await w.focus(); return; }
    }
    await self.clients.openWindow(target);
  })());
});

/* ---- Web Push seam (off) -----------------------------------------------------------------------
 * Real closed-app reminders need a push server. To add one:
 *   1. Generate a VAPID key pair on your server (keep the private key there, never in this repo).
 *   2. In the page, after permission is granted:
 *        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: VAPID_PUBLIC_KEY });
 *      and POST `sub` to your server.
 *   3. Uncomment this handler and let your server send the push:
 *
 * self.addEventListener('push', (event) => {
 *   const data = event.data ? event.data.json() : { title: 'Tallyday', body: 'Time to check in.' };
 *   event.waitUntil(self.registration.showNotification(data.title, { body: data.body, tag: 'tallyday-reminder', data: { url: './#/today' } }));
 * });
 */
