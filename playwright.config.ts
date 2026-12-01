import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  workers: 1,
  reporter: [["list"]],
  use: { launchOptions: { executablePath: process.env.PW_CHROME ?? undefined }, baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3100", timezoneId: "Asia/Kolkata", locale: "en-IN" },
});
