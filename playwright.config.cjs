const { defineConfig } = require("@playwright/test");
module.exports = defineConfig({
  testDir: "tests",
  testMatch: ["**/e2e/*.spec.js", "**/browser.spec.cjs"],
  workers: 1,
  timeout: 95000,
  expect: { timeout: 13000 },
  outputDir: "output/playwright",
  use: { baseURL: "http://localhost:3210", screenshot: "only-on-failure" },
  webServer: {
    command: process.env.TEST_DEV
      ? "PORT=3210 pnpm dev"
      : "PORT=3210 pnpm start",
    url: "http://localhost:3210/health",
  },
});
