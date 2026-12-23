/**
 * What the website's demo card offers for the community, and its words. `vite.config.ts` writes `demo.json` from it in the
 * demo build; `bridge.ts` answers to its ids. A shortcut is a story, from the side of whoever is looking.
 *
 * The config reads this file, so nothing here may touch the page.
 */
import { DEMO_WORDS } from "./words.ts";

export const DEMO_DIR = "community";
export const CARD_MESSAGES: Record<string, Record<string, string>> = DEMO_WORDS;

export const PERSONAS = { member: "jonas", visitor: null, helper: "tomasz", team: "ben", owner: "mara" } as const;
export type Persona = keyof typeof PERSONAS;
const TEAM: readonly Persona[] = ["team", "owner"];
/** `event-2`: the story as its second side sees it. */
const story = (id: string, icon: string) => ({ id, icon, labelKey: `demo.${id.replace("-2", "")}.title` });
const screen = (persona: Persona, id: string, view: string, icon: string, shortcuts: ReturnType<typeof story>[] = []) => ({
  id, view, icon, persona, side: TEAM.includes(persona) ? ("staff" as const) : ("customer" as const), labelKey: `demo.screen.${id}`, ...(shortcuts.length === 0 ? {} : { shortcuts }),
});
export const DEMO_CARD = {
  appKey: "community",
  dir: DEMO_DIR,
  frames: ["desktop", "tablet", "phone"] as ("desktop" | "tablet" | "phone")[],
  note: { labelKey: "demo.note" },
  personas: [
    { id: "member", icon: "user-round", labelKey: "demo.persona.member", who: { labelKey: "demo.persona.member.who" } },
    { id: "visitor", icon: "eye", labelKey: "demo.persona.visitor", who: { labelKey: "demo.persona.visitor.who" } },
    { id: "helper", icon: "eye-off", labelKey: "demo.persona.helper", who: { labelKey: "demo.persona.helper.who" } },
    { id: "team", icon: "shield-check", labelKey: "demo.persona.team", who: { labelKey: "demo.persona.team.who" } },
    { id: "owner", icon: "settings", labelKey: "demo.persona.owner", who: { labelKey: "demo.persona.owner.who" } },
  ],
  screens: [
    screen("member", "home", "home", "house", [story("talk", "message-square")]),
    screen("member", "events", "events", "calendar-days", [story("event", "calendar-days")]),
    screen("member", "membership", "membership", "credit-card", [story("cancel", "log-out"), story("withdraw", "undo-2"), story("late", "credit-card")]),
    screen("visitor", "offer", "home", "door-open"),
    screen("visitor", "levels", "levels", "layers", [story("join", "user-plus")]),
    screen("helper", "reported", "reported", "eye-off", [story("helper", "eye-off")]),
    screen("team", "today", "today", "house", [story("message-2", "inbox")]),
    screen("team", "approve", "approve", "door-open", [story("letin-2", "door-open")]),
    screen("team", "write", "write", "megaphone", [story("write", "megaphone")]),
    screen("team", "reports", "reports", "flag", [story("report", "flag")]),
    screen("owner", "members", "members", "users", [story("cancel-2", "log-out")]),
    screen("owner", "settings", "settings", "settings"),
  ],
  clock: { advance: [], reset: { labelKey: "demo.again" } },
};
export type ScreenId = "home" | "events" | "membership" | "offer" | "levels" | "reported" | "today" | "approve" | "write" | "reports" | "members" | "settings";
