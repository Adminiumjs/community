/**
 * The demo as the website shows it: the build for the demo's own address, no server behind it. Each story is reached in two
 * presses from the start, from both its sides, on a desk and on a phone; and nothing asks any other machine.
 */
import { expect, test, type Page } from "@playwright/test";

import { drawn, listen, sound } from "./look.ts";

const DEMO = `http://127.0.0.1:${String(Number(process.env["VISUAL_PORT"] ?? 5383) + 1)}/demo/community/app/`;
const SIZES = { desk: { width: 1280, height: 900 }, phone: { width: 390, height: 844 } } as const;
const start = async (page: Page) => {
  await page.goto(`${DEMO}?day=2027-01-12`);
  await page.locator(".dm-bar").waitFor();
  await drawn(page);
};
/** In the order they stand in the list. */
const STORIES = ["join", "talk", "event", "letin", "write", "cancel", "withdraw", "late", "report", "helper", "objection", "message"];

for (const size of ["desk", "phone"] as const)
  STORIES.forEach((story, i) =>
    test.describe(() => {
      test.use({ locale: "en-US", viewport: SIZES[size], colorScheme: i % 2 === 0 ? "light" : "dark" });
      test(`demo-${story}-${size}`, async ({ page }) => {
        const said = listen(page);
        await start(page);
        for (const side of [0, 1]) {
          await page.getByRole("button", { name: "Stories", exact: true }).click();
          await page.getByRole("dialog").locator("li").nth(i).getByRole("button").nth(side).click();
          await expect(page.getByRole("dialog")).toHaveCount(0);
          await drawn(page);
          // Photographed once each: the first side on a desk, the second on a phone.
          if ((side === 0) === (size === "desk")) await expect.soft(page).toHaveScreenshot(`demo-${story}-${String(side + 1)}-${size}.png`);
          await sound(page, said);
        }
      });
    }),
  );
/** The start, whose view it is and the list of stories: in every language, for each has its own words, lengths and direction. */
const LANGUAGES = ["en-US", "de-DE", "fr-FR", "da-DK", "cs-CZ", "ar-EG", "zh-CN", "zh-TW"] as const;
for (const language of LANGUAGES)
  for (const size of ["desk", "phone"] as const)
    test.describe(() => {
      test.use({ locale: language, colorScheme: size === "phone" && language === "de-DE" ? "dark" : "light", viewport: SIZES[size] });
      const name = `demo-start-${language}-${size}`;
      test(name, async ({ page }) => {
        const said = listen(page);
        await page.addInitScript((l) => localStorage.setItem("community-language", l), language);
        await start(page);
        await expect(page.locator(".com").first()).toHaveAttribute("dir", language === "ar-EG" ? "rtl" : "ltr");
        await expect.soft(page).toHaveScreenshot(`${name}.png`);
        await sound(page, said);
        for (const [sheet, button] of [["who", ".dm-who"], ["stories", ".dm-act >> nth=0"]] as const) {
          await page.locator(button).click();
          await page.getByRole("dialog").waitFor();
          if (size === "phone" || language === "en-US") await expect.soft(page).toHaveScreenshot(`${name}-${sheet}.png`);
          await sound(page, said);
          await page.keyboard.press("Escape");
        }
      });
    });
test.describe(() => {
  test.use({ locale: "en-US", viewport: SIZES.phone });
  test("demo-pays", async ({ page }) => {
    const said = listen(page);
    await start(page);
    await page.getByRole("button", { name: "Stories", exact: true }).click();
    await page.getByRole("dialog").locator("li").nth(7).getByRole("button").first().click();
    await page.getByRole("button", { name: "Pay €19.00" }).click();
    await page.getByRole("dialog").waitFor();
    await expect.soft(page).toHaveScreenshot("demo-pays-phone.png");
    await sound(page, said);
    await page.getByRole("button", { name: "Pay, only here" }).click();
    await expect(page.getByText("didn't go through")).toHaveCount(0);
    await sound(page, said);
  });
});
