import { defineConfig } from "@playwright/test";
const baseURL = "http://localhost:3417";
export default defineConfig({
  testDir: "tests",
  use: { baseURL, channel: "chrome" },
  webServer: {
    command: "node node_modules/next/dist/bin/next start -p 3417",
    url: baseURL,
    env: { APP_ORIGIN: baseURL, DJANGO_API_BASE_URL: "http://127.0.0.1:3418/" },
  },
});
