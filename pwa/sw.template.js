/* Careall service worker. Generated at build time by vite.config.ts (do not edit dist/sw.js).
 *
 * - Precaches the app shell (HTML, scripts, styles, icons) so the app opens fast and works as an installed app.
 * - Never touches /api: personal data and sign-in are never cached.
 * - A new deploy installs in the background; the page shows "Reload" and switches when the user agrees.
 */
const VERSION = '__VERSION__';
const ASSETS = __ASSETS__;
const CACHE = `careall-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key.startsWith('careall-') && key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  // Pages: always try the network first so a new deploy shows at once; offline, open the cached app.
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(async () => (await caches.match('/index.html')) ?? Response.error()));
    return;
  }
  // Built files have a content hash in their name, so a cached copy is always the right one.
  event.respondWith(caches.match(req).then((hit) => hit ?? fetch(req)));
});
