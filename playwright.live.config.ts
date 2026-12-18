// Disposable live E2E configuration.
//   - Starts the isolated synthetic backend (embedded PostgreSQL on a dedicated
//     port) through `npm --prefix backend run e2e:live-server`.
//   - Starts Vite with an absolute API base URL so the browser talks to the
//     real backend instead of the fixture-only Playwright mocks.
//
// This configuration never touches the shared demo database.
import { defineConfig, devices } from '@playwright/test'

const webPort = 5173
const apiPort = 3101
const webBaseUrl = `http://127.0.0.1:${webPort}`
const apiBaseUrl = `http://127.0.0.1:${apiPort}/api/v1`

export default defineConfig({
  testDir: './e2e-live',
  outputDir: './playwright-results-live',
  testMatch: '**/*.pw.ts',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    baseURL: webBaseUrl,
    trace: 'retain-on-failure',
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
  },
  projects: [{ name: 'chromium-live', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'npm --prefix backend run e2e:live-server',
      url: `${apiBaseUrl}/health`,
      reuseExistingServer: false,
      timeout: 180_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
    {
      command: `npm run dev -- --port ${webPort} --strictPort --host 127.0.0.1`,
      url: webBaseUrl,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { VITE_API_BASE_URL: apiBaseUrl },
    },
  ],
})
