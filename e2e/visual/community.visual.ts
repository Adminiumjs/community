/**
 * THE COMMUNITY'S PAGES, DRAWN IN A REAL BROWSER: a picture and an axe sweep for each line of `STATES`. The unit tests draw no
 * colour and no size; here a moved box, a changed colour or a contrast that slipped shows.
 *
 * It opens the sample build with no Adminium anywhere: the made-up community has a clock of its own, so nothing here depends on
 * the day it runs. A change that is meant to show brings its new pictures in the same commit.
 */
import { expect, test, type Page } from "@playwright/test";

import { World } from "../../src/data/sample/memory.ts";
import { drawn, listen, sound } from "./look.ts";

/** A row's number in the sample, by its label there: `{post:p43}` in a path below. */
const sample = new World();
const numbered = (path: string): string => path.replace(/\{([^}]+)\}/g, (_, label: string) => sample.idOf(label));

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
  ["nowhere-phone", "nowhere", PHONE],
  ["sign-in", "sign-in", PHONE],
  ["home", "?as=jonas", WIDE],
  ["home-dark", "?as=jonas", DARK],
  ["home-phone-de", "?as=jonas", at(390, "light", "de-DE")],
  ["offline", "?as=jonas&offline", PHONE],
  // Reading and writing.
  ["space", "s/{space:pier}?as=jonas", WIDE],
  ["space-phone-dark", "s/{space:pier}?as=jonas", at(390, "dark")],
  ["feedback", "s/{space:feedback}?as=jonas", WIDE],
  ["post-phone", "posts/{post:p43}?as=jonas", PHONE],
  ["write-phone-de", "write?as=jonas", at(390, "light", "de-DE")],
  ["events", "events?as=jonas", at(768)],
  ["event-dark", "events/{event:water}?as=tess", DARK],
  ["event-on-phone", "events/{event:water}?as=jonas&now=2027-01-14T18:05", PHONE],
  ["library", "library?as=noor", WIDE],
  ["item-phone", "library/{item:1}?as=noor", PHONE],
  ["card-phone-dark", "members/{card:noor}?as=jonas", at(390, "dark")],
  ["replies", "replies?as=jonas", WIDE],
  ["members-phone", "members?as=jonas", PHONE],
  ["search", "search?as=jonas", WIDE],
  // The other two looks.
  ["home-soft", "?as=jonas&look=soft", WIDE],
  ["home-soft-phone-dark", "?as=jonas&look=soft", at(390, "dark")],
  ["visitor-soft-phone-ar", "?look=soft", at(390, "light", "ar-EG")],
  ["write-soft-phone", "write?as=jonas&look=soft", PHONE],
  ["pay-soft-dark", "pay/{level:studio}?as=lucia&look=soft", DARK],
  ["home-editorial", "?as=jonas&look=editorial", WIDE],
  ["visitor-editorial", "?look=editorial", WIDE],
  ["visitor-editorial-phone-dark-ar", "?look=editorial", at(390, "dark", "ar-EG")],
  ["pay-editorial-de", "pay/{level:studio}?as=lucia&look=editorial", at(1280, "light", "de-DE")],
  // Joining, paying and leaving.
  ["visitor-phone-de", "", at(390, "light", "de-DE")],
  ["levels-de", "levels", at(1280, "light", "de-DE")],
  ["join-phone-dark", "join", at(390, "dark")],
  ["pay-de", "pay/{level:studio}?as=lucia", at(1280, "light", "de-DE")],
  ["membership-de", "membership?as=noor", at(1280, "light", "de-DE")],
  ["membership-phone-de", "membership?as=elif", at(390, "light", "de-DE")],
  ["membership-ar", "membership?as=jonas", at(1280, "dark", "ar-EG")],
  ["membership-late-phone", "membership?as=henrik", PHONE],
  ["standing-phone-de", "?as=malte", at(390, "light", "de-DE")],
  ["notices-de", "membership/notices?as=jonas", at(1280, "light", "de-DE")],
  ["message-phone", "messages/{thread:zoe}?as=zoe", PHONE],
  ["account-phone-de", "account?as=jonas", at(390, "light", "de-DE")],
  ["cancel-phone-de", "cancel", at(390, "light", "de-DE")],
  ["withdraw-de", "withdraw", at(768, "dark", "de-DE")],
  ["team-today", "today?side=team&as=mara", WIDE],
  ["team-today-dark", "today?side=team&as=ben", DARK],
  ["team-today-phone-de", "today?side=team&as=mara", at(390, "light", "de-DE")],
  ["team-first-evening", "today?side=team&as=mara&empty", WIDE],
  ["team-start-phone-dark-de", "start?side=team&as=mara", at(390, "dark", "de-DE")],
  ["team-spaces", "spaces?side=team&as=ben", WIDE],
  ["team-space-phone-de", "spaces/{space:pier}?side=team&as=mara", at(390, "light", "de-DE")],
  ["team-levels-de", "levels?side=team&as=mara", at(1280, "light", "de-DE")],
  ["team-levels-phone", "levels?side=team&as=ben", PHONE],
  ["team-level-dark", "levels/{level:harbour}?side=team&as=mara", DARK],
  ["team-settings-de", "settings?side=team&as=mara", at(1280, "light", "de-DE")],
  ["team-settings-mail-phone-de", "settings/mail?side=team&as=mara", at(390, "light", "de-DE")],
  ["team-settings-looks-tablet", "settings/looks?side=team&as=mara", at(768)],
  ["team-settings-ar", "settings/joining?side=team&as=mara", at(390, "dark", "ar-EG")],
  ["team-members", "members?side=team&as=mara", WIDE],
  ["team-members-phone-de", "members?side=team&as=ben", at(390, "light", "de-DE")],
  ["team-member", "members/{person:jonas}?side=team&as=mara", WIDE],
  ["team-member-banned-phone-dark", "members/{person:viktor}?side=team&as=ben", at(390, "dark")],
  ["team-approve-de", "approve?side=team&as=ben", at(1280, "light", "de-DE")],
  ["team-approve-phone", "approve?side=team&as=mara", PHONE],
  ["team-import-phone-de", "import?side=team&as=mara", at(390, "light", "de-DE")],
  ["team-write-tablet", "write?side=team&as=ben", at(768)],
  ["team-events-dark", "events?side=team&as=ben", DARK],
  ["team-event-phone-de", "events/{event:open}?side=team&as=mara", at(390, "light", "de-DE")],
  ["team-library", "library?side=team&as=mara", WIDE],
  ["team-library-ar", "library?side=team&as=ben", at(390, "light", "ar-EG")],
  ["team-messages-de", "messages?side=team&as=ben", at(1280, "light", "de-DE")],
  ["team-message-phone", "messages/{thread:henrik}?side=team&as=mara", PHONE],
  ["team-reports-tablet", "reports?side=team&as=ben", at(768)],
  ["team-settings-law", "settings/law?side=team&as=mara", WIDE],
  ["team-settings-law-phone-dark-de", "settings/law?side=team&as=mara", at(390, "dark", "de-DE")],
  // Keeping order.
  ["team-report", "reports/{report:1}?side=team&as=ben", WIDE],
  ["team-report-phone-dark-de", "reports/{report:1}?side=team&as=mara", at(390, "dark", "de-DE")],
  ["team-report-decided", "reports/{report:2}?side=team&as=mara", at(768)],
  ["team-objection-de", "reports/o-{objections:n2324}?side=team&as=mara", at(1280, "light", "de-DE")],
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
  await page.goto(`./${numbered(path)}`);
  await expect(page.locator("#main, .com main").first()).toBeVisible();
  await expect(page.locator(".com").first()).toHaveAttribute("dir", look.lang === "ar-EG" ? "rtl" : "ltr");
  await drawn(page);
  // Pictures come when they are near: the page is gone through once, and back.
  for (let y = 0; y < (await page.evaluate(() => document.documentElement.scrollHeight)); y += 700) {
    await page.evaluate((to) => window.scrollTo(0, to), y);
    await page.waitForTimeout(40);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
}

for (const [name, path, look] of STATES) {
  test(name, async ({ page }) => {
    const said = listen(page);
    await open(page, path, look);
    await expect.soft(page).toHaveScreenshot(`${name}.png`, { fullPage: true });
    await sound(page, said);
  });
}
