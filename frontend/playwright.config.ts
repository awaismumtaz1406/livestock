import { defineConfig } from "@playwright/test";

import { testKeys } from "../backend/test-support/otp.js";
import { randomUUID } from "node:crypto";

if (!process.env.TEST_WORKER_INDEX) {
  process.env.E2E_DATABASE = "e2e_" + randomUUID();
  process.env.ADMIN_TOTP_KEYS = testKeys(["desktopadmin@example.org", "mobileadmin@example.org"]);
}

export default defineConfig({
  globalTeardown: "../backend/src/scripts/cleanupE2E.js",
  testDir: "./e2e",
  use: {
    baseURL: "http://127.0.0.1:4173",
  },
  webServer: [
    {
      command: "node ../backend/src/scripts/seed.js && node ../backend/src/server.js",
      env: { CLOUDINARY_CLOUD_NAME: "demo", PORT: "31972", WEB_ORIGIN: "http://127.0.0.1:4173", MAIL_MODE: "local", NODE_ENV: "test", MONGODB_URI: "mongodb://127.0.0.1:27017/" + process.env.E2E_DATABASE },
      url: "http://127.0.0.1:31972/api/v1/health",
    },
    {
      command: "npm run preview -- --host 127.0.0.1",
      env: { AUTH_API_PORT: "31972" },
      url: "http://127.0.0.1:4173",
      reuseExistingServer: false,
    },
  ],
  projects: [
    {
      name: "desktop",
      use: {
        browserName: "chromium",
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: "mobile",
      use: {
        browserName: "chromium",
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
