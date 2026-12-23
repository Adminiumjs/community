/**
 * People: who signs in, who was let in, and what others see of them.
 *
 *   - `people` is the account. Signing in works without having been let in: somebody refused or banned still reaches their
 *     contract, the decision about them and their data.
 *   - `admissions` is the key to every space, one row a person. A browser may make one; it holds nothing until `let_in_at`
 *     is filled, and no browser can fill it.
 *   - `profiles` is the name card. It lives in the members' space, so the member list has the same gate as every space.
 */
import { at, bool, choice, copied, createdAt, date, fk, followed, id, int, OPEN_WORDS, opt, picture, setting, stampNow, table, text, type Table } from "../columns.ts";
import { l } from "../labels.ts";
import { JOINING } from "./setup.ts";

export const ADMISSION_STATES = { applied: "Asked to join", active: "Member", refused: "Not let in", paused: "Paused by the team", banned: "Banned", left: "Left" };

export const PEOPLE_TABLE: Table = table(
  "people",
  "Person",
  "People",
  [
    id,
    createdAt,
    // Both are empty only after "delete my account".
    text("name", 80, "Name", { ...opt, semantic: "name", rules: { personal: true } }),
    text("email", 254, "E-mail", { ...opt, unique: true, semantic: "email", rules: { validation: { format: "email" }, normalize: "email" } }),
    text("language", 16, "Language", opt),
    text("time_zone", 64, "Time zone", opt),
    bool("adult", "Says they are 18 or older", false),
    at("adult_at", "Said so", { ...opt, rules: stampNow("adult", [true], { strict: true }) }),
    // Empty until asked: neither answer is chosen for anybody.
    { ref: "weekly_ok", type: "bool", nullable: true, label: l("Wants the weekly e-mail") },
    at("weekly_asked_at", "Asked about the weekly e-mail", opt),
    // ── one switch an e-mail ──
    bool("reply_mails", "E-mail: a reply to me", true),
    bool("mention_mails", "E-mail: somebody names me", true),
    bool("announce_mails", "E-mail: news from the team", true),
    bool("event_mails", "E-mail: events I said yes to", true),
    bool("recording_mails", "E-mail: a recording is there", true),
    int("posts_made", "Posts", { default: 0, rules: { rollup: { from: "posts", via: "person_id", count: true } } }),
    int("answers_made", "Answers", { default: 0, rules: { rollup: { from: "comments", via: "person_id", count: true } } }),
    // How the admission stands, so that a list of people is narrowed and ordered by one question. No gate reads it.
    choice("standing", "Status", ADMISSION_STATES, { ...opt, rules: { rollup: { from: "admissions", via: "person_id", latest: { of: "state", by: "created_at" } } } }),
    // The page counts a visit; Adminium writes when it was. What the visit before saw is the page's to remember.
    int("visit", "Visit", { default: 0 }),
    at("seen_at", "Last here", { ...opt, rules: { stamp: { set: "now", on: { columns: ["visit"] } } } }),
    at("seen_before", "Here before that", opt),
    at("forgotten_at", "Account deleted", opt),
  ],
  { keyField: "name" },
);

/** An address typed to sign in: finds the person or makes one, and answers the same either way. */
export const SIGN_UPS: Table = table("sign_ups", "Sign-in asked for", "Sign-ins asked for", [
  id,
  createdAt,
  text("email", 254, "E-mail", { semantic: "email", rules: { validation: { format: "email" }, normalize: "email" } }),
  text("language", 16, "Language", opt),
  fk("person_id", "people", "Person", true),
]);

