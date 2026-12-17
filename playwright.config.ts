import { defineConfig, devices } from "@playwright/test";

// Smoke + accessibility checks on the production build. Run `npm run build` first.
// Uses placeholder Clerk/Convex settings: these tests never sign in or reach a backend.
// Build with a production-format placeholder key (pk_live_...) so Clerk's development
// sign-in handshake doesn't redirect the browser to a fake domain. See .github/workflows/ci.yml.
export default defineConfig({
  testDir: "e2e",
  // Signed-in user journeys run against staging with their own config: playwright.journeys.config.ts
  testIgnore: "journeys/**",
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "off",
    // Optional: point at an already installed Chromium instead of `npx playwright install`.
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "npx next start -p 3100",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
