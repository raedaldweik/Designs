import { defineConfig } from '@playwright/test';

/**
 * End-to-end tests drive the real UI against the real engine.
 * Start both first:  npm run dev:all   (or `npm run backend` + `npm run dev`)
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 180_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    viewport: { width: 1536, height: 1024 },
    trace: 'off',
    screenshot: 'only-on-failure',
  },
});