export const ADMISSIONS: Table = table(
  "admissions",
  "Admission",
  "Admissions",
  [
    id,
    createdAt,
    fk("person_id", "people", "Person", false, { unique: true }),
    choice("state", "Status", ADMISSION_STATES, { default: "applied", tones: { applied: "info", active: "pos", refused: "neutral", paused: "warn", banned: "danger", left: "neutral" } }),
    // No preset: what a browser makes opens nothing.
    at("let_in_at", "Let in", { ...opt, rules: stampNow("state", ["active"], { strict: true }) }),
    // Two constants the gate reads, never written: which doors this admission opens, and which spaces are open to it.
    choice("door", "Which doors it opens", { in: "Open" }, { default: "in" }),
    choice("opens", "Opens spaces for", { all: "Everybody" }, { default: "all" }),
    choice("asked_way", "Joined while", JOINING, { ...opt, rules: { default: { from: setting("joining") } } }),
    text("invitation_code", 16, "Invitation code", { ...opt, rules: { normalize: "code" } }),
    fk("invitation_id", "invitations", "Invitation", true, { rules: { lookup: { from: "invitation_code", table: "invitations", column: "code", where: [{ column: "open", eq: 1 }] } } }),
    fk("wants_level_id", "levels", "Wants the level", true),
    int("rules_version", "House rules agreed to (version)"),
    // The end of the newest pause a decision gave.
    date("paused_until", "Paused until", { ...opt, rules: { rollup: { from: "decisions", via: "admission_id", latest: { of: "until", by: "given_at" }, where: { column: "state", eq: "paused" } } } }),
    at("forgotten_at", "Account deleted", { ...opt, rules: followed("person_id", "forgotten_at") }),
    bool("announce_mails", "E-mail: news from the team", true, { rules: followed("person_id", "announce_mails") }),
    text("decided_by", 64, "Decided by", { ...opt, rules: { stamp: { set: "user-id", on: { column: "state", values: ["active", "refused"] } } } }),
    text("refusal_note", 300, "A sentence to the person", { ...opt, rules: OPEN_WORDS }),
    // What the team remembers about somebody. On no page of the member; the copy of one's own data has it, as the law wants.
    text("staff_note", 1000, "Notes, only the team sees this", { ...opt, rules: { personal: true } }),
    at("refused_at", "Not let in", { ...opt, rules: stampNow("state", ["refused"], { strict: true, clearOnBack: true }) }),
    // Which of the two was said. A pause and its end leave it as it is, so they are no second yes.
    int("said_mark", "What was decided (1 no, 2 yes)", { default: 0, rules: { formula: { if: [{ isNull: "refused_at" }, { if: [{ isNull: "let_in_at" }, 0, 2] }, 1] } } }),
    // How long the answers to the questions while joining are kept: the community says it for whoever came in; a request that was
    // refused goes whole, ninety days after the no. It hangs on the mark and not on the state: the mark is worked out once the
    // moment of the yes or the no stands in the row, and the day is counted from that moment.
    at("answers_until", "Answers deleted from", {
      ...opt,
      rules: {
        stamp: {
          set: { moment: { column: "refused_at", time: "00:00", plus: { days: 90 }, or: [{ column: "let_in_at", time: "00:00", plus: { days: setting("answers_days") } }] } },
          on: { column: "said_mark", values: [1, 2] },
          strict: true,
        },
      },
    }),
    at("banned_at", "Banned", { ...opt, rules: stampNow("state", ["banned"], { strict: true }) }),
    at("left_at", "Left", { ...opt, rules: stampNow("state", ["left"], { strict: true }) }),
  ],
  { indexes: [["state", "created_at"]] },
);

export const PROFILES: Table = table(
  "profiles",
  "Name card",
  "Name cards",
  [
    id,
    createdAt,
    fk("person_id", "people", "Person", false, { unique: true }),
    // The members' space: its gate is the gate of the member list. Never sent by a browser.
    fk("space_id", "spaces", "Space", true, { rules: { default: { from: setting("members_space_id") } } }),
    fk("admission_id", "admissions", "Admission", true, { rules: { linkable: { same: [{ column: "person_id", as: "person_id" }] } } }),
    choice("admission_state", "Status", ADMISSION_STATES, { ...opt, rules: followed("admission_id", "state") }),
    choice("state", "Card", { shown: "Shown", emptied: "Emptied by the team" }, { default: "shown", tones: { shown: "neutral", emptied: "danger" } }),
    // What a member calls themself here; the account's own name is never shown to members.
    text("name", 60, "Name on the card", { ...opt, rules: { ...OPEN_WORDS, plainText: { digits: 4, max: 60 } } }),
    picture("picture", "Picture"),
    text("about", 500, "About me", { ...opt, rules: OPEN_WORDS }),
    text("place", 80, "Where I am", { ...opt, rules: OPEN_WORDS }),
    text("ask_me", 160, "Ask me about", { ...opt, rules: OPEN_WORDS }),
    text("link", 300, "Link", { ...opt, rules: { ...OPEN_WORDS, validation: { format: "url" } } }),
    bool("listed", "In the member list", false),
    int("helped", "Most helpful answers", { default: 0, rules: { rollup: { from: "posts", via: "helped_profile_id", count: true } } }),
  ],
  { keyField: "name", indexes: [["space_id", "listed", "name"]] },
);

