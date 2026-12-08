// @ts-check
const { defineConfig, devices } = require('@playwright/test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

/**
 * macOS 27 blocks access to ~/Library/Application Support/Firefox, which
 * stops Playwright's Firefox from starting ("Could not find profile folder").
 * Giving Firefox its own empty home folder works around it.
 * See https://github.com/microsoft/playwright/issues/42768
 */
const firefoxEnv = process.platform === 'darwin'
  ? { ...process.env, CFFIXED_USER_HOME: fs.mkdtempSync(path.join(os.tmpdir(), 'pw-firefox-home-')) }
  : undefined;

/**
 * End-to-end tests for the tennis tournament app.
 * Run them from this folder with: npx playwright test
 * @see https://playwright.dev/docs/test-configuration
 */
module.exports = defineConfig({
  testDir: './e2e',
  // The tests create real rows in the database (your Neon "dev" branch, from server/.env),
  // so each test uses its own uniquely named players and cleans up after itself.
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  // The database is far away (Neon), so pages can take a few seconds to load data
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
  },

  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'], launchOptions: { env: firefoxEnv } },
    },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],

  // Start the app's server before the tests (or reuse it if `npm run dev` is already running)
  webServer: {
    command: 'npm start',
    cwd: './server',
    url: 'http://localhost:3000/api/health',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
