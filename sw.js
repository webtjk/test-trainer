// Offline cache. Bump VERSION whenever files change so phones pick up the update.
const VERSION = 'v10';
const CORE = ['./', 'index.html', 'jszip.min.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png',
  'banks/index.json'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await c.addAll(CORE);
    // cache every built-in bank so tests work without internet
    try {
      const list = await (await fetch('banks/index.json', {cache: 'no-cache'})).json();
      await c.addAll(list.map(b => `banks/${encodeURIComponent(b.id)}.json`));
    } catch {}
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Network first (so new tests appear), cache as fallback when offline.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    try {
      const r = await fetch(e.request);
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch {
      return (await c.match(e.request, {ignoreSearch: true})) || (await c.match('index.html'));
    }
  })());
});
