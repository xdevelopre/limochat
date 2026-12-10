const { test, expect } = require('@playwright/test');

test('Limo Chat boots in Chromium and exposes the guarded AI action registry', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#app')).toBeVisible();

  await expect.poll(
    () => page.evaluate(() => Array.isArray(window.LimoAssistantActions?.supportedActions)),
    { timeout: 30000, message: 'Core module did not expose the AI action router' }
  ).toBe(true);

  const result = await page.evaluate(async () => {
    const actions = window.LimoAssistantActions;
    let unknownActionRejected = false;
    let unauthenticatedReadRejected = false;

    try {
      await actions.run('not_in_allowlist', {});
    } catch (error) {
      unknownActionRejected = /فهرست مجاز/.test(String(error?.message || error));
    }

    try {
      await actions.run('get_my_settings', {});
    } catch (error) {
      unauthenticatedReadRejected = /ابتدا وارد حساب/.test(String(error?.message || error));
    }

    return {
      actionCount: actions.supportedActions.length,
      hasThemeAction: actions.supportedActions.includes('set_theme'),
      hasMessageSearch: actions.supportedActions.includes('search_messages'),
      hasPrivateChatRead: actions.supportedActions.includes('read_current_chat'),
      hasAvatarPicker: actions.supportedActions.includes('open_avatar_picker'),
      persianLanguageAction: actions.infer('لطفاً زبان برنامه را فارسی کن'),
      darkThemeAction: actions.infer('حالت تاریک را فعال کن'),
      accentAction: actions.infer('رنگ اصلی را بنفش کن'),
      directionAction: actions.infer('جهت نمایش را چپ به راست کن'),
      persianScaleAction: actions.infer('اندازه متن را ۱۲۰ درصد کن'),
      unknownActionRejected,
      unauthenticatedReadRejected
    };
  });

  expect(result.actionCount).toBeGreaterThanOrEqual(20);
  expect(result.hasThemeAction).toBe(true);
  expect(result.hasMessageSearch).toBe(true);
  expect(result.hasPrivateChatRead).toBe(true);
  expect(result.hasAvatarPicker).toBe(true);
  expect(result.persianLanguageAction).toEqual({action:'set_language',args:{locale:'fa'}});
  expect(result.darkThemeAction).toEqual({action:'set_theme',args:{theme:'carbon'}});
  expect(result.accentAction).toEqual({action:'set_accent_color',args:{color:'#a35cf0'}});
  expect(result.directionAction).toEqual({action:'set_direction',args:{direction:'ltr'}});
  expect(result.persianScaleAction).toEqual({action:'set_text_scale',args:{scale:1.2}});
  expect(result.unknownActionRejected).toBe(true);
  expect(result.unauthenticatedReadRejected).toBe(true);
  expect(pageErrors).toEqual([]);
});

test('AI Edge Function CORS preflight is reachable from the browser', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#app')).toBeVisible();
  const result = await page.evaluate(async () => {
    const client = window.LimoCore?.supabase;
    if (!client?.supabaseUrl || !client?.supabaseKey) return { error: 'Supabase client metadata missing' };
    try {
      const response = await fetch(client.supabaseUrl + '/functions/v1/limo-ai', {
        method: 'OPTIONS',
        headers: { apikey: client.supabaseKey },
        cache: 'no-store'
      });
      return { status: response.status, cors: response.headers.get('access-control-allow-origin') };
    } catch (error) { return { error: error?.message || String(error) }; }
  });
  expect(result.error || '').toBe('');
  expect(result.status).toBe(200);
});

test('AI Edge Function POST reaches the authentication boundary instead of failing at the network layer', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const client = window.LimoCore?.supabase;
    if (!client?.supabaseUrl || !client?.supabaseKey) return { error: 'Supabase client metadata missing' };
    try {
      const response = await fetch(client.supabaseUrl + '/functions/v1/limo-ai', {
        method: 'POST',
        headers: {
          apikey: client.supabaseKey,
          Authorization: 'Bearer deliberately.invalid.browser-smoke-token',
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({ messages: [{ role: 'user', content: 'health check' }], stream: false }),
        cache: 'no-store'
      });
      return { status: response.status, body: (await response.text()).slice(0, 240) };
    } catch (error) { return { error: error?.message || String(error) }; }
  });
  expect(result.error || '').toBe('');
  expect(result.status).toBe(401);
});

test('Cloudflare Limo AI health endpoint is reachable from the browser', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    try {
      const response = await fetch('https://limo-ai-cloudflare.limochat-ai.workers.dev/health', { cache: 'no-store' });
      return { status: response.status };
    } catch (error) { return { error: error?.message || String(error) }; }
  });
  expect(result.error || '').toBe('');
  expect(result.status).toBe(200);
});


for (const device of [
  { name: 'desktop Chromium', viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
  { name: 'Android-mobile Chromium', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
]) {
  test(`Persian voice model downloads, persists and synthesizes audio on ${device.name}`, async ({ browser }) => {
    test.setTimeout(15 * 60 * 1000);
    const context = await browser.newContext({
      viewport: device.viewport,
      deviceScaleFactor: device.isMobile ? 2 : 1,
      isMobile: device.isMobile,
      hasTouch: device.hasTouch,
      serviceWorkers: 'block'
    });
    const page = await context.newPage();
    page.setDefaultTimeout(13 * 60 * 1000);
    page.setDefaultNavigationTimeout(60 * 1000);
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    try {
      const response = await page.goto('/');
      expect(response?.status()).toBe(200);
      await expect(page.locator('#app')).toBeVisible();
      await page.evaluate(async () => {
        window.__limoVoiceProgress = [];
        window.__limoVoice = await import('./src/limo-persian-tts.js?build=22400-limo-voice-stability-r1');
        const unlocker = document.createElement('button');
        unlocker.id = 'limo-voice-test-unlock';
        unlocker.textContent = 'enable audio';
        unlocker.style.cssText = 'position:fixed;top:0;left:0;z-index:99999;opacity:.01';
        unlocker.addEventListener('click', async () => {
          window.__limoVoiceUnlocked = await window.__limoVoice.unlock();
        });
        document.body.appendChild(unlocker);
      });
      await page.locator('#limo-voice-test-unlock').click();
      await expect.poll(() => page.evaluate(() => window.__limoVoiceUnlocked), { timeout: 5000 }).toBe(true);
      const prepared = await page.evaluate(async () => {
        try {
          await window.__limoVoice.prepare({
            onStatus: (text, progress) => window.__limoVoiceProgress.push({ text, progress })
          });
          return { ok: true };
        } catch (error) { return { ok: false, error: error?.message || String(error) }; }
      });
      expect(prepared.ok, prepared.error || 'Voice model preparation failed').toBe(true);
      const cached = await page.evaluate(async () => ({
        complete: await window.__limoVoice.checkCache(),
        progressEvents: window.__limoVoiceProgress.length
      }));
      expect(cached.complete).toBe(true);
      expect(cached.progressEvents).toBeGreaterThan(0);
      const spoken = await page.evaluate(async () => {
        try {
          const result = await window.__limoVoice.speak('سلام، دستیار صوتی لیمو آماده است.');
          return { ok: true, chunks: result?.chunks || 0 };
        } catch (error) { return { ok: false, error: error?.message || String(error) }; }
      });
      expect(spoken.ok, spoken.error || 'Persian audio generation failed').toBe(true);
      expect(spoken.chunks).toBeGreaterThan(0);
      expect(pageErrors).toEqual([]);
    } finally { await context.close(); }
  });
}

