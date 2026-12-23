/**
 * The team's role, kept by Adminium on every read and write. The owner is the install's admin and needs none.
 *
 *   team   spaces, posts, events, the library, letting people in, every decision, writing to members; sees memberships and may
 *          stop a renewal. No price, no refund, no membership ended before its time, no export, no report by the police, no
 *          setting of law or money.
 *
 * A helper is a member named for a space (`space_people.role`) and has no staff account. Nobody on the staff reads whom a
 * member hides from their own view. `by-decision` is held by nobody: the moves only a decision or a quick hiding makes.
 */
import type { Column } from "./columns.ts";
import { PAGE_TABLES } from "./pages.ts";
import { NOBODY, TEAM_ROLE } from "./role-keys.ts";
import { DECIDED, SETTLED } from "./tables/order.ts";
import { TABLES } from "./tables.ts";

type Action = "read" | "create" | "update" | "delete" | "read_pii";
type Limit = Record<string, unknown>;
const grant = (table: string, ...actions: Action[]) => actions.map((action) => `table:@${table}:${action}`);
const columnsOf = (table: string): Column[] => TABLES.find((t) => t.ref === table)!.columns;

/** What the team reads and never writes. */
const READS = ["settings", "house_rules", "levels", "level_spaces", "offer_copies", "memberships", "membership_periods", "membership_pauses", "serious_requests", "withdrawals", "change_notices", "notice_levels", "join_answers", "likes", "mentions", "follows", "outbox"];
const WRITES: Record<string, Action[]> = {
  team: ["read", "update"],
  people: ["read"],
  admissions: ["read", "update", "delete"],
  profiles: ["read"],
  join_questions: ["read", "create", "update"],
  invitations: ["read", "create", "update"],
  invite_list: ["read", "create", "update", "delete"],
  spaces: ["read", "create", "update"],
  space_people: ["read", "create", "update"],
  posts: ["read", "create", "update"],
  comments: ["read", "create", "update"],
  events: ["read", "create", "update", "delete"],
  event_replies: ["read", "update"],
  collections: ["read", "create", "update", "delete"],
  library_items: ["read", "create", "update", "delete"],
  reports: ["read", "create", "update"],
  hides: ["read", "create"],
  decisions: ["read", "create", "update"],
  objections: ["read", "update"],
  threads: ["read", "create", "update"],
  thread_messages: ["read", "create", "update"],
};
/** Whose names and addresses the team reads: the people it answers. */
const PII = ["people", "admissions", "memberships", "invite_list", "reports", "outbox"];

/** Columns Adminium works out are nobody's to write. */
const WORKED_OUT = new Set(["copy", "formula", "rollup", "stamp", "code", "linkBy", "lookup", "sequence"]);
const workedOut = (c: Column) => Object.keys(c.rules ?? {}).some((rule) => WORKED_OUT.has(rule));
const ownWords = (table: string, but: string[] = []) => {
  for (const c of but) if (!columnsOf(table).some((column) => column.ref === c)) throw new Error(`${table} has no column "${c}"`);
  return columnsOf(table).filter((c) => c.role === undefined && !workedOut(c) && !but.includes(c.ref)).map((c) => c.ref);
};

const NOT_POLICE = { reach: "all", while: { column: "source", in: ["member", "outside"] } };
/** What they wrote themselves: whose a row is stands in `belongs.ts`. */
const OWN = { reach: "own" };
/** Every column but these. */
const allBut = (table: string, hidden: string[]) => columnsOf(table).map((c) => c.ref).filter((c) => !hidden.includes(c));

/** Made by the team, said so, and never in a member's name. */
const BY_TEAM = { creatableValues: { by_team: [true] } };

/** What became of the money is said by whoever settled it. */
const OWNERS_WORD = SETTLED.filter((c) => c !== "settled_at");

const TAKES_BACK = { state: ["taken_back"] };

