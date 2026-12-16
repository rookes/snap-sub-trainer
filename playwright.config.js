// Browser tests for the prototype. They serve prototype/ locally and run each spec on a
// desktop browser and on an emulated Android phone (Pixel 7: small screen, touch).
const { defineConfig, devices } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "prototype/e2e",
  outputDir: "prototype/e2e/.output",
  globalSetup: "./prototype/e2e/setup.js",
  timeout: 60_000,
  reporter: [["list"]],
  use: { baseURL: "http://127.0.0.1:8765/", trace: "retain-on-failure" },
  webServer: {
    command: "npm run pwa && npx http-server prototype -p 8765 -c-1 -s",
    url: "http://127.0.0.1:8765/index.html",
    reuseExistingServer: true,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /shots|speed/ },
    { name: "android", use: { ...devices["Pixel 7"] }, testIgnore: /shots|speed/ },
    // Timing runs last, on its own, so other tests don't share the CPU while it measures.
    { name: "speed", use: { ...devices["Pixel 7"] }, testMatch: /speed/, dependencies: ["desktop", "android"] },
    { name: "shots", testMatch: /shots/, use: { ...devices["Desktop Chrome"] } },
  ],
});
