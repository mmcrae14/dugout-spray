/* Dugout Spray service worker: serves the app from the cache so it opens with no internet.
   Updates are all-or-nothing: bumping CACHE makes the iPad download every file fresh into a new
   cache, and the next launch switches over at once. Files are never mixed across versions.
   Keep CACHE in step with VERSION in core.js. */
const CACHE = 'dugout-spray-v2.11.0';
const ASSETS = ['./', './index.html', './app.css', './core.js', './xlsx.js', './views.js', './app.js', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async cache => {
      const cached = await cache.match(req, { ignoreSearch: true }) ||
        (req.mode === 'navigate' ? await cache.match('./index.html') : undefined);
      if (cached) return cached;
      try { return await fetch(req); } catch (err) { return new Response('Offline', { status: 503 }); }
    })
  );
});
