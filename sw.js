// Offline support and fast opening: every file comes straight from the cache, with no network use while the app opens.
// A new VERSION downloads all files again. GitHub Pages lets browsers keep files for 10 minutes, so fetches skip that copy.
// Bump VERSION whenever you change any app file so phones pick up the update.
const VERSION = 'vi-v17';
const ASSETS = ['./', './index.html', './styles.css?v=17', './app.js?v=17', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
  ...['00','01','02','03','10','11','12','13','20','21','22','23','30','31','32','33'].map(k => `./icons/shiba/s${k}.png`)];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async cache => {
    const cached = await cache.match(req);
    if (cached) return cached;
    const res = await fetch(req, { cache: 'no-cache' });
    if (res.ok) cache.put(req, res.clone());
    return res;
  }));
});
// Sent by the app a few seconds after it opens: repairs files that were uploaded without a new VERSION.
self.addEventListener('message', e => {
  if (e.data !== 'refresh') return;
  e.waitUntil((async () => {
    const urls = ASSETS.slice(0, 4);
    const files = await Promise.all(urls.map(u => fetch(u, { cache: 'no-cache' })));
    if (!files.every(r => r.ok)) return;
    // The server already has another version: leave this set alone, the new service worker brings its own.
    if (!(await files[0].clone().text()).includes(ASSETS[3].slice(2))) return;
    const cache = await caches.open(VERSION);
    await Promise.all(urls.map((u, i) => cache.put(u, files[i])));
  })().catch(() => {}));
});
