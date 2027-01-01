import { defineConfig } from '@playwright/test';
import { ORIGIN } from './lib/site.js';

export default defineConfig({
  testMatch: 'browser.spec.js',
  timeout: 30_000,
  // One browser for the three tests: starting more of them takes longer than the tests do
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    browserName: 'chromium',
    // Not the live site: browser.spec.js answers every request from the built files
    baseURL: ORIGIN,
  },
});
