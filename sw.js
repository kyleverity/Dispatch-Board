/* Dispatch Tracker service worker
   - Makes the app installable and lets it open instantly / without signal.
   - Page itself is NETWORK-FIRST, so any change you push shows up the next time
     the app is opened (falls back to the cached copy only when offline).
   - Firebase traffic (auth + realtime database) is never touched here, so the
     live board, sign-in and the nightly GitHub Action behave exactly as before.
   Bump VERSION whenever you change this file or the icons. */
const VERSION = 'dispatch-v1';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Never intercept Firebase / Google auth & database calls.
  if (/firebaseio\.com|firebasedatabase\.app|identitytoolkit|securetoken|firebaseapp\.com/.test(url.hostname)) return;

  // The app page: network first, cached copy if offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put('./index.html', copy)); return res; })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Fonts, Firebase SDK scripts, logo and our own icons: cache first, refresh in background.
  const cacheable =
    url.origin === self.location.origin ||
    /fonts\.googleapis\.com|fonts\.gstatic\.com|www\.gstatic\.com|cdnjs\.cloudflare\.com|verityit\.com/.test(url.hostname);
  if (!cacheable) return;

  event.respondWith(
    caches.match(req).then(hit => {
      const net = fetch(req).then(res => {
        if (res && (res.ok || res.type === 'opaque')) {
          const copy = res.clone();
          caches.open(VERSION).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
