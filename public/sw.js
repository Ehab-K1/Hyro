/* Hyro service worker.
   Caches only public, non-personal static files (scripts, styles, fonts, icons) so the app opens fast.
   Never caches pages, API responses, documents or anything tied to your account.
   Offline, pages show a notice; sensitive actions need a connection. */
const CACHE = 'hyro-static-field-guide-v3';
const STATIC = /^\/(_next\/static\/|icons\/|app\/(runtime|people|glance|hyro-ui)\.js$)/;

self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.add('/offline.html'))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) return; // always network, never stored
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('/offline.html')));
    return;
  }
  if (STATIC.test(url.pathname)) {
    // Network first for app scripts (so updates land), cache as fallback; immutable Next assets cache first.
    const immutable = url.pathname.startsWith('/_next/static/');
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      if (immutable) { const hit = await c.match(e.request); if (hit) return hit; }
      try { const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; }
      catch { return (await c.match(e.request)) || Response.error(); }
    })());
  }
});
