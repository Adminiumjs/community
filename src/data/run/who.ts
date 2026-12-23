/**
 * WHO CAN SEE A SPACE, worked out for the team's page before and after a change, by the same three questions the gate asks
 * (`src/manifest/gate.ts`): was this person let in, is the space open, and does one of the three ways lead them there.
 *
 * What counts is what the gate reads, not what the space is called: a level's row opens a space whatever its `access` says,
 * and so does a name on its list. The contract test asks the doors as each kind of person and compares.
 */
import type { TeamPort } from "../../staff/port.ts";
import { idOf, str, type Row } from "../core/rows.ts";

export type Access = "all" | "levels" | "invited";
/** A membership's states while its level's spaces are open. */
export const RUNNING = ["trial", "active", "past_due", "ending"];
/** States in which somebody still has a contract for the level: a change of it is a change for them. */
export const BOUND = [...RUNNING, "paused", "scheduled"];

export interface Someone {
  id: string;
  /** As members know them, else as they signed in; null when there is no name at all. */
  name: string | null;
  /** Their name card, where they have one. */
  cardId: string | null;
  admissionId: string;
  /** Let in; `paused` by the team may still read. */
  state: "in" | "paused";
  /** The levels that are open to them now. */
  levels: string[];
  /** Where their name is on the list. */
  lists: string[];
}
export interface SpaceRules {
  /** Null: not made yet. */
  id: string | null;
  access: Access;
  open: boolean;
  /** Members may start posts, and may answer. */
  posts: boolean;
  answers: boolean;
  /** The levels that open it. */
  levels: string[];
}
export const onList = (p: Someone, s: SpaceRules): boolean => s.id !== null && p.lists.includes(s.id);
export const sees = (p: Someone, s: SpaceRules): boolean => s.open && (s.access === "all" || p.levels.some((l) => s.levels.includes(l)) || onList(p, s));
export const mayPost = (p: Someone, s: SpaceRules): boolean => sees(p, s) && p.state === "in" && s.posts;
export const mayAnswer = (p: Someone, s: SpaceRules): boolean => sees(p, s) && p.state === "in" && s.answers;

export interface Seen { see: Someone[]; not: Someone[]; post: number; answer: number }
export function whoSees(people: readonly Someone[], space: SpaceRules): Seen {
  const see = people.filter((p) => sees(p, space));
  return { see, not: people.filter((p) => !sees(p, space)), post: see.filter((p) => mayPost(p, space)).length, answer: see.filter((p) => mayAnswer(p, space)).length };
}
/** What a change does to people: who can see it from then on, and who no longer can. */
export function whoMoves(people: readonly Someone[], before: SpaceRules, after: SpaceRules): { gain: Someone[]; lose: Someone[] } {
  return { gain: people.filter((p) => !sees(p, before) && sees(p, after)), lose: people.filter((p) => sees(p, before) && !sees(p, after)) };
}

export const rulesOf = (space: Row, opens: readonly Row[]): SpaceRules => {
  const id = String(space["id"]);
  return {
    id,
    access: (str(space["access"]) as Access | null) ?? "invited",
    open: space["door"] === "in",
    posts: space["post_door"] === "in",
    answers: space["comment_door"] === "in",
    levels: opens.filter((o) => idOf(o["space_id"]) === id).map((o) => String(o["level_id"])),
  };
};

/** Everybody who was let in and still is. Whoever waits, was refused, banned or has left sees no space at all. */
export async function readPeople(port: TeamPort): Promise<Someone[]> {
  const admissions = (await port.rows("admissions", { where: [{ column: "state", op: "in", value: ["active", "paused"] }] })).filter((a) => str(a["let_in_at"]) !== null);
  const [memberships, lists, cards, people] = await Promise.all([
    port.rows("memberships", { where: [{ column: "status", op: "in", value: RUNNING }] }),
    port.rows("space_people"),
    port.rows("profiles"),
    port.rows("people"),
  ]);
  const card = new Map(cards.map((c) => [String(c["person_id"]), c]));
  const names = new Map(people.map((p) => [String(p["id"]), str(p["name"])]));
  return admissions
    .map((a): Someone => {
      const id = String(a["person_id"]);
      const own = card.get(id);
      return {
        id,
        name: str(own?.["name"]) ?? names.get(id) ?? null,
        cardId: idOf(own?.["id"]),
        admissionId: String(a["id"]),
        state: a["state"] === "paused" ? "paused" : "in",
        levels: memberships.filter((m) => String(m["person_id"]) === id).map((m) => String(m["level_id"])),
        lists: lists.filter((l) => String(l["person_id"]) === id && (l["left_at"] ?? null) === null).map((l) => String(l["space_id"])),
      };
    })
    .sort((a, b) => (a.name ?? "\uffff").localeCompare(b.name ?? "\uffff"));
}
export const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? name;
