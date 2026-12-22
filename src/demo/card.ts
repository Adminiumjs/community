/**
 * What the website's demo card offers for the community, and its words. `vite.config.ts` writes `demo.json` from it in the
 * demo build. The demo's own screens and shortcuts come with the demo.
 *
 * The config reads it too, so nothing here may touch the page.
 */
import { LANGUAGES } from "../i18n/languages.ts";

export const DEMO_DIR = "community";
const WORDS = { "demo.note": "Community", "demo.member": "Member", "demo.team": "Team", "demo.reset": "Start again" };
export const CARD_MESSAGES: Record<string, Record<string, string>> = Object.fromEntries(LANGUAGES.map((l) => [l, WORDS]));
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
