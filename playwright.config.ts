import fs from "node:fs";
import { defineConfig, devices } from "@playwright/test";

const pythonBin =
  process.platform === "win32" && fs.existsSync(".venv/Scripts/python.exe")
    ? ".venv\\Scripts\\python.exe"
    : "python";

const useLocalChrome =
  !process.env.CI &&
  process.platform === "win32" &&
  fs.existsSync("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe");

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "on-first-retry",
    ...(useLocalChrome ? { channel: "chrome" } : {}),
  },
  projects: [
    {
      name: "desktop-chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
        ...(useLocalChrome ? { channel: "chrome" } : {}),
      },
    },
    {
      name: "mobile-360",
      use: {
        ...devices["Pixel 5"],
        viewport: { width: 360, height: 800 },
        hasTouch: true,
        ...(useLocalChrome ? { channel: "chrome" } : {}),
      },
    },
  ],
  webServer: [
    {
      command: `${pythonBin} -m uvicorn app.main:app --app-dir api --host 127.0.0.1 --port 8000`,
      url: "http://127.0.0.1:8000/health",
      reuseExistingServer: !process.env.CI,
      timeout: 60000,
    },
    {
      command: "npm --prefix frontend run preview -- --host 127.0.0.1 --port 4173",
      url: "http://127.0.0.1:4173",
      reuseExistingServer: !process.env.CI,
      timeout: 60000,
    },
  ],
});
