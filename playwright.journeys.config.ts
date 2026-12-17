import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end user journeys: real sign-ins, real Convex, every button of each feature from start to finish.
 * Runs against a deployed site (the staging preview of a pull request), never against production.
 *
 * Needs (all from the Clerk *Development* instance and the staging deployment, never production):
 *   E2E_BASE_URL                      e.g. the Vercel preview URL of the pull request
 *   CLERK_PUBLISHABLE_KEY             pk_test_... (Clerk refuses testing tokens for production keys)
 *   CLERK_SECRET_KEY                  sk_test_...
 *   VERCEL_AUTOMATION_BYPASS_SECRET   optional: lets the tests through Vercel's preview protection
 */
const base = process.env.E2E_BASE_URL;
if (!base) throw new Error("Set E2E_BASE_URL to the staging site, e.g. https://lendloop-git-my-branch.vercel.app");
const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;

export default defineConfig({
  testDir: "e2e/journeys",
  globalSetup: "./e2e/journeys/global-setup.ts",
  // One shared staging backend: run the journeys one at a time, in order.
  workers: 1,
  fullyParallel: false,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: base,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    extraHTTPHeaders: bypass
      ? { "x-vercel-protection-bypass": bypass, "x-vercel-set-bypass-cookie": "true" }
      : undefined,
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  projects: [{ name: "journeys", use: { ...devices["Desktop Chrome"] } }],
});
