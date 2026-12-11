// Limo Chat 2.24.1: verified assistant orb, SVG launcher and persistent TTS cache.
// Regression suite aligns current release IDs and theme tokens.
// Final 2.24.1 regression includes deferred voice return and microphone recovery.
// Voice defer/return path preserves an enabled mic without reopening the modal.
// register() checks and installs the worker; do not call update() before its script URL is established.
const RELEASE_BUILD_ID = '22401-offline-first-r1';
const RELEASE_INTEGRITY_SHA256 = '8e27aad0b100f756d3a8fb66337b8281440d3299f2438015711b734b54ff2775';
const CACHE_NAME = 'limo-chat-v2.24.1-national-network-r2';
const STATIC_CACHE = 'limo-static-v1';
const MODULE_CACHE = 'limo-modules-v1';
const CORE_ENTRY = './src/limo-core.js?build=22401-offline-first-r1';
const VOICE_ENTRY = './src/limo-persian-tts.js?build=22401-offline-first-r1';
const VOICE_WORKER_ENTRY = './src/limo-persian-tts-worker.js?build=22401-offline-first-r1';
const RELEASE_INTEGRITY_ENTRY = './release-integrity.json';
const SUPABASE_SDK_URLS = [
  'https://limo-ai-cloudflare.limochat-ai.workers.dev/sdk/@supabase/supabase-js@2.120.0',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0',
  'https://unpkg.com/@supabase/supabase-js@2.120.0'
];

