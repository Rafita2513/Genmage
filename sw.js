// Sube CACHE_VERSION cada vez que cambie algún archivo de la app.
const CACHE_VERSION = 'genmage-v6';
const SHELL = [
  './',
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'src/app.js',
  'src/analyze.js',
  'src/carousel.js',
  'src/crop.js',
  'src/frames.js',
  'src/imagelink.js',
  'src/imagescreen.js',
  'src/photoCount.js',
  'src/scoring.js',
  'src/selection.js',
  'src/selectionState.js',
  'src/settings.js',
  'src/share.js',
  'src/xmedia.js',
  'src/xscreen.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' se salta la caché HTTP del navegador; sin esto, una versión nueva
  // puede guardar archivos viejos que GitHub Pages deja cachear unos minutos.
  const fresh = SHELL.map((url) => new Request(url, { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE_VERSION).then((cache) => cache.addAll(fresh)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(caches.match(event.request).then((hit) => hit || fetch(event.request)));
});
