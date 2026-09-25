import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./previews",
  outputDir: "../test-results/previews",
  timeout: 60000,
  globalTimeout: 300000,
  workers: 2,
  reporter: "line",
  use: {
    baseURL: "http://127.0.0.1:3111",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    actionTimeout: 15000,
    navigationTimeout: 15000,
  },
  webServer: {
    cwd: process.cwd(),
    command: "node tests/preview-harness/server.mjs",
    url: "http://127.0.0.1:3111",
    reuseExistingServer: false,
    timeout: 30000,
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
