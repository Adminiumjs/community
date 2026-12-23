/**
 * Keeping order: a report, the quick hiding by a named helper, the team's decision, and the objection to either.
 *
 * Every decision has a reason and is made once. What it does to a post, an admission or a card happens in the same write
 * (`states.ts`), so nothing depends on a page that was closed halfway.
 */
import { at, bool, choice, copied, createdAt, date, fk, followed, id, int, longText, money, OPEN_WORDS, opt, sameSpace, setting, stampNow, table, text, type Table } from "../columns.ts";
import { MEMBER_STATUSES } from "./selling.ts";
import { target } from "./talk.ts";

export const REPORT_REASONS = { illegal: "Against the law", intimate: "Intimate pictures", copyright: "Somebody else's work", about_me: "It is about me", rude: "Rude or hurtful", spam: "Advertising", off_topic: "Does not belong here", other: "Something else" };
/** Every reason but the one with a shorter deadline of its own. */
const USUAL = Object.keys(REPORT_REASONS).filter((r) => r !== "intimate");
const after = (minutes: number | Record<string, unknown>, unit: "minutes" | "days" = "minutes") => ({ moment: { column: "received_at", plus: { [unit]: minutes } } });

export const REPORTS: Table = table(
  "reports",
  "Report",
  "Reports",
  [
    id,
    createdAt,
    text("ref", 12, "Reference", { ...opt, unique: true, rules: { code: { prefix: "R-", length: 6 } } }),
    at("received_at", "Received", { ...opt, rules: { stamp: { set: "now", on: "create" } } }),
    // Each door sets its own; an order by the police is typed in by the team.
    choice("source", "From", { member: "A member", outside: "Somebody outside", police: "The police or a court" }, { default: "outside", tones: { member: "neutral", outside: "neutral", police: "danger" } }),
    choice("target", "About", { post: "Post", comment: "Answer", card: "Name card" }, opt),
    fk("space_id", "spaces", "Space", true),
    fk("post_id", "posts", "Post", true, { rules: { ...sameSpace(), requiredWhen: { column: "target", in: ["post"] } } }),
    fk("comment_id", "comments", "Answer", true, { rules: { ...sameSpace(), requiredWhen: { column: "target", in: ["comment"] } } }),
    fk("profile_id", "profiles", "Name card", true, { rules: { ...sameSpace(), requiredWhen: { column: "target", in: ["card"] } } }),
    // The words as they were when somebody reported them.
    text("quote_title", 140, "Title then", { ...opt, rules: { ...OPEN_WORDS, ...copied("post_id", "title") } }),
    text("quote_post", 10000, "Post then", { ...opt, rules: { ...OPEN_WORDS, ...copied("post_id", "body") } }),
    text("quote_comment", 5000, "Answer then", { ...opt, rules: { ...OPEN_WORDS, ...copied("comment_id", "body") } }),
    text("quote_card", 500, "Card then", { ...opt, rules: { ...OPEN_WORDS, ...copied("profile_id", "about") } }),
    fk("post_by", "people", "Post by", true, { rules: copied("post_id", "person_id") }),
    fk("comment_by", "people", "Answer by", true, { rules: copied("comment_id", "person_id") }),
    fk("card_of", "people", "Card of", true, { rules: copied("profile_id", "person_id") }),
    choice("reason", "Reason", REPORT_REASONS),
    text("note", 2000, "In their words", { ...opt, rules: OPEN_WORDS }),
    text("link", 500, "Link", { ...opt, rules: OPEN_WORDS }),
    fk("reporter_id", "people", "Reported by", true),
    text("reporter_email", 254, "Their e-mail", { ...opt, semantic: "email", rules: { validation: { format: "email" }, normalize: "email" } }),
    text("reporter_name", 80, "Their name", { ...opt, semantic: "name" }),
    text("language", 16, "Language", opt),
    bool("good_faith", "Says it is true, as far as they know", false),
    // Three deadlines; the first that is filled counts.
    at("due_police", "Decide by (police)", { ...opt, rules: { stamp: { set: after(60), on: { column: "source", values: ["police"] } } } }),
    at("due_intimate", "Decide by (intimate pictures)", { ...opt, rules: { stamp: { set: after(2880), on: { column: "reason", values: ["intimate"] } } } }),
    at("due_other", "Decide by", { ...opt, rules: { stamp: { set: after(setting("report_days"), "days"), on: { column: "reason", values: USUAL } } } }),
    at("half_due_police", "Remind at (police)", { ...opt, rules: { stamp: { set: after(30), on: { column: "source", values: ["police"] } } } }),
    at("half_due_intimate", "Remind at (intimate pictures)", { ...opt, rules: { stamp: { set: after(1440), on: { column: "reason", values: ["intimate"] } } } }),
    at("half_due_other", "Remind at", { ...opt, rules: { stamp: { set: { moment: { column: "due_other", minus: { days: 1 } } }, on: { columns: ["due_other"] } } } }),
    // Half of the time is gone: the team is told once more.
    bool("reminded", "Reminded", false),
    choice("state", "Status", { open: "Open", decided: "Decided" }, { default: "open", tones: { open: "warn", decided: "neutral" } }),
    // Said to whoever reported it: whether something was done, never what.
    bool("acted", "Something was done", false),
    at("decided_at", "Decided", { ...opt, rules: stampNow("state", ["decided"], { strict: true }) }),
  ],
  { keyField: "ref", indexes: [["state", "due_other"]] },
);

