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
/** `VISUAL_SCALE=2`: the same pictures as sharp as on a phone, for people to look at. They are not kept: `test-results/2x/`. */
const SHARP = process.env["VISUAL_SCALE"] === "2";

export default defineConfig({
  testDir: ".",
  // Not `.spec.ts`: vitest collects those.
  testMatch: /\.visual\.ts$/,
  snapshotPathTemplate: SHARP ? "{testDir}/../../test-results/2x/{arg}{ext}" : "{testDir}/__screenshots__/{platform}/{arg}{ext}",
  outputDir: "../../test-results/visual",
  fullyParallel: true,
  forbidOnly: !!process.env["CI"],
  retries: 0,
  workers: process.env["CI"] ? 2 : 3,
  timeout: 60_000,
  reporter: [["list"], ["html", { open: "never", outputFolder: "../../playwright-report" }]],
  // Exactly: not one dot may differ. A share of the page, or a tolerance for letters, lets a small change through.
  // 0.01 is two of 255 steps of grey: a drawing shown at two sizes is scaled down that much differently from run to run.
  expect: { toHaveScreenshot: { maxDiffPixels: 0, threshold: 0.01, animations: "disabled", caret: "hide", scale: SHARP ? "device" : "css" } },
  use: { ...devices["Desktop Chrome"], baseURL: `http://127.0.0.1:${String(PORT)}/`, contextOptions: { reducedMotion: "reduce" }, timezoneId: "Europe/Berlin", deviceScaleFactor: SHARP ? 2 : 1, trace: "retain-on-failure" },
  projects: [{ name: "chromium" }],
  webServer: [
    { command: `npx vite preview --host 127.0.0.1 --strictPort --port ${String(PORT)}`, cwd: "../..", url: `http://127.0.0.1:${String(PORT)}/`, reuseExistingServer: !process.env["CI"], timeout: 30_000 },
    {
      command: `npx vite build --base=/demo/community/app/ --outDir dist-demo --logLevel error && npx vite preview --base=/demo/community/app/ --outDir dist-demo --host 127.0.0.1 --strictPort --port ${String(PORT + 1)}`,
      cwd: "../..", url: `http://127.0.0.1:${String(PORT + 1)}/demo/community/app/`, reuseExistingServer: !process.env["CI"], timeout: 120_000,
    },
  ],
});
