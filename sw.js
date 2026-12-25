// Offline cache. Bump VERSION whenever files change so phones pick up the update.
const VERSION = 'v15';
const CORE = ['./', 'index.html', 'jszip.min.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png',
  'banks/index.json', 'banks/schedule.json'];

const bankUrls = list => list.map(b => `banks/${encodeURIComponent(b.id)}.json`);

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await c.addAll(CORE);
    // cache every built-in test so all of them work without internet
    try {
      const list = await (await c.match('banks/index.json')).json();
      await c.addAll(bankUrls(list));
    } catch {}
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const cur = await caches.open(VERSION);
    for (const k of await caches.keys()) {
      if (k === VERSION) continue;
      // keep anything the new cache could not download (e.g. updated while offline)
      const old = await caches.open(k);
      for (const req of await old.keys()) if (!(await cur.match(req))) await cur.put(req, await old.match(req));
      await caches.delete(k);
    }
    await self.clients.claim();
  })());
});

// Network first (so new tests appear), but fall back to the saved copy after 4 s or when offline.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    const saved = await c.match(e.request, {ignoreSearch: true});
    // no-cache: always ask GitHub for the newest file (its CDN otherwise serves up to 10 min old copies)
    const net = fetch(e.request.url, {cache: 'no-cache'}).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!saved) return net.catch(async () => (await c.match('index.html')) || Response.error());
    const slow = new Promise(res => setTimeout(() => res(saved), 4000));
    return Promise.race([net.catch(() => saved), slow]);
  })());
});
