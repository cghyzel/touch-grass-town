import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  use: {
    baseURL: "http://localhost:4173/touch-grass-town/",
    ...devices["Pixel 7"],
  },
  webServer: {
    command: "npm run build && npx vite preview --port 4173 --strictPort",
    url: "http://localhost:4173/touch-grass-town/",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
