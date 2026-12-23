import { defineConfig } from "@playwright/test";

const PORT = 3101;
const OUT = ".browser-test";
const PHONE = { width: 390, height: 844 };

// Plays the production build from the game server, as it is online, on a port of
// its own, so a run never touches `npm run dev`.
export default defineConfig({
  testDir: "test/browser",
  outputDir: `${OUT}/results`,
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: true,
  // Players mostly wait on the Match clock, so every test can run at once on a
  // laptop. CI machines are slower, and a late player misses the clock.
  workers: process.env.CI ? 3 : 6,
  timeout: 90_000,
  // Longer than a Round Result followed by a Race that runs out of time.
  expect: { timeout: 25_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: PHONE,
    actionTimeout: 10_000,
    permissions: ["clipboard-read", "clipboard-write"],
  },
  webServer: {
    command: `vite build --outDir ${OUT}/dist && node test/browser/server.cjs`,
    url: `http://localhost:${PORT}/health`,
    env: { PORT: String(PORT), CLIENT_DIR: `${OUT}/dist` },
  },
});
