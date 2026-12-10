const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: '.',
  testMatch: 'limo-ai-browser-smoke.spec.cjs',
  timeout: 15 * 60 * 1000,
  retries: 0,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:5500',
    browserName: 'chromium',
    headless: true,
    serviceWorkers: 'block'
  },
  webServer: {
    cwd: '..',
    command: 'python3 -m http.server 5500 --bind 127.0.0.1',
    url: 'http://127.0.0.1:5500/index.html',
    reuseExistingServer: !process.env.CI,
    timeout: 30000
  }
});
