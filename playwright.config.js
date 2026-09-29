import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/browser",
  fullyParallel: false,
  use: {
    baseURL: "https://localhost:5173",
    channel: "chrome",
    headless: true,
    ignoreHTTPSErrors: true,
  },
  webServer: {
    command: "npm run dev -- --port 5173 --strictPort",
    url: "https://localhost:5173",
    ignoreHTTPSErrors: true,
    reuseExistingServer: true,
  },
  reporter: "list",
});