/** The quick step: a helper, or the team, hides at once and says why. Made, never changed. */
export const HIDES: Table = table(
  "hides",
  "Quick hiding",
  "Quick hidings",
  [
    id,
    createdAt,
    fk("space_id", "spaces", "Space"),
    ...target([{ column: "by_team", eq: false }, { column: "state", eq: "shown" }]),
    text("reason", 300, "Reason", { rules: OPEN_WORDS }),
    text("rule", 300, "House rule", { ...opt, rules: OPEN_WORDS }),
    fk("helper_id", "people", "Hidden by the helper", true),
    text("by_user", 64, "Hidden by", { ...opt, rules: { stamp: { set: "user-id", on: "create" } } }),
    fk("post_author_id", "people", "Post by", true, { rules: copied("post_id", "person_id") }),
    fk("comment_author_id", "people", "Answer by", true, { rules: copied("comment_id", "person_id") }),
  ],
  { indexes: [["space_id", "created_at"]] },
);

export const DECISION_STATES = {
  draft: "Draft",
  no_action: "Nothing follows",
  kept_hidden: "Stays hidden",
  put_back: "Put back",
  removed: "Removed",
  warned: "Warned",
  paused: "Paused",
  banned: "Banned",
  lifted: "Lifted",
  card_emptied: "Card emptied",
};
export const DECIDED = Object.keys(DECISION_STATES).filter((s) => s !== "draft");

/** Written after the decision, by the owner alone. */
export const SETTLED = ["settled", "settled_sum", "settled_reason", "settled_at"];

