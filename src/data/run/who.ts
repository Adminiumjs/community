/**
 * WHO CAN SEE A SPACE, worked out for the team's page before and after a change, by the same three questions the gate asks
 * (`src/manifest/gate.ts`): was this person let in, is the space open, and does one of the three ways lead them there.
 *
 * What counts is what the gate reads, not what the space is called: a level's row opens a space whatever its `access` says,
 * and so does a name on its list. The contract test asks the doors as each kind of person and compares.
 */
import { idOf, str, type Row } from "../core/rows.ts";

export type Access = "all" | "levels" | "invited";
/** A membership's states while its level's spaces are open. */
export const RUNNING = ["trial", "active", "past_due", "ending"];
/** States in which somebody still has a contract for the level: a change of it is a change for them. */
export const BOUND = [...RUNNING, "paused", "scheduled"];
/** States in which the payment service may still take money: a sign-up whose pay page is open, and a payment made late, too. */
export const PAYING = [...BOUND, "pending", "lapsed"];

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

export const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? name;
