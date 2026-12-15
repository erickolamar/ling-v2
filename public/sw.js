const CACHE_NAME = 'ling-shell-v1';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Un gestionnaire fetch est requis par Chrome pour rendre la PWA installable.
self.addEventListener('fetch', () => {});
