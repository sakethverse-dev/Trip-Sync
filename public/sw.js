self.addEventListener('install', (e) => {
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  return self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  // Dummy fetch handler to satisfy PWA requirements
  // We don't want to aggressively cache since we had caching issues earlier
});
