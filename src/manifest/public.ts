/**
 * Every public door of the community: what a browser may read and write, each entry its own narrow one.
 *
 *   - Without signing in: what the community is and costs, joining, reporting, withdrawing.
 *   - About oneself: open also to somebody refused, banned or gone, and only ever one's own rows.
 *   - Behind the gate (`gate.ts`): everything in a space.
 *   - A named helper: which posts were reported in their spaces, and hiding one.
 *
 * What waits for a later Adminium is in `waits.ts`, with the entry each word goes into.
 */
import { withdrawEntry } from "@adminiumjs/legal-kit/manifest";

import { LANGUAGES } from "../i18n/languages.ts";
import { setting } from "./columns.ts";
import { changes, gate, helperGate, IN_NOW, inside, READ, WRITE, writes } from "./gate.ts";

export type Entry = Record<string, unknown> & { table: string; name?: string; methods: string[] };

const eq = (column: string, value: string | number | boolean) => ({ column, op: "eq", value });
const active = [eq("active", true)];
const shown = [eq("state", "shown")];
/** Posts, without the empty ones that somebody who left took with them (`tables/talk.ts`: gone). */
const standing = [...shown, eq("gone", 0)];
const verified = { level: "verified" } as const;
const mine = (column = "person_id") => ({ claimedBy: { table: "people", column }, ...verified });
const pages = (order: string, most = 50) => ({ pagination: { defaultLimit: 20, maxLimit: most, order } });
const newest = pages("created_at.desc");
const byPosition = pages("position.asc", 100);
const EDIT_WINDOW = { before: { plus: { hours: setting("edit_hours") } } };

const POST = ["id", "space_id", "person_id", "card_id", "by_team", "team_id", "kind", "title", "body", "pictures", "picture_words", "files", "film_link", "pinned_at", "state", "created_at", "edited_at", "comments", "last_comment_at", "likes", "helpful_id", "helped_profile_id", "waiting"];
export const COMMENT = ["id", "space_id", "post_id", "answers_id", "person_id", "card_id", "by_team", "team_id", "body", "picture", "picture_words", "state", "created_at", "edited_at", "likes"];
/** What a member may read of a level, for the shop as for their own page. */
const LEVEL = ["id", "name", "description", "price", "period", "period_count", "trial_days", "joining_fee", "minimum_periods", "minimum_total", "notice_months", "max_periods", "pause_on", "pauses_a_year", "pause_min_periods", "pause_max_periods", "pause_notice_days", "pause_moves_term", "sort", "offer_id"];
const CARD = ["id", "person_id", "name", "picture", "helped"];
const CARD_LISTED = [...CARD, "about", "place", "ask_me", "link", "created_at"];
/** A card of somebody who is in, and that the team has not emptied. */
const CARDS_IN = [{ column: "admission_state", op: "in", value: ["active", "paused"] }, eq("state", "shown")];

const SHOWN_WITH_POST = ["pictures", "picture_words", "files"];
const CARD_GOES = { table: "profiles", by: "person_id", empty: ["picture", "about", "place", "ask_me", "link"], set: { listed: false } };

