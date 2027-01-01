import "dotenv/config";
import { defineConfig } from "@playwright/test";
import { testUrl } from "./tests/integration/url";
const PORT = 3100, url = testUrl();
/** Runs the production build against the test database, so build first. */
export default defineConfig({
  testDir: "tests/e2e", timeout: 90_000, workers: 1, reporter: "list", globalSetup: "./tests/e2e/setup.ts",
  use: { baseURL: `http://localhost:${PORT}`, viewport: { width: 1440, height: 900 }, trace: "retain-on-failure", launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {} },
  webServer: { command: `npx next start -p ${PORT}`, url: `http://localhost:${PORT}/api/health`, reuseExistingServer: false, env: { DATABASE_URL: url, DIRECT_URL: url, AUTH_SECRET: "test-secret-test-secret-test-secret", AUTH_TRUST_HOST: "true", NEXT_PUBLIC_APP_URL: `http://localhost:${PORT}`, ENABLE_DEV_MAILBOX: "true", RESEND_API_KEY: "", STRIPE_SECRET_KEY: "", S3_BUCKET: "", PUSHER_APP_ID: "", INNGEST_EVENT_KEY: "", VERCEL_ENV: "" } },
});
