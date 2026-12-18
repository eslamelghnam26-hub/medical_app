// Read-only authorization/navigation matrix against the deployed Vercel demo.
//
// This suite never creates, updates, suspends, signs, prescribes, orders, bills,
// or deletes shared Supabase data. It only logs in, inspects `/auth/me`, visits
// permitted and forbidden routes, opens non-mutating dialogs, and logs out.
// Credentials are read from the local review-accounts JSON at runtime and are
// never copied into this repository or printed by the tests.
import { defineConfig, devices } from '@playwright/test'

const baseURL = process.env.VERCEL_BASE_URL ?? 'https://medical-app-sigma-six.vercel.app'

export default defineConfig({
  testDir: './e2e-vercel',
  outputDir: './playwright-results-vercel',
  testMatch: '**/*.pw.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 20_000 },
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report-vercel' }],
  ],
  use: {
    baseURL,
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
})