export const PUBLIC_ACCESS: Entry[] = [
  // ── without signing in ──
  {
    table: "settings",
    methods: ["GET"],
    everySurface: true,
    select: ["id", "name", "tagline", "about", "logo", "cover", "accent", "look", "legal_name", "address", "email", "phone", "country", "currency", "vat_rate", "joining", "free_joining", "show_likes", "edit_hours", "weekly_on", "legal_profile", "contact_reports", "report_days", "eu_on"],
    pictures: ["logo", "cover"],
  },
  // The shop: what stands here can be bought, and nothing else.
  { table: "levels", methods: ["GET"], select: LEVEL, filters: [...active, eq("on_shop", true)], ...pages("sort.asc", 100) },
  { table: "level_spaces", methods: ["GET"], select: ["id", "level_id", "space_id"] },
  { table: "spaces", name: "shop_spaces", methods: ["GET"], select: ["id", "name", "about", "kind", "access", "picture", "accent", "position"], filters: [eq("on_shop", true), eq("door", "in")], pictures: ["picture"], ...byPosition },
  // The next event somebody ticked for visitors: that it is coming, and nothing that lets anybody in.
  {
    table: "events",
    name: "next_open",
    methods: ["GET"],
    select: ["id", "title", "starts_at", "ends_at", "where_kind"],
    filters: [eq("on_shop", true), eq("state", "published"), { column: "starts_at", op: "not-before-now" }],
    pagination: { defaultLimit: 1, maxLimit: 1, order: "starts_at.asc" },
  },
  { table: "team", methods: ["GET"], select: ["id", "name", "picture", "about"], filters: active, pictures: ["picture"] },
  { table: "join_questions", methods: ["GET"], select: ["id", "question", "required", "position"], filters: active, ...byPosition },
  // The answer is the same for an address that has an account and for one that has none.
  {
    table: "sign_ups",
    methods: ["POST"],
    select: ["id"],
    writable: ["email", "language"],
    writableValues: { language: [...LANGUAGES] },
    requires: ["email"],
    claimedBy: { table: "people", column: "person_id", optional: true },
    ...verified,
    identity: { table: "people", email: "email", link: "person_id", fill: { language: "language" } },
    humanCheck: true,
    anonymous: { perValue: { columns: ["email"], n: 5 }, perIpHour: 20, perKeyHour: 300 },
  },
  // A report from outside: nothing is looked up, and nothing comes back but its number.
  {
    table: "reports",
    name: "report_outside",
    methods: ["POST"],
    select: ["ref"],
    writable: ["link", "reason", "note", "reporter_email", "reporter_name", "language", "good_faith"],
    requires: ["link", "reason", "good_faith"],
    writableValues: { good_faith: [true], language: [...LANGUAGES] },
    defaults: { source: "outside" },
    humanCheck: true,
    anonymous: { perValue: { columns: ["reporter_email"], n: 5 }, perIpHour: 20, perKeyHour: 300, plainText: ["reporter_name"] },
  },
  // "Withdraw from contract", signed in or not: nothing is looked up, and the answer is the same for every address.
  withdrawEntry({ table: "withdrawal_notices" }) as Entry,

  // ── signed in, about oneself: open to everybody who has an account ──
  {
    table: "people",
    methods: ["GET"],
    select: ["id", "name", "email", "language", "time_zone", "adult", "weekly_ok", "weekly_asked_at", "reply_mails", "mention_mails", "announce_mails", "event_mails", "recording_mails", "posts_made", "seen_at", "seen_before", "created_at"],
    claim: { verify: "email-link", email: "email", remember: { days: 60, idleDays: 14, setting: { days: setting("keep_signed_in_days"), idleDays: setting("idle_days") } } },
    humanCheck: true,
    download: true,
    // Only for somebody who is in: its first step is the admission.
    calendar: {
      table: "events",
      through: [IN_NOW, { table: "event_replies", from: "person_id", to: "event_id", where: [{ column: "state", in: ["coming"] }] }],
      title: "title",
      starts: "starts_at",
      ends: "ends_at",
      name: setting("name"),
    },
    // What becomes of what they wrote is theirs to say, and nothing is picked for them. Pictures and files go either way.
    forget: {
      columns: ["name", "email", "language", "time_zone"],
      stamp: "forgotten_at",
      copies: true,
      choices: {
        // A post others answered stays empty for their answers' sake; one nobody answered is gone.
        take: [{ table: "posts", by: "person_id", empty: ["title", "body", ...SHOWN_WITH_POST, "film_link"], set: { emptied: true } }, { table: "comments", by: "person_id", empty: ["body", "picture", "picture_words"], set: { state: "taken_back" } }, CARD_GOES],
        leave: [{ table: "posts", by: "person_id", empty: SHOWN_WITH_POST }, { table: "comments", by: "person_id", empty: ["picture", "picture_words"] }, CARD_GOES],
      },
    },
  },
  {
    table: "people",
    name: "me",
    methods: ["PATCH"],
    select: ["id", "name", "language", "time_zone", "adult", "weekly_ok", "seen_at"],
    writable: ["name", "language", "time_zone", "adult", "weekly_ok", "weekly_asked_at", "reply_mails", "mention_mails", "announce_mails", "event_mails", "recording_mails", "visit", "seen_before"],
    writableValues: { adult: [true], language: [...LANGUAGES] },
    ...mine("id"),
  },
  { table: "admissions", name: "my_admission", methods: ["GET"], select: ["id", "person_id", "state", "asked_way", "let_in_at", "refused_at", "refusal_note", "paused_until", "wants_level_id", "rules_version", "created_at"], ...mine() },
  {
    table: "admissions",
    name: "ask",
    methods: ["POST"],
    select: ["id", "state"],
    writable: ["rules_version", "invitation_code", "wants_level_id"],
    requires: ["rules_version"],
    children: { join_answers: { via: "admission_id", writable: ["question_id", "answer"], max: 5 } },
    ...mine(),
  },
  { table: "join_answers", methods: ["GET"], select: ["id", "admission_id", "question", "answer"], visibleWith: { table: "admissions", via: "admission_id", entry: "my_admission" }, ...verified },
  { table: "profiles", name: "my_card", methods: ["GET"], select: [...CARD_LISTED, "admission_id", "listed", "state"], files: ["picture"], ...mine() },
  { table: "profiles", name: "make_card", methods: ["POST"], select: ["id"], writable: ["admission_id", "name", "about", "place", "ask_me", "link", "listed"], requires: ["admission_id", "name"], ...mine() },
  // Writing a new card shows it again after the team emptied it.
  { table: "profiles", name: "change_card", methods: ["PATCH"], select: ["id", "state"], writable: ["name", "picture", "about", "place", "ask_me", "link", "listed", "state"], writableValues: { state: ["shown"] }, uploads: ["picture"], ...mine() },
  { table: "memberships", methods: ["GET"], select: ["id", "level_id", "next_level_id", "status", "starts_at", "paid_through", "renews_at", "trial_ends_at", "pauses_at", "price_moves_at", "way", "early_start", "joined_at", "ending_at", "ends_at", "ended_at", "offer_id", "own_price", "next_price", "withdrew_at", "late_mark", "owed_back", "given_back"], ...mine() },
  // "I withdraw", signed in: written first, then Adminium ends the membership and gives back what is due.
  { table: "withdrawals", methods: ["GET", "POST"], select: ["id", "membership_id", "created_at"], writable: ["membership_id"], requires: ["membership_id"], ...mine() },
  // Which e-mails went to them about their membership: a page says "we've mailed you" of no other.
  { table: "outbox", name: "my_mails", methods: ["GET"], select: ["id", "kind", "membership_id", "declared_id", "status", "created_at"], filters: [{ column: "kind", op: "in", value: ["welcome", "ending", "withdrawn"] }], ...newest, ...mine() },
  { table: "membership_periods", methods: ["GET"], select: ["id", "ref", "membership_id", "level_name", "kind", "starts_on", "ends_on", "amount", "due", "given_back", "state"], ...mine() },
  { table: "membership_pauses", methods: ["GET"], select: ["id", "membership_id", "from_on", "until_on", "state"], visibleWith: { table: "memberships", via: "membership_id" }, ...verified },
  { table: "serious_requests", methods: ["GET"], select: ["id", "membership_id", "state", "created_at"], ...mine() },
  // The offer as it was sold to this person.
  { table: "offer_copies", methods: ["GET"], select: ["id", "level_id", "name", "text", "price", "period", "minimum", "notice_months", "opens", "legal_version", "from_at"], ...verified, holds: { rows: [{ table: "memberships", by: "person_id", where: [{ column: "offer_id", empty: false }], match: { column: "offer_id", row: "id" } }] } },
  {
    table: "change_notices",
    methods: ["GET"],
    select: ["id", "title", "body", "worse", "effective_on", "leave_until", "sent_at"],
    filters: [eq("state", "sent")],
    ...verified,
    holds: { rows: [{ table: "memberships", by: "person_id", where: [{ column: "status", in: ["trial", "active", "past_due", "lapsed", "paused", "ending", "ended"] }], match: { column: "level_id", row: "id", through: [{ table: "notice_levels", from: "level_id", to: "notice_id" }] } }] },
  },
  { table: "house_rules", methods: ["GET"], select: ["id", "version", "body", "what_changed", "from_on"], filters: [eq("state", "current")] },
  // Who hid it is "a helper of this space": no name goes out.
  ...(["post_author_id", "comment_author_id"] as const).map((column, i): Entry => ({ table: "hides", name: i === 0 ? "my_hidden_posts" : "my_hidden_answers", methods: ["GET"], select: ["id", "space_id", "target", "post_id", "comment_id", "reason", "rule", "created_at"], ...mine(column) })),
  // Never who reported it, nor that anybody did.
  { table: "decisions", methods: ["GET"], select: ["id", "ref", "state", "basis", "rule", "rules_version", "reason", "given_at", "until", "post_id", "comment_id", "profile_id", "money", "settled", "settled_sum", "settled_reason", "settled_at"], filters: [{ column: "state", op: "neq", value: "draft" }], ...mine() },
  { table: "objections", name: "my_objections", methods: ["GET"], select: ["id", "target", "post_hide_id", "comment_hide_id", "decision_id", "text", "answer", "state", "created_at", "answered_at"], ...mine() },
  { table: "objections", name: "object", methods: ["POST"], select: ["id"], writable: ["target", "post_hide_id", "comment_hide_id", "decision_id", "text"], requires: ["target", "text"], ...mine() },
  { table: "hidden_people", methods: ["GET", "POST"], select: ["id", "profile_id", "hidden_id", "on"], writable: ["profile_id"], requires: ["profile_id"], ...mine() },
  { table: "hidden_people", name: "show_again", methods: ["PATCH"], select: ["id", "on"], writable: ["on"], ...mine() },
  { table: "threads", methods: ["GET"], select: ["id", "subject", "state", "notice_id", "created_at"], ...newest, ...mine() },
  {
    table: "threads",
    name: "write_to_team",
    methods: ["POST"],
    select: ["id"],
    writable: ["subject", "notice_id"],
    requires: ["subject"],
    maxOpen: { column: "state", values: ["open"], n: 5 },
    ...mine(),
  },
  { table: "thread_messages", methods: ["GET"], select: ["id", "thread_id", "from_team", "team_id", "body", "created_at", "read_at"], visibleWith: { table: "threads", via: "thread_id" }, ...pages("created_at.asc", 100), ...verified },
  { table: "thread_messages", name: "answer_team", methods: ["POST"], select: ["id"], writable: ["thread_id", "body"], requires: ["thread_id", "body"], defaults: { from_team: false }, ...mine() },

  // ── behind the gate ──
  { table: "spaces", name: "inside", methods: ["GET"], select: ["id", "name", "about", "kind", "access", "post_door", "comment_door", "picture", "accent", "position"], pictures: ["picture"], ...byPosition, ...verified, holds: gate("id", READ) },
  // The name of a space a level would open, for somebody who was let in: "part of Harbour", and nothing in it.
  { table: "spaces", name: "level_space_names", methods: ["GET"], select: ["id", "name", "about", "kind", "position"], filters: [eq("access", "levels"), eq("door", "in")], ...byPosition, ...verified, holds: inside },
  { table: "posts", name: "feed", methods: ["GET"], select: POST, filters: standing, filterable: ["space_id", "kind", "person_id"], searchable: ["title", "body"], ...newest, ...verified, holds: gate("space_id", READ), pictures: ["pictures"], files: ["files"] },
  { table: "posts", name: "one_post", methods: ["GET"], select: POST, filters: shown, ...verified, holds: gate("space_id", READ), pictures: ["pictures"], files: ["files"] },
  // What the team keeps at the top of a space, however long ago it was written.
  { table: "posts", name: "pinned", methods: ["GET"], select: POST, filters: [...standing, { column: "pinned_at", op: "not-after-now" }], ...newest, ...verified, holds: gate("space_id", READ), pictures: ["pictures"], files: ["files"] },
  // Who keeps order in a space, for whoever is in it: the card alone. Who else is on a space's list is nobody's business.
  { table: "space_people", name: "helpers", methods: ["GET"], select: ["id", "space_id", "role", "profile_id"], filters: [eq("role", "helper"), { column: "left_at", op: "not-before-now", orEmpty: true }], ...pages("id.asc", 100), ...verified, holds: gate("space_id", READ) },
  // One's own, in any state: whoever's post was hidden reads what it said, and why.
  { table: "posts", name: "my_posts", methods: ["GET"], select: [...POST, "reported"], ...newest, ...mine(), files: ["pictures", "files"] },
  {
    table: "posts",
    name: "write_post",
    methods: ["POST"],
    select: ["id"],
    writable: ["space_id", "kind", "title", "body", "pictures", "picture_words", "files", "film_link"],
    requires: ["space_id"],
    uploads: ["pictures", "files"],
    children: { mentions: { via: "post_id", writable: ["space_id", "profile_id"], max: 10 } },
    perPerson: { hour: 20, day: 60 },
    ...mine(),
    holds: writes("post_door"),
  },
  {
    table: "posts",
    name: "change_post",
    methods: ["PATCH"],
    select: ["id", "edited_at"],
    writable: ["kind", "title", "body", "pictures", "picture_words", "files", "film_link"],
    writableValues: { kind: ["post", "question"] },
    writableWhen: { state: ["shown"], reported: [0], created_at: EDIT_WINDOW },
    uploads: ["pictures", "files"],
    ...mine(),
    holds: changes,
  },
  // "This one helped", at any age.
  { table: "posts", name: "mark_helpful", methods: ["PATCH"], select: ["id", "helpful_id"], writable: ["helpful_id"], writableWhen: { state: ["shown"], reported: [0] }, ...mine(), holds: changes },
  // Taking back empties it in the same write, at any age.
  { table: "posts", name: "take_back_post", methods: ["PATCH"], select: ["id", "state"], writable: ["state", "title", "body", "pictures", "picture_words", "files", "film_link"], requires: ["state"], writableValues: { state: ["taken_back"] }, writableWhen: { state: ["shown"], reported: [0] }, uploads: ["pictures", "files"], ...mine(), holds: changes },
  // An answer is there only while its post is, for whoever may read that post now. One's own are always there.
  { table: "comments", name: "comments", methods: ["GET"], select: COMMENT, filters: shown, filterable: ["post_id"], searchable: ["body"], ...pages("created_at.desc", 100), ...verified, holds: gate("space_id", READ), visibleWith: { table: "posts", via: "post_id", entry: "one_post", holds: true }, pictures: ["picture"] },
  { table: "comments", name: "my_answers", methods: ["GET"], select: [...COMMENT, "reported"], ...newest, ...mine(), files: ["picture"] },
  {
    table: "comments",
    name: "write_answer",
    methods: ["POST"],
    select: ["id"],
    writable: ["space_id", "post_id", "answers_id", "body", "picture", "picture_words"],
    requires: ["space_id", "post_id"],
    uploads: ["picture"],
    children: { mentions: { via: "comment_id", writable: ["space_id", "profile_id"], max: 10 } },
    perPerson: { hour: 60, day: 300 },
    ...mine(),
    holds: writes("comment_door"),
  },
  { table: "comments", name: "change_answer", methods: ["PATCH"], select: ["id", "edited_at"], writable: ["body", "picture", "picture_words"], writableWhen: { state: ["shown"], reported: [0], created_at: EDIT_WINDOW }, uploads: ["picture"], ...mine(), holds: changes },
  { table: "comments", name: "take_back_answer", methods: ["PATCH"], select: ["id", "state"], writable: ["state", "body", "picture", "picture_words"], requires: ["state"], writableValues: { state: ["taken_back"] }, writableWhen: { state: ["shown"], reported: [0] }, uploads: ["picture"], ...mine(), holds: changes },
  { table: "likes", methods: ["GET", "POST"], select: ["id", "target", "post_id", "comment_id", "on", "created_at"], writable: ["space_id", "target", "post_id", "comment_id"], requires: ["space_id", "target"], ...newest, perPerson: { hour: 200, day: 1000 }, ...mine(), holds: gate("space_id", WRITE) },
  { table: "likes", name: "change_like", methods: ["PATCH"], select: ["id", "on"], writable: ["on"], ...mine(), holds: changes },
  { table: "follows", methods: ["GET", "POST"], select: ["id", "post_id", "on", "created_at"], writable: ["space_id", "post_id"], requires: ["space_id", "post_id"], ...newest, ...mine(), holds: gate("space_id", READ) },
  { table: "follows", name: "change_follow", methods: ["PATCH"], select: ["id", "on"], writable: ["on"], ...mine(), holds: { ...gate("space_id", READ), changes: true } },
  { table: "mentions", name: "mentions", methods: ["GET"], select: ["id", "space_id", "post_id", "comment_id", "created_at"], ...newest, ...mine(), holds: gate("space_id", READ) },
  { table: "events", name: "events", methods: ["GET"], select: ["id", "space_id", "title", "body", "starts_at", "ends_at", "where_kind", "place", "places", "coming", "waiting", "team_id", "link_from", "state", "move_note", "cancel_note"], filters: [{ column: "state", op: "neq", value: "draft" }], filterable: ["space_id"], searchable: ["title", "body"], ...pages("starts_at.desc"), ...verified, holds: gate("space_id", READ) },
  // The link to the call: from an hour before the start to a day after the end.
  { table: "events", name: "call", methods: ["GET"], select: ["id", "call_link"], filters: [eq("state", "published"), { column: "link_from", op: "not-after-now" }, { column: "link_until", op: "not-before-now" }], ...verified, holds: gate("space_id", READ) },
  { table: "event_replies", methods: ["GET", "POST"], select: ["id", "event_id", "state", "created_at"], writable: ["space_id", "event_id", "state"], writableValues: { state: ["coming", "waiting"] }, requires: ["space_id", "event_id"], ...newest, ...mine(), holds: gate("space_id", WRITE) },
  { table: "event_replies", name: "change_reply", methods: ["PATCH"], select: ["id", "state"], writable: ["state"], writableValues: { state: ["coming", "not_coming", "waiting"] }, ...mine(), holds: changes },
  { table: "collections", methods: ["GET"], select: ["id", "space_id", "title", "about", "position"], filters: active, ...byPosition, ...verified, holds: gate("space_id", READ) },
  // Films and sound files play by a link that Adminium asks the gate about for every piece.
  {
    table: "library_items",
    name: "library_items",
    methods: ["GET"],
    select: ["id", "collection_id", "space_id", "title", "about", "kind", "picture", "film_link", "film", "sound", "captions", "file", "link", "post_id", "event_id", "position", "published_at", "until"],
    filters: [{ column: "published_at", op: "not-after-now" }, { column: "until", op: "not-before-now", orEmpty: true }],
    ...byPosition,
    ...verified,
    holds: gate("space_id", READ),
    filterable: ["space_id", "collection_id", "kind"],
    searchable: ["title", "about"],
    files: ["file"],
    pictures: ["picture"],
    media: ["film", "sound", "captions"],
  },
  // Cards by their numbers, for the names beside a page of posts; about, place and link only of somebody who is in the list.
  { table: "profiles", name: "cards", methods: ["GET"], select: CARD, filters: CARDS_IN, filterable: ["id"], searchable: ["name"], ...pages("id.desc", 100), ...verified, holds: gate("space_id", READ), pictures: ["picture"] },
  { table: "profiles", name: "member_list", methods: ["GET"], select: CARD_LISTED, filters: [...CARDS_IN, eq("listed", true)], filterable: ["id"], searchable: ["name", "place", "ask_me"], ...pages("created_at.desc", 100), ...verified, holds: gate("space_id", READ), pictures: ["picture"] },
  // A member reports a post, an answer or a card they can see.
  {
    table: "reports",
    name: "report",
    methods: ["POST"],
    select: ["ref"],
    writable: ["space_id", "target", "post_id", "comment_id", "profile_id", "reason", "note"],
    requires: ["space_id", "target", "reason"],
    defaults: { source: "member" },
    maxOpen: { column: "state", values: ["open"], n: 5 },
    ...mine("reporter_id"),
    holds: gate("space_id", READ),
  },

  // ── a named helper ── That it was reported; never by whom, how often, or in which words.
  { table: "posts", name: "reported_posts", methods: ["GET"], select: ["id", "space_id", "person_id", "title", "body", "pictures", "picture_words", "created_at"], filters: [...shown, eq("by_team", false), eq("reported", 1)], ...newest, ...verified, holds: helperGate("space_id"), pictures: ["pictures"] },
  { table: "comments", name: "reported_answers", methods: ["GET"], select: ["id", "space_id", "post_id", "person_id", "body", "picture", "picture_words", "created_at"], filters: [...shown, eq("by_team", false), eq("reported", 1)], ...newest, ...verified, holds: helperGate("space_id"), pictures: ["picture"] },
  { table: "hides", name: "hide", methods: ["POST"], select: ["id"], writable: ["space_id", "target", "post_id", "comment_id", "reason", "rule"], requires: ["space_id", "target", "reason"], perPerson: { hour: 60, day: 300 }, ...mine("helper_id"), holds: helperGate("space_id") },
];

/** A creator goes live and everybody opens the page at once. */
export const PUBLIC_KEYS = { customer: { peak: { reads: 9000, writes: 900 } } };