const TEAM_LIMITS: Record<string, Limit> = {
  // Their own card; who signs in as whom is the owner's.
  team: { rows: { update: OWN }, writable: ["name", "picture", "about"] },
  // A yes or no reaches only somebody who asked: every other move of an admission is a decision's (`states.ts`).
  admissions: { writable: ["state", "refusal_note", "staff_note"], writableValues: { state: ["applied", "active", "refused"] } },
  // A place for somebody who waits for one, or none; and the place of somebody banned is free again. No other yes is the team's to say.
  event_replies: { writable: ["state"], writableFrom: { state: ["waiting", "coming"] }, writableValues: { state: ["coming", "not_coming"] } },
  // How many reports are open counts orders by the police too, so the team reads that there is one, not how many.
  // Nobody's words are somebody else's to change, a member's or a colleague's: only the owner may. Their own they take back.
  posts: { rows: { update: OWN }, readable: allBut("posts", ["open_reports"]), creatable: ownWords("posts", ["person_id", "state", "helpful_id"]), ...BY_TEAM, writable: ["pinned_at", "helpful_id", "title", "body", "pictures", "picture_words", "files", "film_link", "tell_all", "state"], writableValues: TAKES_BACK },
  comments: { rows: { update: OWN }, readable: allBut("comments", ["open_reports"]), creatable: ownWords("comments", ["person_id", "state"]), ...BY_TEAM, writable: ["body", "picture", "picture_words", "state"], writableValues: TAKES_BACK },
  // An order by the police is the owner's to type in, to read and to decide. A report from outside carries a link: whoever
  // looks at it says what it is about, until it is decided.
  reports: { rows: { read: NOT_POLICE, update: NOT_POLICE }, creatable: ownWords("reports", ["state", "acted", "reporter_id"]), creatableValues: { source: ["outside"] }, writable: ["state", "acted", "target", "space_id", "post_id", "comment_id", "profile_id"] },
  hides: { creatable: ["space_id", "target", "post_id", "comment_id", "reason", "rule"] },
  // Any decision; for the money of somebody banned only the wish that needs no refund.
  decisions: { creatable: ownWords("decisions", ["state", ...OWNERS_WORD]), writable: ownWords("decisions", OWNERS_WORD), writableValues: { state: DECIDED } },
  objections: { writable: ["answer", "state"] },
  thread_messages: { creatable: ["thread_id", "person_id", "team_id", "from_team", "body"], creatableValues: { from_team: [true] }, writable: ["read_at"] },
};

const TEAM_TABLES = [...READS, ...Object.keys(WRITES)];
const TEAM_PERMISSIONS = [
  "app:@:staff",
  // A gate reads these tables, so letting somebody in or onto a list asks for this.
  "holds:@:enrol",
  "memberships:@:manage",
  ...READS.flatMap((t) => grant(t, "read")),
  ...Object.entries(WRITES).flatMap(([t, actions]) => grant(t, ...actions)),
  ...PII.flatMap((t) => grant(t, "read_pii")),
  ...Object.entries(PAGE_TABLES).filter(([, table]) => TEAM_TABLES.includes(table)).map(([ref]) => `page:@${ref}:view`),
];

const limited = (permissions: string[], limits: Record<string, Limit>): Record<string, Limit> => {
  const out: Record<string, Limit> = { ...limits };
  for (const t of TABLES) {
    if (!permissions.includes(`table:@${t.ref}:update`) || out[t.ref]?.["writable"] !== undefined || !t.columns.some(workedOut)) continue;
    out[t.ref] = { ...out[t.ref], writable: ownWords(t.ref) };
  }
  return out;
};

export const ROLES = [
  { key: TEAM_ROLE, secondFactor: true, name: "Team", permissions: TEAM_PERMISSIONS, limits: limited(TEAM_PERMISSIONS, TEAM_LIMITS) },
  { key: NOBODY, name: "Only by a decision (give this to nobody)", permissions: ["app:@:staff"] },
];
