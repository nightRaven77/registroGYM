const CACHE_NAME = 'korvus-v18';
const ASSETS = [
  './',
  './index.html',
  './css/nightraven.css',
  './css/styles.css',
  './js/icons.js',
  './js/muscle_map.js',
  './js/exercises_data.js',
  './js/storage.js',
  './js/analytics.js',
  './js/share_card.js',
  './js/workout.js',
  './js/routines.js',
  './js/history.js',
  './js/guide.js',
  './js/app.js',
  './manifest.json',
  './assets/korvus-mark.svg',
  './assets/favicon.svg',
  './assets/brand/nightraven-mark.svg',
  './assets/brand/logo.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/apple-touch-icon.png',
  './assets/apple-touch-icon-precomposed.png',
  './assets/favicon.ico',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js'
];

let swRestTimerId = null;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(ASSETS.map((url) => cache.add(url)));
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Network-first for app shell & Stale-While-Revalidate for CDN/Fonts/SVG assets
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  if (event.request.url.includes('/api/')) return;

  const isStaticAssetOrCDN =
    event.request.url.includes('cdn.jsdelivr.net') ||
    event.request.url.includes('fonts.googleapis.com') ||
    event.request.url.includes('fonts.gstatic.com') ||
    event.request.url.includes('/assets/exercises/') ||
    event.request.url.includes('/assets/exercises_manifest.json');

  if (isStaticAssetOrCDN) {
    event.respondWith(
      caches.match(event.request).then((cachedResponse) => {
        const fetchPromise = fetch(event.request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              const responseClone = networkResponse.clone();
              caches.open(CACHE_NAME).then((cache) => {
                cache.put(event.request, responseClone);
              });
            }
            return networkResponse;
          })
          .catch(() => cachedResponse);
        return cachedResponse || fetchPromise;
      })
    );
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return networkResponse;
      })
      .catch(() => {
        return caches.match(event.request).then((cachedResponse) => {
          if (cachedResponse) {
            return cachedResponse;
          }
          if (event.request.headers.get('accept') && event.request.headers.get('accept').includes('text/html')) {
            return caches.match('./index.html');
          }
        });
      })
  );
});

// Helper to display the Rest Timer Push Notification
function showRestFinishedNotification(customTitle, customBody) {
  const title = customTitle || 'KORVUS — Descanso terminado';
  const options = {
    body: customBody || 'Es hora de tu siguiente serie en KORVUS.',
    icon: './assets/icon-192.png',
    badge: './assets/icon-192.png',
    tag: 'korvus-rest-timer',
    renotify: true,
    requireInteraction: true,
    vibrate: [250, 100, 250, 100, 400],
    data: { url: './' },
    actions: [
      { action: 'open', title: 'Continuar Entrenamiento' }
    ]
  };
  return self.registration.showNotification(title, options);
}

// Listener for PWA updates & background Rest Timer scheduling
self.addEventListener('message', (event) => {
  if (!event.data) return;

  if (event.data.type === 'SKIP_WAITING' || event.data.action === 'skipWaiting') {
    self.skipWaiting();
    return;
  }

  if (event.data.type === 'SCHEDULE_REST_NOTIFICATION') {
    if (swRestTimerId) {
      clearTimeout(swRestTimerId);
      swRestTimerId = null;
    }
    const delayMs = Math.max(0, Number(event.data.delayMs) || 0);
    const exerciseName = event.data.exerciseName || '';
    const bodyText = exerciseName
      ? `Descanso completado para ${exerciseName}. Prepárate para la siguiente serie.`
      : 'Es hora de tu siguiente serie en KORVUS.';

    if (delayMs > 0) {
      const timerPromise = new Promise((resolve) => {
        swRestTimerId = setTimeout(() => {
          swRestTimerId = null;
          showRestFinishedNotification('KORVUS — Descanso terminado', bodyText)
            .then(resolve)
            .catch(resolve);
        }, delayMs);
      });
      if (event.waitUntil) {
        event.waitUntil(timerPromise);
      }
    }
    return;
  }

  if (event.data.type === 'CANCEL_REST_NOTIFICATION') {
    if (swRestTimerId) {
      clearTimeout(swRestTimerId);
      swRestTimerId = null;
    }
    if (self.registration && self.registration.getNotifications) {
      self.registration.getNotifications({ tag: 'korvus-rest-timer' }).then((notifications) => {
        notifications.forEach((n) => n.close());
      });
    }
    return;
  }

  if (event.data.type === 'SHOW_IMMEDIATE_REST_NOTIFICATION') {
    if (swRestTimerId) {
      clearTimeout(swRestTimerId);
      swRestTimerId = null;
    }
    const p = showRestFinishedNotification(event.data.title, event.data.body);
    if (event.waitUntil) event.waitUntil(p);
  }
});

// Standard Web Push Event Listener (for server-sent VAPID push payloads)
self.addEventListener('push', (event) => {
  let payload = {
    title: 'KORVUS — Descanso terminado',
    body: 'Es hora de tu siguiente serie en KORVUS.'
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = Object.assign(payload, parsed);
    } catch (e) {
      payload.body = event.data.text() || payload.body;
    }
  }

  event.waitUntil(showRestFinishedNotification(payload.title, payload.body));
});

// Focus or open the PWA when the user taps the notification
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('./');
      }
    })
  );
});
