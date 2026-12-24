import { defineConfig, devices } from "@playwright/test";
const baseURL = "http://127.0.0.1:3100";
export default defineConfig({
  testDir: "tests/e2e",
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    ...(process.env.MOBILE_QA === "1"
      ? [
          {
            name: "iphone-webkit",
            use: { ...devices["iPhone 15"] },
            testMatch: /\/(web-app|weather|tracks|map|mobile-qa)\.spec\.ts$/,
            grep: /one-click Editor|installation assets|standalone launch|revoked trips|blank day|daily map|long timeline|trip detail retries/,
          },
        ]
      : []),
  ],
  webServer: {
    env: { APP_ORIGIN: baseURL },
    command: "npm run start -- --hostname 127.0.0.1 --port 3100",
    url: baseURL,
  },
});