async function sha256Hex(buffer) {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}
const CORE_URL = new URL(CORE_ENTRY, self.registration.scope).href;
const INDEX_URL = new URL('./index.html', self.registration.scope).href;
const APP_SHELL = [
  './',
  './index.html',
  './admin.html',
  './reset-password.html',
  './offline.html',
  './src/offline.js',
  ...SUPABASE_SDK_URLS,
  './src/limo-app-ads.js?build=22209-apps-tab-ads',
  './src/limo-app-ads.css?build=22210-apps-ads-16-9',
  CORE_ENTRY,
  VOICE_ENTRY,
  VOICE_WORKER_ENTRY,
  RELEASE_INTEGRITY_ENTRY,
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
  'fastly.jsdelivr.net',
  'unpkg.com',
  'esm.sh',
  'limo-ai-cloudflare.limochat-ai.workers.dev'
]);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const appCache = await caches.open(CACHE_NAME);
    const moduleCache = await caches.open(MODULE_CACHE);
    const integrityUrl = new URL(RELEASE_INTEGRITY_ENTRY, self.registration.scope).href;
    const integrityResponse = await fetch(new Request(integrityUrl, { cache: 'reload' }));
    if (!integrityResponse.ok) throw new Error('Release integrity manifest could not be downloaded.');
    const integrityBytes = await integrityResponse.clone().arrayBuffer();
    if (await sha256Hex(integrityBytes) !== RELEASE_INTEGRITY_SHA256) {
      throw new Error('Release integrity manifest SHA-256 mismatch; the previous app version remains active.');
    }
    const integrity = await integrityResponse.clone().json();
    if (integrity?.buildId !== RELEASE_BUILD_ID || !integrity.files) throw new Error('Release integrity manifest belongs to a different build.');

    await Promise.all(APP_SHELL.map(async path => {
      const absoluteUrl = new URL(path, self.registration.scope).href;
      const isVersionedJs = absoluteUrl.includes('.js?build=');
      const targetCache = absoluteUrl.origin !== self.location.origin
        ? await caches.open(STATIC_CACHE)
        : (isVersionedJs ? moduleCache : appCache);
      const request = new Request(absoluteUrl);
      const expectedHash = integrity.files[path] || null;
      if (path === RELEASE_INTEGRITY_ENTRY) { await appCache.put(request, integrityResponse.clone()); return; }

      let cached = await targetCache.match(request);
      if (!cached) cached = await caches.match(request);
      if (cached) {
        if (expectedHash) {
          const cachedHash = await sha256Hex(await cached.clone().arrayBuffer());
          if (cachedHash !== expectedHash) { await targetCache.delete(request); cached = null; }
        }
        if (cached) {
          if (!(await targetCache.match(request))) await targetCache.put(request, cached.clone());
          return;
        }
      }

      const controller = new AbortController();
      // GitHub Pages and slower mobile networks can take longer than a few seconds.
      // Give every integrity-pinned asset enough time; optional shell assets get a
      // shorter but still mobile-safe timeout. Critical failures still abort install.
      const timeoutMs = expectedHash ? 45000 : 15000;
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const networkRequest = new Request(absoluteUrl, { cache: 'reload', signal: controller.signal });
        const response = await fetch(networkRequest);
        if (!response.ok) throw new Error('HTTP ' + response.status + ' while caching ' + path);
        if (expectedHash) {
          const actualHash = await sha256Hex(await response.clone().arrayBuffer());
          if (actualHash !== expectedHash) throw new Error('SHA-256 mismatch for ' + path);
        }
        await targetCache.put(networkRequest, response.clone());
      } catch (error) {
        if (expectedHash || path === CORE_ENTRY || path === VOICE_ENTRY || path === VOICE_WORKER_ENTRY || path === './index.html' || path === './' || path === RELEASE_INTEGRITY_ENTRY) throw error;
      } finally { clearTimeout(timeout); }
    }));

    const sdkCache = await caches.open(STATIC_CACHE);
    const sdkCopies = await Promise.all(SUPABASE_SDK_URLS.map(url => sdkCache.match(url)));
    if (!sdkCopies.some(Boolean)) throw new Error('No offline Supabase SDK copy could be cached; keeping the previous worker active.');

    const [cachedIndex, cachedCore, cachedVoice, cachedVoiceWorker] = await Promise.all([
      appCache.match(INDEX_URL),
      moduleCache.match(CORE_URL),
      moduleCache.match(new URL(VOICE_ENTRY, self.registration.scope).href),
      moduleCache.match(new URL(VOICE_WORKER_ENTRY, self.registration.scope).href)
    ]);
    if (!cachedIndex || !cachedCore || !cachedVoice || !cachedVoiceWorker) {
      await caches.delete(CACHE_NAME);
      throw new Error('Critical Limo app shell files could not be cached or voice files verified; keeping the previous worker active.');
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const previousAppCaches = keys.filter(key => key.startsWith('limo-chat-v') && key !== CACHE_NAME);
    // Keep the two previous app-shell releases for rollback/offline recovery.
    // User data in IndexedDB/localStorage and the separate model cache are untouched.
    const staleAppCaches = previousAppCaches.slice(0, Math.max(0, previousAppCaches.length - 2));
    await Promise.all(staleAppCaches.map(key => caches.delete(key)));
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
  const isCode = /\/(index\.html|offline\.html|manifest\.json|release-integrity\.json|sw\.js|offline\.js|limo-core\.js|limo-persian-tts\.js|limo-persian-tts-worker\.js|limo-motion\.css|limo-v2\.js|limo-v2-14\.js|limo-app-center\.js|limo-v2-17-5\.js|limo-locale\.js|limo-logger\.js|limo-admin-logs\.js|limo-app-ads\.js|limo-app-ads\.css|limo-life\.js|limo-life-dashboard\.js|limo-life-dashboard\.css)$/.test(url.pathname);
  const isVersionedModule = isCode && /\.js$/.test(url.pathname) && url.searchParams.has('build');

  if (isNavigation) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = (await cache.match(request)) || (await cache.match(INDEX_URL));
      // Network-first HTML keeps the app version current; verified shell is the offline fallback.
      try {
        const response = await fetch(request, { cache: 'no-cache' });
        if (response.ok) { await cache.put(INDEX_URL, response.clone()); return response; }
        return cached || response;
      } catch (_) {
        return cached || new Response('اتصال اینترنت برقرار نیست؛ صفحه ذخیره‌شده در دسترس نیست.', { status: 503 });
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
