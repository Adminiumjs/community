/**
 * WHO SEES WHAT, written as data: every kind of person against every kind of space. The files `doors-*.contract.test.ts` make
 * their tests from it, and a new door behind the gate is one line in `READS` or `WRITES`.
 *
 *   ""    not there: in no list, by no number, in no file, no search, no e-mail
 *   "r"   read
 *   "rw"  read, and write what members write
 */
import type { Door } from "../data/core/port.ts";

export const SPACES = {
  open: { access: "all", door: "in" },
  /** Of the level the paying ones here have. */
  level: { access: "levels", door: "in" },
  /** Of another level. */
  dearer: { access: "levels", door: "in" },
  invited: { access: "invited", door: "in" },
  notices: { access: "all", door: "in", post_door: "shut", comment_door: "shut" },
  draft: { access: "all", door: "shut" },
  /** Of the level the paying ones have, and closed. */
  closed: { access: "levels", door: "shut" },
} as const;
export type SpaceKey = keyof typeof SPACES;
type May = "" | "r" | "rw";

const FREE = { open: "rw", notices: "r" } as const;
const PAYING = { ...FREE, level: "rw" } as const;
export const EXPECTED = {
  visitor: {},
  account: {},
  waiting: {},
  refused: {},
  free: FREE,
  trial: PAYING,
  paying: PAYING,
  /** Bought without "start now": the level opens after fourteen days. */
  scheduled: FREE,
  ended: FREE,
  invited: { ...FREE, invited: "rw" },
  helper: { ...FREE, invited: "rw" },
  /** Was on the list, and was taken off it. */
  struck: FREE,
  /** Paused by the team, while a membership runs. */
  paused: { open: "r", notices: "r", level: "r" },
  /** Banned, while a membership runs. */
  banned: {},
  /** Wants to pay, and was never let in. */
  notin: {},
} satisfies Record<string, Partial<Record<SpaceKey, May>>>;
export type PersonKey = keyof typeof EXPECTED;
export const PEOPLE = Object.keys(EXPECTED) as PersonKey[];
export const may = (person: PersonKey, space: SpaceKey): May => (EXPECTED[person] as Partial<Record<SpaceKey, May>>)[space] ?? "";

/** What stands in each space, made by the team. */
export interface Things { space: string; post: string; event: string; collection: string; item: string; comment: string; helper: string }

/** Every door that shows something of a space: its rows' space (or their own number), and one row of it by its number. */
export const READS: { door: Door; column: string; of: keyof Things }[] = [
  { door: "inside", column: "id", of: "space" },
  { door: "feed", column: "id", of: "post" },
  { door: "one_post", column: "id", of: "post" },
  { door: "pinned", column: "id", of: "post" },
  { door: "comments", column: "id", of: "comment" },
  { door: "helpers", column: "id", of: "helper" },
  { door: "events", column: "id", of: "event" },
  { door: "call", column: "id", of: "event" },
  { door: "collections", column: "id", of: "collection" },
  { door: "library_items", column: "id", of: "item" },
];
/** The files behind the gate, and the pictures, which open by an address: a door, its row and the column that holds them. */
export const FILES: { door: Door; of: keyof Things; column: string }[] = [
  { door: "inside", of: "space", column: "picture" },
  { door: "feed", of: "post", column: "pictures" },
  { door: "one_post", of: "post", column: "files" },
  { door: "pinned", of: "post", column: "pictures" },
  { door: "library_items", of: "item", column: "file" },
  { door: "library_items", of: "item", column: "picture" },
];
type Values = Record<string, unknown>;
/** What members write. `open` is what the space itself must allow besides. */
export const WRITES: { door: Door; needs: "r" | "rw"; values: (t: Things) => Values; shutIn?: SpaceKey[] }[] = [
  { door: "write_post", needs: "rw", values: (t) => ({ space_id: t.space, kind: "post", title: "Mine", body: "Words" }) },
  { door: "write_answer", needs: "rw", values: (t) => ({ space_id: t.space, post_id: t.post, body: "An answer" }) },
  // A space where only the team writes still takes a heart, a follow and a yes to its event.
  { door: "likes", needs: "rw", values: (t) => ({ space_id: t.space, target: "post", post_id: t.post }) },
  { door: "event_replies", needs: "rw", values: (t) => ({ space_id: t.space, event_id: t.event }) },
  { door: "follows", needs: "r", values: (t) => ({ space_id: t.space, post_id: t.post }) },
  { door: "report", needs: "r", values: (t) => ({ space_id: t.space, target: "post", post_id: t.post, reason: "spam" }) },
];
/** Whether this person's write at this door goes through. */
export function writes(person: PersonKey, space: SpaceKey, door: Door): boolean {
  const seen = may(person, space);
  const entry = WRITES.find((w) => w.door === door)!;
  if (seen === "") return false;
  if (entry.needs === "r") return true;
  // Paused by the team: reads, and writes nothing.
  if (person === "paused") return false;
  return door === "write_post" || door === "write_answer" ? seen === "rw" : true;
}
