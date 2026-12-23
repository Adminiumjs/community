/**
 * The one gate every space stands behind, in the same words for every list, picture, link and write.
 *
 * Three questions, and all must be a yes:
 *
 *   1. Was this person let in, and are they still in? (`admissions`: `let_in_at` filled, the state active, or paused for reading)
 *   2. Is the space open at all? (`spaces.door` is `in`; a draft or a closed space is shut for everybody)
 *   3. Does this person have this space? One way is enough: it is open to all, their running membership's level opens it, or
 *      their name is on its list.
 *
 * `requires` is asked on top of every way in, so a ban shuts everything at once, also while a membership still runs. No
 * public door writes a table this reads, but the admission itself, which holds nothing until Adminium fills `let_in_at`.
 */
type Row = "space_id" | "id";

/** A member, or somebody the team has paused: they may still read. */
export const READ = ["active", "paused"];
export const WRITE = ["active"];

export const LET_IN = { column: "let_in_at", empty: false };
const stateIn = (states: string[]) => ({ column: "state", in: states });

/** Only a space whose `needs` says `in`, which only an admission that is let in carries. */
const open = (row: Row, needs: string, may: string[]) => ({ table: "spaces", column: "id", row, needs, done: { table: "admissions", by: "person_id", column: "door", where: [LET_IN, stateIn(may)] } });

export const gate = (row: Row, may: string[]) => ({
  membership: { table: "memberships", cover: { table: "level_spaces", plan: "level_id", column: "space_id", row } },
  rows: [
    // open to all: the constant "all" on the admission finds the spaces whose access is "all"
    { table: "admissions", by: "person_id", where: [LET_IN, stateIn(READ)], match: { column: "opens", row, through: [{ table: "spaces", from: "access", to: "id" }] } },
    // on its list, as a member or a helper
    { table: "space_people", by: "person_id", where: [{ column: "left_at", empty: true }], match: { column: "space_id", row } },
  ],
  requires: [open(row, "door", may)],
});

/** Writing also needs the space's own switch. Asked here and not of the table, which would stop the team as well. */
export const writes = (switches: "post_door" | "comment_door") => {
  const g = gate("space_id", WRITE);
  return { ...g, requires: [...g.requires, open("space_id", switches, WRITE)] };
};
/** The same gate for a change of one's own row. */
export const changes = { ...gate("space_id", WRITE), changes: true };

/** A named helper, in the spaces they keep order in, let in and not paused. */
export const helperGate = (row: Row) => ({
  rows: [{ table: "space_people", by: "person_id", where: [{ column: "role", in: ["helper"] }, { column: "left_at", empty: true }], match: { column: "space_id", row } }],
  requires: [open(row, "door", WRITE)],
});

/** Let in, whatever the space: what the app itself tells its members. */
export const inside = { rows: [{ table: "admissions", by: "person_id", where: [LET_IN, stateIn(READ)] }] };
/** A person who is in, as an e-mail or a calendar finds them. */
export const IN_NOW = { table: "admissions", from: "person_id", to: "person_id", where: [stateIn(READ), LET_IN] };
