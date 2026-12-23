/** How a page is looked at in every file here: the same questions, and one way to wait until it stands still. */
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Whatever the page complains about, and whoever it calls besides its own address. */
export function listen(page: Page): string[] {
  const said: string[] = [];
  page.on("console", (m) => m.type() === "error" && said.push(m.text()));
  page.on("pageerror", (e) => said.push(e.message));
  page.on("request", (r) => /^(https?|wss?):/.test(r.url()) && new URL(r.url()).hostname !== "127.0.0.1" && said.push(`asked ${r.url()}`));
  return said;
}
export async function drawn(page: Page): Promise<void> {
  await expect(page.locator("[role=status] .spin")).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("networkidle");
}
/** Nothing wider than the screen, axe finds nothing, the console is quiet; and on a phone or a tablet a finger hits what is pressed (44 px, or a word in a line). */
export async function sound(page: Page, said: readonly string[]): Promise<void> {
  // As tall as the page is, so that no control is half under a bar that stays when its size is measured.
  const { width, height } = page.viewportSize()!;
  await page.setViewportSize({ width, height: Math.max(height, await page.evaluate(() => document.documentElement.scrollHeight)) });
  expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), "wider than the screen").toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
  expect.soft(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`)), "axe").toEqual([]);
  const small = width > 1024 ? [] : await page.evaluate(() => {
    const seen = (el: HTMLElement) => (el.offsetParent !== null || getComputedStyle(el).position === "fixed") && el.closest(".vh") === null;
    // A field is as large as the label around it; a link in a sentence is a word.
    const box = (el: HTMLElement) => (el.closest("label") ?? el).getBoundingClientRect();
    return [...document.querySelectorAll<HTMLElement>("button, a[href], summary, select, textarea, input:not([type=hidden], [type=file])")]
      .filter((el) => seen(el) && !(el instanceof HTMLAnchorElement && getComputedStyle(el).display === "inline"))
      .map((el) => ({ el, height: Math.max(box(el).height, el.getBoundingClientRect().height) }))
      .filter(({ height }) => height > 4 && height < 43.5)
      .map(({ el, height }) => `${String(Math.round(height))}px ${el.tagName.toLowerCase()}.${el.className} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}"`);
  });
  expect.soft(small, "too small for a finger").toEqual([]);
  expect.soft(said, "console").toEqual([]);
  await page.setViewportSize({ width, height });
}
