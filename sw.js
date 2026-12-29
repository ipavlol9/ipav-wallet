// Offline support: serve the app from cache, refresh the cache in the background.
// GitHub Pages lets browsers keep files for 10 minutes, so both fetches below skip that copy.
// Bump VERSION whenever you change any app file so phones pick up the update.
const VERSION = 'vi-v16';
const ASSETS = ['./', './index.html', './styles.css?v=16', './app.js?v=16', './manifest.webmanifest',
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
    const network = fetch(req, { cache: 'no-cache' }).then(res => {
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    }).catch(() => cached);
    return cached || network;
  }));
});
