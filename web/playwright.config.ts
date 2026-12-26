import { defineConfig, devices } from "@playwright/test";

/** A real browser against the running stack: browser → Next.js → FastAPI → PostgreSQL. */
export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  use: {
    baseURL: process.env.E2E_BASE_URL || `http://localhost:${process.env.WEB_PORT || 3000}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
