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
      unknownActionRejected,
      unauthenticatedReadRejected
    };
  });

  expect(result.actionCount).toBeGreaterThanOrEqual(20);
  expect(result.hasThemeAction).toBe(true);
  expect(result.hasMessageSearch).toBe(true);
  expect(result.hasPrivateChatRead).toBe(true);
  expect(result.hasAvatarPicker).toBe(true);
  expect(result.unknownActionRejected).toBe(true);
  expect(result.unauthenticatedReadRejected).toBe(true);
  expect(pageErrors).toEqual([]);
});
