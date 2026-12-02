import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests: real browser → Next.js (production build) → Django → AI service (mock) → PostgreSQL.
 *
 * Servers already running are reused, so locally the usual terminals keep working; anything missing is started from
 * the commands below. The test accounts are reset before every test through a dev-only endpoint
 * (POST /api/v1/dev/e2e/reset), so the tests never touch the demo people. Details: web/README.md.
 *   PLATFORM_PYTHON / AI_PYTHON   python of the backend / AI venvs (default: python on PATH)
 */
const platformPython = process.env.PLATFORM_PYTHON ?? "python";
const aiPython = process.env.AI_PYTHON ?? "python";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1, // the tests share three accounts; one at a time keeps every test's starting state exact
  forbidOnly: !!process.env.CI,
  retries: 0, // a flaky end-to-end test is a bug to fix, not to hide
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"], ["html", { open: "never" }]],
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: `${aiPython} -m uvicorn tutor_ai.main:create_app --factory --port 8001`,
      cwd: "../ai",
      url: "http://127.0.0.1:8001/health",
      reuseExistingServer: true,
      timeout: 60_000,
    },
    {
      command: `${platformPython} manage.py runserver 8000 --noreload`,
      cwd: "../backend",
      url: "http://127.0.0.1:8000/api/v1/health",
      reuseExistingServer: true,
      timeout: 60_000,
    },
    {
      command: "npm run start",
      url: "http://localhost:3000",
      reuseExistingServer: true,
      timeout: 60_000,
    },
  ],
});
