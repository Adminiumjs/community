/** What people write to the team, and every e-mail the community sends. */
import { at, bool, choice, clientKey, createdAt, fk, id, longText, OPEN_WORDS, opt, staffUser, table, text, type Column, type Table } from "../columns.ts";
import { MAIL_KINDS } from "../mail-kinds.ts";

export const THREADS: Table = table(
  "threads",
  "Conversation",
  "Conversations",
  [
    id,
    createdAt,
    fk("person_id", "people", "Person"),
    // "I want to leave because of this": names the notice of the change.
    fk("notice_id", "change_notices", "About the notice", true, { rules: { linkable: { where: [{ column: "state", eq: "sent" }] } } }),
    text("subject", 140, "Subject", { rules: OPEN_WORDS }),
    choice("state", "Status", { open: "Waiting for the team", answered: "Answered", closed: "Closed" }, { default: "open", tones: { open: "warn", answered: "pos", closed: "neutral" } }),
    staffUser("assigned_to", "Who answers", opt),
  ],
  { keyField: "subject", indexes: [["state", "created_at"], ["person_id", "created_at"]] },
);

export const THREAD_MESSAGES: Table = table(
  "thread_messages",
  "Message in a conversation",
  "Messages in conversations",
  [
    id,
    createdAt,
    // The conversation is this person's: nobody writes into somebody else's, whatever number they send.
    fk("thread_id", "threads", "Conversation", false, { rules: { linkable: { same: [{ column: "person_id", as: "person_id" }] } } }),
    // Set by the door it comes through: a member's own never says "team".
    bool("from_team", "From the team", false),
    fk("person_id", "people", "Person", true),
    fk("team_id", "team", "Team member", true),
    text("body", 4000, "Text", { rules: OPEN_WORDS }),
    at("read_at", "Read", opt),
  ],
  { indexes: [["thread_id", "created_at"]] },
);

/** What an e-mail may be about: the outbox's link columns, by the name a template uses. */
export const MAIL_LINKS: Record<string, [column: string, table: string, label: string]> = {
  post: ["post_id", "posts", "Post"],
  comment: ["comment_id", "comments", "Answer"],
  event: ["event_id", "events", "Event"],
  item: ["item_id", "library_items", "Library item"],
  hide: ["hide_id", "hides", "Quick hiding"],
  decision: ["decision_id", "decisions", "Decision"],
  objection: ["objection_id", "objections", "Objection"],
  report: ["report_id", "reports", "Report"],
  membership: ["membership_id", "memberships", "Membership"],
  period: ["period_id", "membership_periods", "Membership payment"],
  notice: ["notice_id", "change_notices", "Notice of a change"],
  rules: ["rules_id", "house_rules", "House rules"],
  admission: ["admission_id", "admissions", "Admission"],
  invite: ["invite_id", "invite_list", "Invited person"],
  message: ["message_id", "thread_messages", "Message in a conversation"],
  mention: ["mention_id", "mentions", "Mention"],
  declared: ["declared_id", "withdrawals", "Withdrawal, signed in"],
  withdrawal: ["withdrawal_id", "withdrawal_notices", "Withdrawal sent by form"],
};

export const OUTBOX: Table = table(
  "outbox",
  "Message",
  "Messages",
  [
    id,
    choice("kind", "Kind", MAIL_KINDS),
    fk("person_id", "people", "Goes to", true),
    ...Object.values(MAIL_LINKS).map(([column, to, label]): Column => fk(column, to, label, true)),
    text("to_address", 254, "Sent to", opt),
    text("language", 16, "Language", opt),
    choice("status", "Status", { queued: "Waiting to go", held: "Held", sent: "Sent", failed: "Couldn't send", skipped: "Not sent" }, {
      default: "queued",
      tones: { queued: "info", held: "warn", sent: "pos", failed: "danger", skipped: "neutral" },
    }),
    text("error", 300, "Why", opt),
    text("skip_reason", 40, "Why not sent", opt),
    text("subject_override", 300, "Subject sent", opt),
    longText("body_override", "Words sent"),
    at("due_at", "Due at", opt),
    at("sent_at", "Sent at", opt),
    text("repeat_key", 64, "Repeat key", opt),
    text("was", 1000, "Before the change", opt),
    clientKey,
    createdAt,
  ],
);

export const MAIL_TABLES: Table[] = [THREADS, THREAD_MESSAGES, OUTBOX];
