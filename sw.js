const CACHE_NAME = 'limo-chat-v2.20.5-resilient-start';
const STATIC_CACHE = 'limo-static-v1';
const MODULE_CACHE = 'limo-modules-v1';
const APP_SHELL = [
  './',
  './index.html',
  './admin.html',
  './reset-password.html',
  './offline.html',
  './src/offline.js',
  './src/limo-life.js',
  './src/limo-motion.css',
  './manifest.json',
  './favicon.svg',
  './logo.svg',
  './icon-192.png'
];
const STATIC_HOSTS = new Set([
  'cdnjs.cloudflare.com',
  'cdn.jsdelivr.net',
  'unpkg.com',
  'esm.sh'
]);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Warm app-shell items concurrently. Each asset has a strict timeout and
    // individual failure is tolerated: a missing optional asset cannot abort
    // installation and leave the browser without the new worker.
    await Promise.all(APP_SHELL.map(async path => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      try {
        const request = new Request(path, { cache: 'reload', signal: controller.signal });
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
      } catch (_) {
        // Runtime fetch handling will request it again when the user needs it.
      } finally {
        clearTimeout(timeout);
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key =>
        (key.startsWith('limo-chat-') && key !== CACHE_NAME) ||
        (key.startsWith('limo-static-') && key !== STATIC_CACHE)
      )
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (url.origin !== self.location.origin) {
    if (!STATIC_HOSTS.has(url.hostname)) return;
    event.respondWith((async () => {
      const cache = await caches.open(STATIC_CACHE);
      const cached = await cache.match(request);
      // First byte for cached CDN resources comes from local cache. Avoid a
      // background refresh on every reload and duplicate downloads.
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch (_) {
        return new Response('وابستگی برنامه در دسترس نیست؛ اتصال اینترنت را بررسی کن.', { status: 503 });
      }
    })());
    return;
  }

  const isNavigation = request.mode === 'navigate';
  const isCode = /\/(index\.html|offline\.html|manifest\.json|sw\.js|offline\.js|limo-core\.js|limo-motion\.css|limo-v2\.js|limo-v2-14\.js|limo-app-center\.js|limo-v2-17-5\.js|limo-locale\.js|limo-logger\.js|limo-admin-logs\.js|limo-life\.js)$/.test(url.pathname);
  const isVersionedModule = isCode && /\.js$/.test(url.pathname) && url.searchParams.has('build');

  if (isNavigation) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = (await cache.match(request)) || (await cache.match('./index.html'));
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch (_) {
        return new Response('اتصال اینترنت برقرار نیست؛ صفحه ذخیره‌شده در دسترس نیست.', { status: 503 });
      }
    })());
    return;
  }

  if (isVersionedModule) {
    event.respondWith((async () => {
      const cache = await caches.open(MODULE_CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch (_) {
        const stale = await cache.match(request, { ignoreSearch: true });
        return stale || new Response('نسخهٔ فعلی فایل در دسترس نیست؛ فایل ذخیره‌شدهٔ قبلی بارگذاری شد.', {
          status: stale ? 200 : 503,
          headers: { 'Content-Type': 'text/javascript; charset=utf-8' }
        });
      }
    })());
    return;
  }

  if (isCode) {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }
        return response;
      } catch (_) {
        return (await caches.match(request, { ignoreSearch: true })) ||
          (await caches.match('./index.html')) ||
          new Response('Offline', { status: 503 });
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    } catch (_) {
      return new Response('Offline', { status: 503 });
    }
  })());
});

self.addEventListener('sync', event => {
  if (event.tag !== 'limo-outbox') return;
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clients) client.postMessage({ type: 'LIMO_OUTBOX_SYNC' });
  })());
});

self.addEventListener('push', event => event.waitUntil((async () => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (_) {
    data = { body: event.data?.text?.() || 'پیام جدید دریافت شد' };
  }
  await self.registration.showNotification(String(data.title || 'Limo Chat').slice(0, 80), {
    body: String(data.body || 'پیام جدید دریافت شد').slice(0, 180),
    icon: data.icon || './icon-192.png',
    badge: './icon-192.png',
    tag: String(data.tag || 'limo-push'),
    renotify: false,
    data: { url: data.url || './' }
  });
})()));

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    let target;
    try {
      target = new URL(event.notification.data?.url || './', self.location.origin);
    } catch (_) {
      target = new URL('./', self.location.origin);
    }
    if (target.origin !== self.location.origin) target = new URL('./', self.location.origin);
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clients) {
      if (new URL(client.url).origin !== self.location.origin) continue;
      try { await client.navigate(target.href); } catch (_) {}
      return client.focus();
    }
    return self.clients.openWindow(target.href);
  })());
});