export const DECISIONS: Table = table(
  "decisions",
  "Decision",
  "Decisions",
  [
    id,
    createdAt,
    text("ref", 12, "Reference", { ...opt, unique: true, rules: { code: { prefix: "D-", length: 6 } } }),
    fk("report_id", "reports", "Report", true),
    fk("person_id", "people", "About", true),
    // Filled when the person is somebody of the team (`team.person_id`).
    fk("team_id", "team", "Of the team", true, { rules: { linkBy: { table: "team", on: [{ column: "person_id", equals: "person_id" }] } } }),
    fk("admission_id", "admissions", "Admission", true, { rules: { linkable: { same: [{ column: "person_id", as: "person_id" }] } } }),
    fk("membership_id", "memberships", "Membership that runs", true, { rules: { linkable: { same: [{ column: "person_id", as: "person_id" }] } } }),
    fk("post_id", "posts", "Post", true),
    fk("comment_id", "comments", "Answer", true),
    fk("profile_id", "profiles", "Name card", true),
    choice("basis", "Against", { law: "The law", rules: "The house rules" }, { default: "rules" }),
    text("rule", 300, "Which law or which rule", { ...opt, rules: OPEN_WORDS }),
    int("rules_version", "House rules (version)", opt),
    text("reason", 1000, "Reason", { ...opt, rules: OPEN_WORDS }),
    int("days", "Pause for (days)", { ...opt, rules: { validation: { min: 1, max: 30 } } }),
    at("given_at", "Decided", { ...opt, rules: stampNow("state", DECIDED, { strict: true }) }),
    date("until", "Paused until", { ...opt, rules: { stamp: { set: { addDays: { date: "given_at", days: "days" } }, on: { column: "state", values: ["paused"] } } } }),
    choice("membership_status", "Membership is", MEMBER_STATUSES, { ...opt, rules: followed("membership_id", "status") }),
    bool("reminded", "Owner reminded", false),
    // What should happen to the money of somebody banned while a membership runs. A wish: whether it is settled is read
    // from the membership.
    bool("was_member", "A membership ran", false),
    choice("money", "The money", { nothing_runs: "No membership runs", end_refund: "End now, unused days back", end_no_refund: "End now, nothing back", keep: "Runs out, not renewed" }, { ...opt, rules: { requiredWhen: { column: "was_member", in: [true] } } }),
    // What became of it, written by whoever may settle money: given back with the sum, or kept with the reason. The person is told.
    choice("settled", "The money is settled", { refunded: "Given back", kept: "Kept" }, opt),
    money("settled_sum", "Given back", { ...opt, rules: { requiredWhen: { column: "settled", in: ["refunded"] }, validation: { min: 0 } } }),
    text("settled_reason", 500, "Why it is kept", { ...opt, rules: { ...OPEN_WORDS, requiredWhen: { column: "settled", in: ["kept"] } } }),
    at("settled_at", "Settled", { ...opt, rules: stampNow("settled", ["refunded", "kept"], { strict: true }) }),
    at("banned_again_at", "Remind the owner", { ...opt, rules: { stamp: { set: { moment: { column: "given_at", plus: { days: 2 } } }, on: { column: "state", values: ["banned"] } } } }),
    text("by_user", 64, "Decided by", { ...opt, rules: { stamp: { set: "user-id", on: { column: "state", values: DECIDED } } } }),
    choice("state", "Decision", DECISION_STATES, { default: "draft", tones: { draft: "neutral", no_action: "neutral", kept_hidden: "warn", put_back: "pos", removed: "danger", warned: "warn", paused: "warn", banned: "danger", lifted: "pos", card_emptied: "danger" } }),
  ],
  { keyField: "ref", indexes: [["person_id", "given_at"]] },
);

export const OBJECTIONS: Table = table(
  "objections",
  "Objection",
  "Objections",
  [
    id,
    createdAt,
    choice("target", "Against", { hide: "A quick hiding", decision: "A decision" }),
    fk("post_hide_id", "hides", "Hidden post", true, { rules: { linkable: { same: [{ column: "post_author_id", as: "person_id" }] } }, unique: true }),
    fk("comment_hide_id", "hides", "Hidden answer", true, { rules: { linkable: { same: [{ column: "comment_author_id", as: "person_id" }] } }, unique: true }),
    fk("decision_id", "decisions", "Decision", true, { rules: { requiredWhen: { column: "target", in: ["decision"] }, linkable: { where: [{ column: "state", in: DECIDED }], same: [{ column: "person_id", as: "person_id" }] } }, unique: true }),
    fk("person_id", "people", "Person"),
    longText("text", "In their words", { rules: OPEN_WORDS }),
    text("answer", 1000, "Answer", { ...opt, rules: OPEN_WORDS }),
    text("by_user", 64, "Answered by", { ...opt, rules: { stamp: { set: "user-id", on: { column: "state", values: ["upheld", "kept"] } } } }),
    at("answered_at", "Answered", { ...opt, rules: stampNow("state", ["upheld", "kept"], { strict: true }) }),
    choice("state", "Status", { open: "Open", upheld: "They were right", kept: "The decision stands" }, { default: "open", tones: { open: "warn", upheld: "pos", kept: "neutral" } }),
  ],
  { indexes: [["person_id", "created_at"]] },
);

export const ORDER_TABLES: Table[] = [REPORTS, HIDES, DECISIONS, OBJECTIONS];
