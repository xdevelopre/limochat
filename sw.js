const CACHE_NAME = 'limo-chat-v2.13-offline-shell1';
const APP_SHELL = [
  './',
  './index.html',
  './assets/js/limo-v2.js',
  './assets/js/offline.js',
  './assets/css/offline.css',
  './manifest.json',
  './favicon.svg',
  './logo.svg',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    // Supabase JS is loaded as an ES module from esm.sh. Cache that SDK after
    // the first successful online load so the shell can boot while offline.
    if (url.hostname === 'esm.sh' && url.pathname.startsWith('/@supabase/supabase-js')) {
      event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
          const response = await fetch(request);
          if (response.ok) await cache.put(request, response.clone());
          return response;
        } catch {
          return (await cache.match(request)) || new Response('Supabase SDK is not cached yet. Connect once to the internet and reopen the app.', { status: 503, statusText: 'Offline SDK unavailable' });
        }
      })());
    }
    return;
  }

  // Always try the network first for app code so deployments update promptly.
  if (request.mode === 'navigate' || /\/(index\.html|limo-v2\.js|offline\.js|offline\.css|manifest\.json)$/.test(url.pathname)) {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          cache.put(request, response.clone());
        }
        return response;
      } catch {
        return (await caches.match(request)) || (await caches.match('./index.html'));
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok) {
        const cache = await caches.open(CACHE_NAME);
        cache.put(request, response.clone());
      }
      return response;
    } catch {
      return new Response('Offline', { status: 503, statusText: 'Offline' });
    }
  })());
});


// Push events are delivered by the browser even when the app tab is closed.
self.addEventListener('push', event => {
  event.waitUntil((async () => {
    let data = {};
    try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data?.text?.() || 'پیام جدید دریافت شد' }; }
    const title = String(data.title || 'Limo Chat').slice(0, 80);
    const options = {
      body: String(data.body || 'پیام جدید دریافت شد').slice(0, 180),
      icon: data.icon || './icon-192.png',
      badge: './icon-192.png',
      tag: String(data.tag || 'limo-push'),
      renotify: false,
      data: { url: data.url || './' },
    };
    await self.registration.showNotification(title, options);
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const raw = event.notification.data?.url || './';
    let target;
    try { target = new URL(raw, self.location.origin); } catch { target = new URL('./', self.location.origin); }
    if (target.origin !== self.location.origin) target = new URL('./', self.location.origin);
    const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clientsList) {
      if (new URL(client.url).origin === self.location.origin) {
        try { await client.navigate(target.href); } catch {}
        return client.focus();
      }
    }
    return self.clients.openWindow(target.href);
  })());
});
