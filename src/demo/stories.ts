/**
 * What a visitor can look at, from both sides: for each story two people of the community and the screen each of them sees it
 * on. Rows are found by their label in the sample, so it may grow around them.
 *
 * Demo build only (`card.ts` names the ids for the website's card).
 */
import { ANSWERS } from "../app/features.ts";
import type { World } from "../data/sample/memory.ts";
import type { MemberView, StaffView } from "../surface-nav.ts";

export type TeamId = "mara" | "ben";
/** The people of the sample a visitor can be, by their key in it. */
export const MEMBERS = ["jonas", "tess", "noor", "elif", "henrik", "tomasz", "oskar", "malte"] as const;
export type MemberId = (typeof MEMBERS)[number];
type Rest = (world: World) => string | null;
/** `as` null: a visitor who is not signed in. */
export type Side = { team: TeamId; view: StaffView; rest?: Rest } | { as: MemberId | null; view: MemberView; rest?: Rest };
export interface Story {
  id: string;
  /** The words that tell it (`demo.<words>.title`, `.a`, `.b`), where they are not under its own id. */
  words?: string;
  icon: "user-plus" | "message-square" | "calendar-days" | "door-open" | "megaphone" | "log-out" | "undo-2" | "flag" | "eye-off" | "scale" | "inbox" | "credit-card";
  sides: readonly [Side, Side];
  /** A moment worth skipping to, on the community's own clock. */
  later?: (world: World) => number;
}
const row = (label: string): Rest => (world) => world.idOf(label);
const HOUR = 3_600_000;

export const STORIES: readonly Story[] = [
  { id: "join", icon: "user-plus", sides: [{ as: null, view: "levels" }, { team: "mara", view: "members" }] },
  // Answering once the app offers it; reading and writing until then.
  ANSWERS
    ? { id: "talk", words: "answer", icon: "message-square", sides: [{ as: "jonas", view: "post", rest: row("post:p43") }, { as: "noor", view: "post", rest: row("post:p43") }] }
    : { id: "talk", icon: "message-square", sides: [{ as: "jonas", view: "space", rest: row("space:pier") }, { as: "noor", view: "home" }] },
  { id: "event", icon: "calendar-days", sides: [{ as: "tess", view: "event", rest: row("event:water") }, { team: "mara", view: "event", rest: row("event:water") }], later: (w) => w.instant(w.list("events").find((e) => e["@label"] === "event:water")!["starts_at"]!) - HOUR / 6 },
  { id: "letin", icon: "door-open", sides: [{ as: "malte", view: "home" }, { team: "ben", view: "approve" }] },
  { id: "write", icon: "megaphone", sides: [{ team: "ben", view: "write" }, { as: "jonas", view: "home" }] },
  { id: "cancel", icon: "log-out", sides: [{ as: "elif", view: "membership" }, { team: "ben", view: "member", rest: row("person:elif") }] },
  { id: "withdraw", icon: "undo-2", sides: [{ as: "noor", view: "membership" }, { team: "mara", view: "member", rest: row("person:noor") }] },
  { id: "late", icon: "credit-card", sides: [{ as: "henrik", view: "membership" }, { team: "mara", view: "member", rest: row("person:henrik") }] },
  { id: "report", icon: "flag", sides: [{ team: "ben", view: "report", rest: row("report:1") }, { as: "oskar", view: "decisions" }] },
  { id: "helper", icon: "eye-off", sides: [{ as: "tomasz", view: "reported" }, { team: "ben", view: "reports" }] },
  { id: "objection", icon: "scale", sides: [{ as: "oskar", view: "decisions" }, { team: "mara", view: "report", rest: (w) => `o-${w.idOf(w.list("objections").find((o) => o["person_id"] === "→person:oskar")!["@label"]!)}` }] },
  { id: "message", icon: "inbox", sides: [{ as: "henrik", view: "message", rest: row("thread:henrik") }, { team: "ben", view: "message", rest: row("thread:henrik") }] },
];
export const storyOf = (id: string | null): Story | null => STORIES.find((s) => s.id === id) ?? null;
