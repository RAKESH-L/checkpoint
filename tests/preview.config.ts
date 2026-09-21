import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./previews",
  timeout: 60000,
  use: { baseURL: "http://127.0.0.1:3111", trace: "retain-on-failure" },
  webServer: {
    cwd: process.cwd(),
    command: "node tests/preview-harness/server.mjs",
    url: "http://127.0.0.1:3111",
    reuseExistingServer: false,
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], channel: "chrome" },
    },
    {
      name: "mobile",
      use: {
        ...devices["iPhone 13"],
        defaultBrowserType: "chromium",
        channel: "chrome",
      },
    },
  ],
});
