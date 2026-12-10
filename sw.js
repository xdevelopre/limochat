const CACHE_NAME = 'limo-chat-v2.22.33-bale-phone-otp-r3-assistant-persian-r1';
// Release 2.22.33: refresh the existing core cache with Persian assistant speech, privacy and quota UI fixes; latest voice-selection race guard included.
// Browser smoke suite now waits for auth bootstrap and accepts protected ad data only when a session exists.
const STATIC_CACHE = 'limo-static-v1';
const MODULE_CACHE = 'limo-modules-v1';
const CORE_ENTRY = './src/limo-core.js?build=22233-assistant-persian-r1';
const CORE_URL = new URL(CORE_ENTRY, self.registration.scope).href;
const INDEX_URL = new URL('./index.html', self.registration.scope).href;
const APP_SHELL = [
  './',
  './index.html',
  './admin.html',
  './reset-password.html',
  './offline.html',
  './src/offline.js',
  './src/limo-app-ads.js?build=22209-apps-tab-ads',
  './src/limo-app-ads.css?build=22210-apps-ads-16-9',
  CORE_ENTRY,
  './src/limo-persian-tts.js?build=22232-persian-tts',
  './src/limo-persian-tts-worker.js?build=22232-persian-tts',
  './src/limo-logger.js?build=21812-logger',
  './src/limo-v2.js?build=22223-ai-stream-voice-scroll-r1',
  './src/limo-v2-14.js?build=22201-workspace-retry',
  './src/limo-life.js?build=22004-fast-start',
  './src/limo-life-dashboard.js?build=22203-profile-space',
  './src/limo-life-dashboard.css?build=22203-profile-space',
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
    const appCache = await caches.open(CACHE_NAME);
    const moduleCache = await caches.open(MODULE_CACHE);

    // Every path is resolved against registration.scope. Request() does not
    // accept a bare relative URL in a service worker.
    await Promise.all(APP_SHELL.map(async path => {
      const absoluteUrl = new URL(path, self.registration.scope).href;
      const isVersionedJs = absoluteUrl.includes('.js?build=');
      const targetCache = isVersionedJs ? moduleCache : appCache;
      const controller = new AbortController();
      const timeoutMs = absoluteUrl.includes('limo-core.js') || absoluteUrl.includes('limo-v2-14.js') ? 8000 : 3000;
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const request = new Request(absoluteUrl, { cache: 'reload', signal: controller.signal });
        const response = await fetch(request);
        if (response.ok) await targetCache.put(request, response.clone());
      } catch (_) {
        // Optional assets are lazy-loaded later; critical assets are checked below.
      } finally {
        clearTimeout(timeout);
      }
    }));

    // Do not activate a new worker or delete the previous working caches unless
    // both the HTML shell and this release's core module were cached successfully.
    const [cachedIndex, cachedCore] = await Promise.all([
      appCache.match(INDEX_URL),
      moduleCache.match(CORE_URL)
    ]);
    if (!cachedIndex || !cachedCore) {
      await caches.delete(CACHE_NAME);
      throw new Error('Critical Limo app shell files could not be cached; keeping the previous worker active.');
    }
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
  const isCode = /\/(index\.html|offline\.html|manifest\.json|sw\.js|offline\.js|limo-core\.js|limo-motion\.css|limo-v2\.js|limo-v2-14\.js|limo-app-center\.js|limo-v2-17-5\.js|limo-locale\.js|limo-logger\.js|limo-admin-logs\.js|limo-app-ads\.js|limo-app-ads\.css|limo-life\.js|limo-life-dashboard\.js|limo-life-dashboard\.css|limo-persian-tts\.js|limo-persian-tts-worker\.js)$/.test(url.pathname);
  const isVersionedModule = isCode && /\.js$/.test(url.pathname) && url.searchParams.has('build');

  if (isNavigation) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = (await cache.match(request)) || (await cache.match(INDEX_URL));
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
        // Retry URLs add only a transient retry parameter. Prefer the cached
        // asset for this exact build before considering any older module.
        const sameBuildUrl = new URL(request.url);
        sameBuildUrl.searchParams.delete('retry');
        const sameBuild = await cache.match(sameBuildUrl.href);
        const stale = sameBuild || await cache.match(request, { ignoreSearch: true });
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
          (await caches.match(INDEX_URL)) ||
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
