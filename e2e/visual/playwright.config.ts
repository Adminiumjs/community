/**
 * The sample community in a real browser, photographed and swept: its screens (`community.visual.ts`), and the demo of the
 * website (`demo.visual.ts`), which is a build of its own and made here.
 *
 *   npm run build && npm run visual     compare with the pictures kept
 *   npm run visual:update               take new ones
 *
 * THE PICTURES ARE LINUX'S, taken in Playwright's own image at the version pinned here, the one CI runs in: a Mac draws
 * letters differently. Each platform keeps its own folder under `__screenshots__/`; only `linux/` is committed.
 */
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env["VISUAL_PORT"] ?? 5383);

export default defineConfig({
  testDir: ".",
  // Not `.spec.ts`: vitest collects those.
  testMatch: /\.visual\.ts$/,
  snapshotPathTemplate: "{testDir}/__screenshots__/{platform}/{arg}{ext}",
  outputDir: "../../test-results/visual",
  fullyParallel: true,
  forbidOnly: !!process.env["CI"],
  retries: 0,
  workers: process.env["CI"] ? 2 : 3,
  timeout: 60_000,
  reporter: [["list"], ["html", { open: "never", outputFolder: "../../playwright-report" }]],
  // Smoothing of letters only, and counted, not a share of the page: on a long page a share hides a logo that went missing.
  expect: { toHaveScreenshot: { maxDiffPixels: 40, threshold: 0.2, animations: "disabled", caret: "hide", scale: "css" } },
  use: { ...devices["Desktop Chrome"], baseURL: `http://127.0.0.1:${String(PORT)}/`, contextOptions: { reducedMotion: "reduce" }, timezoneId: "Europe/Berlin", deviceScaleFactor: 1, trace: "retain-on-failure" },
  projects: [{ name: "chromium" }],
  webServer: [
    { command: `npx vite preview --host 127.0.0.1 --strictPort --port ${String(PORT)}`, cwd: "../..", url: `http://127.0.0.1:${String(PORT)}/`, reuseExistingServer: !process.env["CI"], timeout: 30_000 },
    {
      command: `npx vite build --base=/demo/community/app/ --outDir dist-demo --logLevel error && npx vite preview --base=/demo/community/app/ --outDir dist-demo --host 127.0.0.1 --strictPort --port ${String(PORT + 1)}`,
      cwd: "../..", url: `http://127.0.0.1:${String(PORT + 1)}/demo/community/app/`, reuseExistingServer: !process.env["CI"], timeout: 120_000,
    },
  ],
});