/**
 * Somebody a person would rather not see. Nobody else learns of it, the team included. They are named by their card, which is
 * what a member sees of others; whose card it is Adminium writes beside it, as posts name a person and no card.
 */
export const HIDDEN_PEOPLE: Table = table(
  "hidden_people",
  "Person hidden from a view",
  "People hidden from a view",
  [id, createdAt, fk("person_id", "people", "Who hides"), fk("profile_id", "profiles", "Whom"), fk("hidden_id", "people", "Person", true, { rules: copied("profile_id", "person_id") }), bool("on", "Hidden", true)],
  { unique: [["person_id", "profile_id"]] },
);

export const JOIN_QUESTIONS: Table = table(
  "join_questions",
  "Question while joining",
  "Questions while joining",
  [id, createdAt, text("question", 200, "Question", { rules: OPEN_WORDS }), bool("required", "Must be answered", false), int("position", "Position", { default: 0 }), bool("active", "Asked", true)],
  { keyField: "question" },
);

export const JOIN_ANSWERS: Table = table(
  "join_answers",
  "Answer while joining",
  "Answers while joining",
  [
    id,
    createdAt,
    fk("admission_id", "admissions", "Admission"),
    fk("person_id", "people", "Person", true, { rules: copied("admission_id", "person_id") }),
    fk("question_id", "join_questions", "Question"),
    text("question", 200, "As it was asked", { ...opt, rules: { ...OPEN_WORDS, ...copied("question_id", "question") } }),
    text("answer", 1000, "Answer", { rules: OPEN_WORDS }),
  ],
  { unique: [["admission_id", "question_id"]] },
);

export const INVITATIONS: Table = table(
  "invitations",
  "Invitation",
  "Invitations",
  [
    id,
    createdAt,
    text("label", 80, "What it is for", { rules: OPEN_WORDS }),
    text("code", 16, "Code", { ...opt, unique: true, rules: { code: { length: 10 } } }),
    fk("level_id", "levels", "Suggests the level", true),
    int("uses_most", "Works for so many people", { ...opt, rules: { validation: { min: 1, max: 10000 } } }),
    int("used", "Used", { default: 0, rules: { rollup: { from: "admissions", via: "invitation_id", count: true } } }),
    date("ends_on", "Works until", opt),
    choice("state", "Status", { active: "Works", over: "Over" }, { default: "active", tones: { active: "pos", over: "neutral" } }),
    // Works, and is not used up.
    int("open", "Can still be used", { default: 0, rules: { formula: { if: [{ and: [{ eq: ["state", "active"] }, { or: [{ isNull: "uses_most" }, { lt: ["used", "uses_most"] }] }] }, 1, 0] } } }),
  ],
  { keyField: "label" },
);

/** Addresses the creator brought along: each gets one invitation, no reminder, and nobody is made a member by it. */
export const INVITE_LIST: Table = table(
  "invite_list",
  "Invited person",
  "Invited people",
  [
    id,
    createdAt,
    text("email", 254, "E-mail", { semantic: "email", rules: { validation: { format: "email" }, normalize: "email" } }),
    text("name", 80, "Name", { ...opt, semantic: "name" }),
    fk("invitation_id", "invitations", "Invitation"),
    choice("basis", "Why you may write to them", { member_before: "They were members before", asked: "They asked to be told", customer: "They are customers" }),
    choice("state", "Status", { ready: "Ready to send", sent: "Sent", joined: "Joined", stopped: "Stopped" }, { default: "ready", tones: { ready: "info", sent: "neutral", joined: "pos", stopped: "neutral" } }),
    at("sent_at", "Sent at", { ...opt, rules: stampNow("state", ["sent"], { strict: true }) }),
    fk("person_id", "people", "Person", true, { rules: { linkBy: { table: "people", on: [{ column: "email", equals: "email" }] } } }),
  ],
  { keyField: "email", unique: [["invitation_id", "email"]] },
);

export const PEOPLE_TABLES: Table[] = [PEOPLE_TABLE, SIGN_UPS, ADMISSIONS, PROFILES, HIDDEN_PEOPLE, JOIN_QUESTIONS, JOIN_ANSWERS, INVITATIONS, INVITE_LIST];
