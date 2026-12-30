/// <reference lib="webworker" />

// Custom Service Worker entry point for offline caching (map tiles + assets)
// and Web Push notifications (VAPID).
const sw = globalThis as unknown as ServiceWorkerGlobalScope;

sw.addEventListener('install', () => {
  void sw.skipWaiting();
});

sw.addEventListener('activate', (event) => {
  event.waitUntil(sw.clients.claim());
});

sw.addEventListener('push', (event) => {
  const data = event.data?.text() ?? 'Nueva actualización en AreneroMap';
  event.waitUntil(
    sw.registration.showNotification('AreneroMap', {
      body: data,
    }),
  );
});

export {};
