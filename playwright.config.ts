import { defineConfig, devices } from "@playwright/test";

const DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgres:///pakki_hazri_test?host=/tmp";
process.env.DATABASE_URL = DATABASE_URL; // the forge script run by the test uses the same database

export default defineConfig({
  testDir: "e2e",
  use: { ...devices["Pixel 7"], baseURL: "http://localhost:8799", channel: process.env.CI ? undefined : "chrome", trace: "retain-on-failure" },
  webServer: { command: "npm run seed && npm start", url: "http://localhost:8799/healthz", env: { DATABASE_URL, PORT: "8799" }, reuseExistingServer: false },
});
