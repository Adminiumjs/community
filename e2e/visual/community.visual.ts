/**
 * THE COMMUNITY'S PAGES, DRAWN IN A REAL BROWSER: a picture and an axe sweep for each line of `STATES`. The unit tests draw no
 * colour and no size; here a moved box, a changed colour or a contrast that slipped shows.
 *
 * It opens the sample build with no Adminium anywhere: the made-up community has a clock of its own, so nothing here depends on
 * the day it runs. A change that is meant to show brings its new pictures in the same commit.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

interface Look { theme: "light" | "dark"; width: 390 | 768 | 1280; lang: "en-US" | "de-DE" | "ar-EG" }
const at = (width: Look["width"], theme: Look["theme"] = "light", lang: Look["lang"] = "en-US"): Look => ({ width, theme, lang });
const WIDE = at(1280);
const DARK = at(1280, "dark");
const PHONE = at(390);

type State = [name: string, path: string, look: Look];
const STATES: State[] = [
  ["parts", "?parts&as=jonas", WIDE],
  ["parts-dark", "?parts&as=jonas", DARK],
  ["parts-phone", "?parts&as=jonas", PHONE],
  ["parts-phone-dark-ar", "?parts&as=jonas", at(390, "dark", "ar-EG")],
  ["visitor", "", WIDE],
  ["sign-in", "sign-in", PHONE],
  ["home", "?as=jonas", WIDE],
  ["home-dark", "?as=jonas", DARK],
  ["home-phone-de", "?as=jonas", at(390, "light", "de-DE")],
  ["offline", "?as=jonas&offline", PHONE],
  // Reading and writing.
  ["space", "s/4?as=jonas", WIDE],
  ["space-phone-dark", "s/4?as=jonas", at(390, "dark")],
  ["feedback", "s/6?as=jonas", WIDE],
  ["post-phone", "posts/43?as=jonas", PHONE],
  ["write-phone-de", "write?as=jonas", at(390, "light", "de-DE")],
  ["events", "events?as=jonas", at(768)],
  ["library", "library?as=noor", WIDE],
  ["members-phone", "members?as=jonas", PHONE],
  // The other two looks.
  ["home-soft", "?as=jonas&look=soft", WIDE],
  ["home-soft-phone-dark", "?as=jonas&look=soft", at(390, "dark")],
  ["visitor-soft-phone-ar", "?look=soft", at(390, "light", "ar-EG")],
  ["write-soft-phone", "write?as=jonas&look=soft", PHONE],
  ["pay-soft-dark", "pay/16?as=lucia&look=soft", DARK],
  ["home-editorial", "?as=jonas&look=editorial", WIDE],
  ["visitor-editorial", "?look=editorial", WIDE],
  ["visitor-editorial-phone-dark-ar", "?look=editorial", at(390, "dark", "ar-EG")],
  ["pay-editorial-de", "pay/16?as=lucia&look=editorial", at(1280, "light", "de-DE")],
  // Joining, paying and leaving.
  ["visitor-phone-de", "", at(390, "light", "de-DE")],
  ["levels-de", "levels", at(1280, "light", "de-DE")],
  ["join-phone-dark", "join", at(390, "dark")],
  ["pay-de", "pay/16?as=lucia", at(1280, "light", "de-DE")],
  ["membership-de", "membership?as=noor", at(1280, "light", "de-DE")],
  ["membership-phone-de", "membership?as=elif", at(390, "light", "de-DE")],
  ["membership-ar", "membership?as=jonas", at(1280, "dark", "ar-EG")],
  ["account-phone-de", "account?as=jonas", at(390, "light", "de-DE")],
  ["cancel-phone-de", "cancel", at(390, "light", "de-DE")],
  ["withdraw-de", "withdraw", at(768, "dark", "de-DE")],
  ["team-today", "today?side=team&as=mara", WIDE],
  ["team-today-dark", "today?side=team&as=ben", DARK],
  ["team-today-phone-de", "today?side=team&as=mara", at(390, "light", "de-DE")],
  ["team-first-evening", "today?side=team&as=mara&empty", WIDE],
  ["team-start-phone-dark-de", "start?side=team&as=mara", at(390, "dark", "de-DE")],
  ["team-spaces", "spaces?side=team&as=ben", WIDE],
  ["team-space-phone-de", "spaces/4?side=team&as=mara", at(390, "light", "de-DE")],
  ["team-levels-de", "levels?side=team&as=mara", at(1280, "light", "de-DE")],
  ["team-levels-phone", "levels?side=team&as=ben", PHONE],
  ["team-level-dark", "levels/15?side=team&as=mara", DARK],
  ["team-settings-de", "settings?side=team&as=mara", at(1280, "light", "de-DE")],
  ["team-settings-looks-tablet", "settings/looks?side=team&as=mara", at(768)],
  ["team-settings-ar", "settings/joining?side=team&as=mara", at(390, "dark", "ar-EG")],
  ["team-members", "members?side=team&as=mara", WIDE],
  ["team-members-phone-de", "members?side=team&as=ben", at(390, "light", "de-DE")],
  ["team-member", "members/28?side=team&as=mara", WIDE],
  ["team-member-banned-phone-dark", "members/38?side=team&as=ben", at(390, "dark")],
  ["team-approve-de", "approve?side=team&as=ben", at(1280, "light", "de-DE")],
  ["team-approve-phone", "approve?side=team&as=mara", PHONE],
  ["team-import-phone-de", "import?side=team&as=mara", at(390, "light", "de-DE")],
  ["team-write-tablet", "write?side=team&as=ben", at(768)],
  ["team-events-dark", "events?side=team&as=ben", DARK],
  ["team-event-phone-de", "events/2239?side=team&as=mara", at(390, "light", "de-DE")],
  ["team-library", "library?side=team&as=mara", WIDE],
  ["team-library-ar", "library?side=team&as=ben", at(390, "light", "ar-EG")],
  ["team-messages-de", "messages?side=team&as=ben", at(1280, "light", "de-DE")],
  ["team-message-phone", "messages/2328?side=team&as=mara", PHONE],
  ["team-reports-tablet", "reports?side=team&as=ben", at(768)],
  ["team-settings-law", "settings/law?side=team&as=mara", WIDE],
  ["team-settings-law-phone-dark-de", "settings/law?side=team&as=mara", at(390, "dark", "de-DE")],
  // Keeping order.
  ["team-report", "reports/2319?side=team&as=ben", WIDE],
  ["team-report-phone-dark-de", "reports/2319?side=team&as=mara", at(390, "dark", "de-DE")],
  ["team-report-decided", "reports/2320?side=team&as=mara", at(768)],
  ["team-objection-de", "reports/o-2325?side=team&as=mara", at(1280, "light", "de-DE")],
  ["reported", "reported?as=tomasz", at(768, "dark")],
  ["reported-phone-de", "reported?as=tomasz", at(390, "light", "de-DE")],
  ["report-phone", "report", PHONE],
  ["report-ar", "report", at(1280, "light", "ar-EG")],
  ["report-soft-phone-dark", "report?look=soft", at(390, "dark")],
  ["decisions-phone", "account/decisions?as=oskar", PHONE],
  ["decisions-banned-dark-de", "account/decisions?as=viktor", at(1280, "dark", "de-DE")],
  ["house-rules-de", "house-rules", at(1280, "light", "de-DE")],
  ["legal-text-phone", "legal/privacy", PHONE],
];

async function open(page: Page, path: string, look: Look): Promise<void> {
  await page.setViewportSize({ width: look.width, height: look.width === 390 ? 844 : 900 });
  await page.emulateMedia({ colorScheme: look.theme, reducedMotion: "reduce" });
  await page.addInitScript((lang) => localStorage.setItem("community-language", lang), look.lang);
  await page.goto(`./${path}`);
  await expect(page.locator("#main, .com main").first()).toBeVisible();
  await expect(page.locator(".spin:visible").and(page.locator("[role=status] *"))).toHaveCount(0);
  await expect(page.locator(".com").first()).toHaveAttribute("dir", look.lang === "ar-EG" ? "rtl" : "ltr");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("networkidle");
  // Pictures come when they are near: the page is gone through once, and back.
  for (let y = 0; y < (await page.evaluate(() => document.documentElement.scrollHeight)); y += 700) {
    await page.evaluate((to) => window.scrollTo(0, to), y);
    await page.waitForTimeout(40);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
}

for (const [name, path, look] of STATES) {
  test(name, async ({ page }) => {
    const wrong: string[] = [];
    page.on("pageerror", (e) => wrong.push(String(e)));
    await open(page, path, look);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(wide, "scrolls sideways").toBeLessThanOrEqual(0);
    await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true });
    // As tall as the page is, so that no control is half under the bar at a phone's foot when its size is measured.
    await page.setViewportSize({ width: look.width, height: Math.max(844, await page.evaluate(() => document.documentElement.scrollHeight)) });
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
    expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`))).toEqual([]);
    expect(wrong).toEqual([]);
  });
}
