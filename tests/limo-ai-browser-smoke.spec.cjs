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
