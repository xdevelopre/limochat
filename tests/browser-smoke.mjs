import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const baseURL = process.env.LIMO_TEST_URL || 'https://xdevelopre.github.io/limochat/';
const artifactDir = path.resolve('browser-test-artifacts');
const expectedRelease = '2.24.1';
fs.mkdirSync(artifactDir, { recursive: true });

const scenarios = [
  { name: 'desktop-chromium', viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
  { name: 'android-mobile-chromium', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
];

const browser = await chromium.launch({ headless: true });
const summary = [];
let failures = 0;

try {
  for (const scenario of scenarios) {
    const context = await browser.newContext({
      viewport: scenario.viewport,
      deviceScaleFactor: scenario.isMobile ? 2 : 1,
      isMobile: scenario.isMobile,
      hasTouch: scenario.hasTouch,
      serviceWorkers: 'allow'
    });
    const page = await context.newPage();
    const pageErrors = [];
    const pageConsoleMessages = [];
    const failedLocalRequests = [];
    const badLocalResponses = [];
    const authRequests = [];
    const origin = new URL(baseURL).origin;

    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('console', message => { if (/service.?worker|integrity|cache|limo/i.test(message.text())) pageConsoleMessages.push(message.type() + ': ' + message.text()); });
    context.on('serviceworker', worker => worker.on('console', message => { pageConsoleMessages.push('service-worker ' + message.type() + ': ' + message.text()); }));
    page.on('requestfailed', request => {
      if (new URL(request.url()).origin === origin) {
        failedLocalRequests.push({ url: request.url(), error: request.failure()?.errorText || 'request failed' });
      }
    });
    page.on('response', response => {
      if (new URL(response.url()).origin === origin && response.status() >= 400) {
        badLocalResponses.push({ status: response.status(), url: response.url() });
      }
    });
    page.on('request', request => {
      if (/\/auth\/v1\/token(?:\?|$)/.test(request.url())) authRequests.push(request.url());
    });

    const record = { scenario: scenario.name, checks: [], errors: {} };
    const check = (name, ok, detail = '') => {
      record.checks.push({ name, ok, detail });
      if (!ok) {
        failures++;
        console.error(`FAIL [${scenario.name}] ${name}${detail ? ': ' + detail : ''}`);
      } else {
        console.log(`PASS [${scenario.name}] ${name}`);
      }
    };

    try {
      let response = null;
      let publishedVersion = '';
      const releaseDeadline = Date.now() + 180000;
      do {
        response = await page.goto(baseURL, { waitUntil: 'domcontentloaded', timeout: 60000 });
        publishedVersion = await page.locator('meta[name="limo-version"]').getAttribute('content').catch(() => '');
        if (publishedVersion === expectedRelease) break;
        await page.waitForTimeout(5000);
      } while (Date.now() < releaseDeadline);
      check('GitHub Pages responds with HTTP 200', !!response && response.status() === 200, response ? String(response.status()) : 'no navigation response');
      check('GitHub Pages has deployed the release under test', publishedVersion === expectedRelease, publishedVersion || 'release meta missing');
      if (publishedVersion !== expectedRelease) throw new Error('Expected release ' + expectedRelease + ', but Pages still serves ' + (publishedVersion || 'unknown'));

      await page.waitForFunction(() => window.__limoBootReady === true, null, { timeout: 40000 }).catch(() => {});
      const welcomeReached = await page.waitForFunction(
        () => document.querySelector('#screen-welcome')?.classList.contains('active') === true,
        null,
        { timeout: 12000 }
      ).then(() => true).catch(() => false);
      const boot = await page.evaluate(() => ({
        ready: window.__limoBootReady === true,
        core: !!window.LimoCore,
        auth: !!window.LimoCore?.supabase?.auth,
        version: document.querySelector('meta[name="limo-version"]')?.content || '',
        welcomeActive: !!document.querySelector('#screen-welcome.active'),
        splashActive: !!document.querySelector('#screen-splash.active'),
        assistantActionCount: Array.isArray(window.LimoAssistantActions?.supportedActions) ? window.LimoAssistantActions.supportedActions.length : 0,
        assistantHasAvatarPicker: !!window.LimoAssistantActions?.supportedActions?.includes('open_avatar_picker')
      }));
      check('application core and Supabase Auth finish booting', boot.ready && boot.core && boot.auth, JSON.stringify(boot));
      check('welcome screen is reachable after startup', welcomeReached && boot.welcomeActive, JSON.stringify({...boot,welcomeReached}));
      check('release meta is present', boot.version === expectedRelease, boot.version);
      const verifiedWorker = await page.evaluate(async () => {
        const integrityResponse = await fetch('./release-integrity.json', { cache:'no-store' }).catch(() => null);
        const integrity = integrityResponse?.ok ? await integrityResponse.json().catch(() => null) : null;
        const integrityMismatches = [];
        if (integrity?.files && crypto?.subtle) {
          for (const [asset, expected] of Object.entries(integrity.files)) {
            const url = asset === './' ? './index.html' : asset;
            try {
              const response = await fetch(url, { cache:'no-store' });
              if (!response.ok) { integrityMismatches.push({asset,status:response.status}); continue; }
              const digest = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
              const actual = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2,'0')).join('');
              if (actual !== expected) integrityMismatches.push({asset,expected,actual});
            } catch (error) { integrityMismatches.push({asset,error:error?.message||String(error)}); }
          }
        }
        let registrationError = '';
        try {
          await navigator.serviceWorker.register('./sw.js', { updateViaCache:'none' });
        } catch (error) {
          registrationError = error?.message || String(error);
        }
        const registrationBefore = await navigator.serviceWorker.getRegistration().catch(() => null);
        const registration = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise(resolve => setTimeout(() => resolve(null), 90000))
        ]);
        const reg = registration || await navigator.serviceWorker.getRegistration().catch(() => null);
        const keys = await caches.keys();
        const releaseCacheName = 'limo-chat-v2.24.1-offline-first-r1';
        const appCache = await caches.open(releaseCacheName);
        const integrityCacheResponse = await appCache.match(new URL('./release-integrity.json', location.href).href);
        const cachedIntegrity = integrityCacheResponse ? await integrityCacheResponse.json().catch(() => null) : null;
        const sdkCache = await caches.open('limo-static-v1');
        const sdkUrls = [
          'https://limo-ai-cloudflare.limochat-ai.workers.dev/sdk/@supabase/supabase-js@2.120.0',
          'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0',
          'https://unpkg.com/@supabase/supabase-js@2.120.0'
        ];
        const sdkCached = (await Promise.all(sdkUrls.map(async url => !!(await sdkCache.match(url))))).some(Boolean);
        const moduleCache = await caches.open('limo-modules-v1');
        const core = await moduleCache.match(new URL('./src/limo-core.js?build=22401-offline-first-r1', location.href).href);
        const voice = await moduleCache.match(new URL('./src/limo-persian-tts.js?build=22401-offline-first-r1', location.href).href);
        const worker = await moduleCache.match(new URL('./src/limo-persian-tts-worker.js?build=22401-offline-first-r1', location.href).href);
        return {
          active: reg?.active?.state === 'activated',
          controller: !!navigator.serviceWorker.controller,
          registrationError,
          registrationSupported:'serviceWorker' in navigator,
          registrationScope: reg?.scope || registrationBefore?.scope || '',
          activeState:reg?.active?.state||'none',
          installingState:reg?.installing?.state||'none',
          waitingState:reg?.waiting?.state||'none',
          scriptURL:reg?.installing?.scriptURL||reg?.active?.scriptURL||'',
          appShellCache: keys.includes(releaseCacheName),
          integrityBuild: cachedIntegrity?.buildId || '',
          integrityEntries: Object.keys(cachedIntegrity?.files || {}).length,
          core: !!core, voice: !!voice, worker: !!worker,
          networkIntegrityEntries:Object.keys(integrity?.files||{}).length,
          integrityMismatches
        };
      });
      check('2.24.1 deployed app assets match the release SHA-256 manifest',
        verifiedWorker.networkIntegrityEntries >= 21 && verifiedWorker.integrityMismatches.length === 0,
        JSON.stringify({entries:verifiedWorker.networkIntegrityEntries,mismatches:verifiedWorker.integrityMismatches}));
      check('2.24.1 service worker activates with the core and local voice modules cached',
        verifiedWorker.active && verifiedWorker.appShellCache &&
        verifiedWorker.integrityBuild === '22401-offline-first-r1' &&
        verifiedWorker.integrityEntries >= 21 && verifiedWorker.core && verifiedWorker.voice && verifiedWorker.worker,
        JSON.stringify({...verifiedWorker,workerConsole:pageConsoleMessages}));
      check('2.24.1 Supabase SDK is stored locally for offline startup', verifiedWorker.sdkCached, JSON.stringify(verifiedWorker));
      check('Limo AI action router is available after the app core boots', boot.assistantActionCount >= 25, String(boot.assistantActionCount));
      check('Limo AI exposes the profile photo picker action', boot.assistantHasAvatarPicker, String(boot.assistantHasAvatarPicker));
      const actionGuards = await page.evaluate(async () => {
        const registry = window.LimoAssistantActions;
        let unknownRejected = false;
        let unauthenticatedReadRejected = false;
        try { await registry?.run('not_in_allowlist', {}); }
        catch (error) { unknownRejected = /فهرست مجاز/.test(String(error?.message || error)); }
        try { await registry?.run('get_my_settings', {}); }
        catch (error) { unauthenticatedReadRejected = /ابتدا وارد حساب/.test(String(error?.message || error)); }
        return { unknownRejected, unauthenticatedReadRejected };
      });
      check('AI action router rejects unknown operations and unauthenticated private-data reads',
        actionGuards.unknownRejected && actionGuards.unauthenticatedReadRejected, JSON.stringify(actionGuards));


      const appWidth = await page.locator('#app').evaluate(el => Math.round(el.getBoundingClientRect().width));
      check('app canvas fits the tested viewport', appWidth <= scenario.viewport.width + 1, `app width ${appWidth}, viewport ${scenario.viewport.width}`);

      const inboxScroll = await page.evaluate(() => {
        const rail = document.getElementById('chat-story-strip');
        const list = document.getElementById('chat-list');
        const wrapper = document.getElementById('inbox-scroll-area');
        const style = wrapper ? getComputedStyle(wrapper) : null;
        return {
          wrapperExists: !!wrapper,
          storyInsideWrapper: !!rail && rail.parentElement === wrapper,
          listInsideWrapper: !!list && list.parentElement === wrapper,
          verticalOverflow: style?.overflowY || '',
          listOwnOverflow: list ? getComputedStyle(list).overflowY : ''
        };
      });
      check('story rail and chat list share the same vertical scrolling surface',
        inboxScroll.wrapperExists && inboxScroll.storyInsideWrapper && inboxScroll.listInsideWrapper &&
        ['auto','scroll'].includes(inboxScroll.verticalOverflow) && inboxScroll.listOwnOverflow === 'visible',
        JSON.stringify(inboxScroll));
      const voiceControl = await page.evaluate(() => {
        const button = document.getElementById('voice-record-button');
        return { exists: !!button, label: button?.getAttribute('aria-label') || '' };
      });
      check('voice composer exposes the tap-to-toggle and hold-to-send recording control',
        voiceControl.exists && voiceControl.label.includes('لمس برای شروع یا پایان ویس'),
        JSON.stringify(voiceControl));


      if (boot.ready && boot.core) {
        const backend = await page.evaluate(async () => {
          const client = window.LimoCore?.supabase;
          if (!client?.supabaseUrl || !client?.supabaseKey) return { error: 'Supabase client metadata missing' };
          // Match supabase-js default public-key headers; the browser smoke test
          // deliberately does not use or request a real user's access token.
          const headers = {
            apikey: client.supabaseKey,
            Authorization: 'Bearer ' + client.supabaseKey
          };
          const request = async path => {
            const response = await fetch(client.supabaseUrl + path, {
              method: 'GET', headers, cache: 'no-store', signal: AbortSignal.timeout(10000)
            });
            return { status: response.status, body: (await response.text()).slice(0, 220) };
          };
          try {
            const [auth, rest] = await Promise.all([
              request('/auth/v1/health'),
              request('/rest/v1/')
            ]);
            return { authStatus: auth.status, restStatus: rest.status, restBody: rest.body };
          } catch (error) {
            return { error: error?.message || String(error) };
          }
        });
        check('Supabase Auth endpoint is reachable from the browser', backend.authStatus === 200, JSON.stringify(backend));
        // Supabase intentionally restricts the OpenAPI root to secret API keys.
        // A 401 with this explicit message is an expected access-control response,
        // not a transport failure; authenticated table reads are covered by DB logs.
        check('Supabase PostgREST gateway is reachable and its OpenAPI root remains restricted',
          backend.restStatus === 401 && backend.restBody.includes('Secret API key required'), JSON.stringify(backend));

        const adsMarkup = await page.evaluate(() => {
          const carousel = document.getElementById('limo-apps-ad-carousel');
          const catalog = document.getElementById('apps-catalog');
          return {
            exists: !!carousel,
            positionedBeforeIcons: !!carousel && !!catalog &&
              !!(carousel.compareDocumentPosition(catalog) & Node.DOCUMENT_POSITION_FOLLOWING),
            rendererReady: typeof window.LimoAppsAds?.refresh === 'function'
          };
        });
        check('primary Apps tab includes the ad carousel above the app icons', adsMarkup.exists && adsMarkup.positionedBeforeIcons, JSON.stringify(adsMarkup));
        check('primary Apps advertisement renderer script is loaded', adsMarkup.rendererReady, JSON.stringify(adsMarkup));
        if (adsMarkup.rendererReady && adsMarkup.exists) {
          const adAccess = await page.evaluate(async () => {
            const {data}=await window.LimoCore.supabase.auth.getSession();
            return {authenticated:!!data?.session};
          });
          const loadedAds = await page.evaluate(async () => {
            await window.LimoAppsAds.refresh();
            const carousel = document.getElementById('limo-apps-ad-carousel');
            return {
              visible: !!carousel && !carousel.hidden,
              count: carousel?.querySelectorAll('.limo-apps-ad-slide').length || 0
            };
          });
          if (loadedAds.count > 0) {
            await page.waitForFunction(() => {
              const image = document.querySelector('#limo-apps-ad-carousel .limo-apps-ad-slide img');
              return !!image && image.complete;
            }, null, { timeout: 20000 }).catch(() => {});
            const loadedImage = await page.evaluate(() => {
              const image = document.querySelector('#limo-apps-ad-carousel .limo-apps-ad-slide img');
              return { complete: !!image?.complete, width: image?.naturalWidth || 0, height: image?.naturalHeight || 0 };
            });
            check('active scheduled Supabase ads are loaded into the primary Apps carousel', loadedAds.visible, JSON.stringify(loadedAds));
            check('public App Ads Storage image loads successfully', loadedImage.complete && loadedImage.width > 0 && loadedImage.height > 0, JSON.stringify(loadedImage));
          } else {
            check('Apps advertisement carousel handles an empty or unauthenticated result without breaking the app',
              !loadedAds.visible && (!adAccess.authenticated || loadedAds.count === 0),
              JSON.stringify({adAccess,loadedAds}));
          }
        }

        const modulesResult = await page.evaluate(async () => {
          const groups = [
            { feature: 'appcenter', globals: ['LimoV214', 'LimoV2175', 'LimoAppCenter'] },
            { feature: 'locale', globals: ['LimoLocale'] },
            { feature: 'life', globals: ['LimoLife'] }
          ];
          const results = [];
          for (const group of groups) {
            const started = performance.now();
            try {
              await window.ensureLimoV2(group.feature);
              for (const globalName of group.globals) {
                results.push({
                  feature: group.feature,
                  globalName,
                  loaded: !!window[globalName],
                  elapsedMs: Math.round(performance.now() - started)
                });
              }
            } catch (error) {
              for (const globalName of group.globals) {
                results.push({ feature: group.feature, globalName, loaded: false, error: error?.message || String(error) });
              }
            }
          }
          return results;
        });
        for (const moduleResult of modulesResult) {
          check('feature module ' + moduleResult.globalName + ' loads through ' + moduleResult.feature,
            moduleResult.loaded === true, JSON.stringify(moduleResult));
          if (typeof moduleResult.elapsedMs === 'number') {
            check('feature module ' + moduleResult.globalName + ' loads before timeout',
              moduleResult.elapsedMs < 18000, moduleResult.elapsedMs + 'ms');
          }
        }
      }

      // Reboot the installed PWA with the network disabled. The shell, core and
      // Supabase UMD SDK must all be available from their verified local caches.
      await context.setOffline(true);
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 45000 }).catch(error => {
        console.warn('Offline navigation fallback:', error?.message || String(error));
      });
      const offlineReady = await page.waitForFunction(
        () => window.__limoBootReady === true && !!window.LimoCore?.supabase?.auth,
        null,
        { timeout: 40000 }
      ).then(() => true).catch(() => false);
      const offlineBoot = await page.evaluate(() => ({
        ready: window.__limoBootReady === true,
        core: !!window.LimoCore,
        auth: !!window.LimoCore?.supabase?.auth,
        welcome: !!document.querySelector('#screen-welcome.active'),
        splash: !!document.querySelector('#screen-splash.active'),
        controller: !!navigator.serviceWorker?.controller
      }));
      check('2.24.1 installed app starts without an internet connection', offlineReady && offlineBoot.ready && offlineBoot.core && offlineBoot.auth && offlineBoot.controller,
        JSON.stringify(offlineBoot));
      await page.evaluate(() => {
        window.__limoReconnectProbe = 'alive';
        window.__limoReconnectWake = false;
        window.addEventListener('limo:online', () => { window.__limoReconnectWake = true; }, { once: true });
      });
      await context.setOffline(false);
      const reconnectWake = await page.waitForFunction(() => window.__limoReconnectWake === true, null, { timeout: 12000 })
        .then(() => true).catch(() => false);
      const reconnectState = await page.evaluate(() => ({
        probe: window.__limoReconnectProbe,
        core: !!window.LimoCore,
        ready: window.__limoBootReady === true
      }));
      check('2.24.1 internet restoration wakes synchronization without reloading the app',
        reconnectWake && reconnectState.probe === 'alive' && reconnectState.core && reconnectState.ready,
        JSON.stringify({reconnectWake,reconnectState}));

      await page.screenshot({ path: path.join(artifactDir, `${scenario.name}-startup.png`), fullPage: true }).catch(() => {});
      await page.locator('#welcome-login').click({ timeout: 15000 });
      await page.waitForFunction(() => document.querySelector('#screen-auth')?.classList.contains('active'), null, { timeout: 10000 });
      check('welcome login action opens the authentication screen', await page.locator('#screen-auth').evaluate(el => el.classList.contains('active')));
      const authHistory = await page.evaluate(() => ({
        length: history.length,
        state: history.state,
        wrapped: String(window.navigateTo || '').includes('copyState')
      }));
      check('authentication navigation is recorded in the in-app browser history',
        !!authHistory.state?.__limoNav && authHistory.state.screen === 'auth' && authHistory.wrapped,
        JSON.stringify(authHistory));
      await page.evaluate(() => history.back());
      const returnedToWelcome = await page.waitForFunction(
        () => document.querySelector('#screen-welcome')?.classList.contains('active') === true,
        null,
        { timeout: 5000 }
      ).then(() => true).catch(() => false);
      check('browser Back returns from authentication to the previous welcome screen without leaving the app', returnedToWelcome);
      if (returnedToWelcome) {
        await page.locator('#welcome-login').click({ timeout: 10000 });
        await page.waitForFunction(() => document.querySelector('#screen-auth')?.classList.contains('active'), null, { timeout: 10000 });
      } else {
        await page.goto(baseURL, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await page.waitForFunction(() => window.__limoBootReady === true && document.querySelector('#screen-welcome.active'), null, { timeout: 40000 });
        await page.locator('#welcome-login').click({ timeout: 10000 });
        await page.waitForFunction(() => document.querySelector('#screen-auth')?.classList.contains('active'), null, { timeout: 10000 });
      }

      await page.evaluate(() => {
        const username = document.getElementById('auth-username');
        const password = document.getElementById('auth-password');
        if (!username || !password || typeof window.handleAuth !== 'function') throw new Error('Auth controls are unavailable.');
        username.value = 'x';
        password.value = 'valid-pass-123';
        window.handleAuth();
      });
      await page.waitForFunction(() => {
        const toast = document.querySelector('#toast');
        return !!toast && toast.classList.contains('show');
      }, null, { timeout: 5000 }).catch(() => {});
      const validationToast = await page.locator('#toast').textContent().catch(() => '');
      check('invalid username is rejected client-side with a visible message', /آیدی|username|3|۳/.test(validationToast || ''), validationToast || 'toast not found');
      check('invalid credentials never trigger an Auth network request', authRequests.length === 0, JSON.stringify(authRequests));

      await page.locator('#auth-switch-text').click();
      const registerTitle = await page.locator('#auth-title').textContent();
      check('login/register switch changes to registration mode', /ساخت حساب|Register|Sign up/i.test(registerTitle || ''), registerTitle || '');
      const registrationControls = await page.evaluate(() => ({
        phoneFieldHidden: document.getElementById('auth-phone-field')?.hidden === true,
        googleHidden: document.getElementById('google-auth-button')?.hidden === true,
        otpStepInitiallyHidden: document.getElementById('auth-bale-otp-step')?.hidden === true,
        phoneInputType: document.getElementById('auth-phone')?.type || '',
        verifyButtonDisabled: document.getElementById('auth-bale-verify')?.disabled === true,
        resendButtonHidden: document.getElementById('auth-bale-resend')?.hidden === true,
        handlersReady: typeof window.verifyLimoBalePhoneCode === 'function' && typeof window.copyLimoBaleConnectCode === 'function' && typeof window.requestNewLimoBalePhoneCode === 'function'
      }));
      check('registration no longer requires a phone number or Bale bot token',registrationControls.phoneFieldHidden&&registrationControls.googleHidden&&registrationControls.otpStepInitiallyHidden,JSON.stringify(registrationControls));
      check('registration exposes a direct account-creation action',/ساخت حساب|Create account/i.test(await page.locator('#auth-submit').textContent()||''),JSON.stringify(registrationControls));
      await page.locator('#auth-switch-text').click();
      const loginTitle = await page.locator('#auth-title').textContent();
      const loginControls = await page.evaluate(() => ({
        phoneFieldHidden: document.getElementById('auth-phone-field')?.hidden === true,
        googleVisible: document.getElementById('google-auth-button')?.hidden === false
      }));
      check('registration switch can return to login mode', /ورود|Login|Sign in/i.test(loginTitle || ''), loginTitle || '');
      check('existing-account login keeps the old fields and Google sign-in',loginControls.phoneFieldHidden&&loginControls.googleVisible,JSON.stringify(loginControls));

      await page.screenshot({ path: path.join(artifactDir, `${scenario.name}-auth.png`), fullPage: true }).catch(() => {});

      record.errors = { pageErrors, failedLocalRequests, badLocalResponses, authRequestCount: authRequests.length };
      check('no uncaught JavaScript exceptions during smoke flow', pageErrors.length === 0, JSON.stringify(pageErrors));
      check('no same-origin asset requests fail', failedLocalRequests.length === 0, JSON.stringify(failedLocalRequests));
      check('no same-origin HTTP errors occur', badLocalResponses.length === 0, JSON.stringify(badLocalResponses));
    } catch (error) {
      failures++;
      record.fatal = error.stack || error.message;
      console.error(`FATAL [${scenario.name}]`, record.fatal);
      await page.screenshot({ path: path.join(artifactDir, `${scenario.name}-failure.png`), fullPage: true }).catch(() => {});
    } finally {
      summary.push(record);
      await context.close();
    }
  }
} finally {
  await browser.close();
  fs.writeFileSync(path.join(artifactDir, 'summary.json'), JSON.stringify({ baseURL, failures, summary }, null, 2));
}

console.log(`Limo Chat browser smoke tests: ${failures === 0 ? 'PASS' : 'FAIL'}; ${failures} failed checks.`);
if (failures) process.exit(1);
