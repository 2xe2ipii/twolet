import { defineConfig } from "@playwright/test";

const SERVER_PORT = 3101;
const CLIENT_PORT = 5273;
const OUT = ".browser-test";
const PHONE = { width: 390, height: 844 };

// Plays the production build against its own server, on ports of their own, so
// a run never touches `npm run dev`.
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
    baseURL: `http://localhost:${CLIENT_PORT}`,
    viewport: PHONE,
    actionTimeout: 10_000,
    permissions: ["clipboard-read", "clipboard-write"],
  },
  webServer: [
    {
      command: "node test/browser/server.cjs",
      port: SERVER_PORT,
      env: { PORT: String(SERVER_PORT) },
    },
    {
      command: `vite build --outDir ${OUT}/dist && vite preview --outDir ${OUT}/dist --port ${CLIENT_PORT} --strictPort`,
      port: CLIENT_PORT,
      env: { VITE_SERVER_URL: `http://localhost:${SERVER_PORT}` },
    },
  ],
});
