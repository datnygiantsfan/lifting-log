// Stores the whole app on the phone so it opens with no signal.
// Change VERSION whenever any file changes, or phones keep the old copy.
const VERSION = 'lifting-log-8';
const FILES = ['./', 'style.css', 'app.js', 'store.js', 'plan.js', 'muscles.js', 'bodymap.js', 'body.js', 'timer.js',
  'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION)
    .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

// A new version waits until the app is closed, or until the person taps Update, so one
// screen never mixes old and new files.
self.addEventListener('message', (event) => {
  if (event.data === 'update') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('lifting-log-') && k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin) return;
  event.respondWith(caches.open(VERSION).then(async (cache) =>
    await cache.match(event.request.mode === 'navigate' ? './' : event.request) ?? fetch(event.request)));
});
