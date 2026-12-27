// LammaBite customer PWA offline shell (2026-12-25).
//
// Strategy: NETWORK-FIRST for every same-origin GET. Online, the
// browser always fetches the current publish, so a stale cached
// build can never mask a fresh one (the 2026-12-24 incident that
// led to --pwa-strategy=none; that flag stays — Flutter generates
// no service worker of its own, this hand-written one is copied
// from web/ as a plain asset). The cache is only a fallback for
// when the network is unreachable: the last successfully fetched
// shell (index, bootstrap, main.dart.js, manifest, icons) opens
// offline instead of a browser error page.
//
// Bump CACHE when this file's logic changes; activation deletes
// every older cache. API/Supabase traffic is cross-origin (or
// under /api/) and is never intercepted or cached.
const CACHE = 'lammabite-shell-v1';
const SHELL = [
  './',
  'index.html',
  'flutter_bootstrap.js',
  'manifest.json',
  'favicon.png',
  'icons/Icon-192.png',
  'icons/Icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        Promise.allSettled(SHELL.map((url) => cache.add(url))),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/api/')) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request, { ignoreSearch: true });
        if (cached) return cached;
        if (request.mode === 'navigate') {
          const shell = await caches.match('index.html');
          if (shell) return shell;
        }
        throw new Error('offline and not cached: ' + request.url);
      }),
  );
});
