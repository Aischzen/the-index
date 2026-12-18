// Service worker: nyimpen file aplikasi di HP biar bisa dibuka tanpa internet.
// Naikkan VERSION tiap kali ada file aplikasi yang diubah, biar HP ngambil versi baru.
const VERSION = 'v6';
const CACHE = `manga-reader-${VERSION}`;
const FILES = [
  './', 'index.html', 'series.html', 'reader.html', 'style.css', 'manifest.webmanifest',
  'js/ornaments.js', 'js/zip.js', 'js/db.js', 'js/common.js', 'js/drive.js', 'js/drive-ui.js', 'js/import.js', 'js/library.js', 'js/series.js', 'js/reader.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'fonts/cinzel-decorative.woff2', 'fonts/cinzel.woff2', 'fonts/cormorant-garamond.woff2', 'fonts/cormorant-garamond-italic.woff2',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' = ambil langsung dari GitHub, jangan dari simpanan browser (bisa masih versi lama)
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()));
});

// Ambil dari simpanan dulu (cepat & offline), kalau nggak ada baru dari internet
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
