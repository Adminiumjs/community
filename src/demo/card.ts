/**
 * What the website's demo card offers for the community, and its words. `vite.config.ts` writes `demo.json` from it in the
 * demo build. The demo's own screens and shortcuts come with the demo.
 *
 * The config reads it too, so nothing here may touch the page.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { LANGUAGES } from "../i18n/languages.ts";

export const DEMO_DIR = "community";
/** `translations/demo`: words of the card alone, in no page. One not written yet is the English one. */
const words = (tag: string) => JSON.parse(readFileSync(join(process.cwd(), "translations", "demo", `${tag}.json`), "utf8")) as Record<string, string>;
export const CARD_MESSAGES: Record<string, Record<string, string>> = Object.fromEntries(LANGUAGES.map((l) => [l, { ...words("en-US"), ...words(l) }]));
export const DEMO_CARD = {
  appKey: "community",
  dir: DEMO_DIR,
  frames: ["desktop", "tablet", "phone"] as ("desktop" | "tablet" | "phone")[],
  note: { labelKey: "demo.note" },
  screens: [
    { id: "member", view: "home", icon: "smartphone", side: "customer" as const, labelKey: "demo.member" },
    { id: "team", view: "today", icon: "house", side: "staff" as const, labelKey: "demo.team" },
  ],
  clock: { advance: [], reset: { labelKey: "demo.reset" } },
};
