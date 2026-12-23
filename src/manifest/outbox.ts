/**
 * What queues each of the community's e-mails, and who gets it.
 *
 * Everything about talk, events and the library ends at the person's admission, so nobody who is out hears of what happens
 * inside. And it is read as its reader may (`readsAs`, a door of `public.ts`), at the moment it goes: whoever lost the space
 * meanwhile gets nothing, and the e-mail carries only what their page would show.
 */
import { receiptProducer } from "@adminiumjs/legal-kit/manifest";

import { setting } from "./columns.ts";
import { IN_NOW } from "./gate.ts";
import { MAIL_KINDS, templateKey, type MailKind } from "./mail-kinds.ts";
import { MAIL_LINKS } from "./tables/mail.ts";
import { RUNNING } from "./tables/selling.ts";

type Producer = Record<string, unknown> & { kind: MailKind; link: string };
type Event = Record<string, unknown>;
/** Not to whoever wrote it, nor to whoever hid the writer. */
const NOT_THE_WRITER = [{ is: "person_id" }, { table: "hidden_people", person: "person_id", other: "hidden_id", is: "person_id" }];

const link = (name: string) => MAIL_LINKS[name]![0];
const NIGHT = { from: setting("quiet_from"), to: setting("quiet_to") };
const BY_PEOPLE = { column: "source", in: ["member", "outside"] };
const BY_POLICE = { column: "source", eq: "police" };
const COMMUNITY = { recipient: { setting: setting("email") } };
/** A person who left the switch for this e-mail on. */
const wants = (column: string) => ({ table: "people", from: "id", to: "id", where: [{ column, in: [true] }] });
const THEMSELF = { table: "people", from: "id", to: "id" };
const person = (from: string, ...then: unknown[]) => ({ each: { from, through: [...then, THEMSELF] } });
/** Somebody who is in, and who has not switched the team's news off: the admission carries a copy of that switch. */
const HEARS_NEWS = { ...IN_NOW, where: [...IN_NOW.where, { column: "announce_mails", in: [true] }] };
const COMING = { table: "event_replies", from: "event_id", to: "person_id", where: [{ column: "state", in: ["coming"] }] };
const becomes = (table: string, to: string | string[], more: Event = {}): Event => ({ onChange: { table, column: "state", to, ...more } });
const memberTo = (status: string | string[]): Event => ({ onChange: { table: "memberships", column: "status", to: status }, recipient: { column: "email", language: "language" } });
const gone = (...states: string[]) => [{ column: "state", in: states, reason: "no-longer-needed" }];

const NEWS: Event = { readsAs: "feed", quiet: NIGHT, holdSeconds: 60, dropWhen: gone("hidden", "removed", "taken_back") };
const news = (access: string[], ...through: unknown[]): Producer => ({ kind: "news", link: link("post"), onCreate: { table: "posts", where: [{ column: "tell_all", eq: true }, { column: "by_team", eq: true }, { column: "space_access", in: access }] }, each: { from: "space_id", through }, ...NEWS });
const recording = (event: Event): Producer => ({ kind: "recording", link: link("item"), ...event, each: { from: "event_id", through: [COMING, IN_NOW, wants("recording_mails")] }, readsAs: "library_items", quiet: NIGHT });
const HAS_RECORDING = [{ column: "event_id", isNull: false }, { column: "published_at", isNull: false }];

export const PRODUCERS: Producer[] = [
  // ── joining ──
  { kind: "invited", link: link("invite"), ...becomes("invite_list", "sent"), recipient: { column: "email" } },
  { kind: "asked", link: link("admission"), onCreate: { table: "admissions", where: { column: "asked_way", in: ["approval", "invitation"] } }, holdSeconds: 60, dropWhen: gone("active", "left") },
  { kind: "let_in", link: link("admission"), ...becomes("admissions", "active") },
  { kind: "refused", link: link("admission"), ...becomes("admissions", "refused") },
  // ── membership, to whoever the contract is with ──
  // Once for each membership, the moment it is agreed: also for one that starts after the fourteen days.
  { kind: "welcome", link: link("membership"), ...memberTo(["scheduled", "trial", "active"]) },
  { kind: "receipt", link: link("period"), ...becomes("membership_periods", "paid"), recipient: { column: "holder_email", language: "language" } },
  { kind: "trial_ends", link: link("membership"), before: { table: "memberships", at: "trial_ends_at", lead: { via: "level_id", table: "levels", column: "trial_notice_hours", max: 336 }, where: { column: "status", eq: "trial" } }, recipient: { column: "email", language: "language" } },
  { kind: "renews", link: link("membership"), before: { table: "memberships", at: "renews_at", lead: { memberships: "renewal", max: 1440 }, where: { column: "status", eq: "active" } }, recipient: { column: "email", language: "language" } },
  // A price that waits for a yes is Adminium's own e-mail, and no day stands here before the yes. Nobody pays more unannounced.
  { kind: "price", link: link("membership"), onChange: { table: "memberships", columns: ["price_moves_at"], changed: true, where: { column: "price_moves_at", isNull: false } }, recipient: { column: "email", language: "language" }, repeat: true },
  { kind: "failed", link: link("membership"), ...memberTo("past_due"), repeat: true },
  { kind: "lapsed", link: link("membership"), ...memberTo("lapsed"), repeat: true },
  { kind: "ending", link: link("membership"), ...memberTo("ending"), repeat: true },
  // The moment it is declared, whether or not the payment service answers: the day and the sum are fixed by then.
  { kind: "withdrawn", link: link("declared"), onCreate: { table: "withdrawals" } },
  { ...receiptProducer({ kind: "withdrawal", table: "withdrawal_notices" }), kind: "withdrawal", link: link("withdrawal") },
  { kind: "change", link: link("notice"), ...becomes("change_notices", "sent"), each: { from: "id", through: [{ table: "notice_levels", from: "notice_id", to: "level_id" }, { table: "memberships", from: "level_id", to: "person_id", where: [{ column: "status", in: [...RUNNING, "paused"] }] }] } },
  // ── talk ──
  { kind: "reply", link: link("comment"), onCreate: { table: "comments", where: { column: "own", eq: 0 } }, each: { from: "post_author_id", through: [IN_NOW, wants("reply_mails")] }, readsAs: "comments", except: NOT_THE_WRITER, batchMinutes: 15, quiet: NIGHT, dropWhen: gone("hidden", "removed", "taken_back") },
  // Whoever follows the post hears of it as well; its author has the one above.
  { kind: "follow", link: link("comment"), onCreate: { table: "comments" }, each: { from: "post_id", through: [{ table: "follows", from: "post_id", to: "person_id", where: [{ column: "on", in: [true] }] }, IN_NOW, wants("reply_mails")] }, readsAs: "comments", except: [...NOT_THE_WRITER, { is: "post_author_id" }], batchMinutes: 15, quiet: NIGHT, dropWhen: gone("hidden", "removed", "taken_back") },
  { kind: "mention", link: link("mention"), onCreate: { table: "mentions" }, each: { from: "person_id", through: [IN_NOW, wants("mention_mails")] }, readsAs: "mentions", quiet: NIGHT, holdSeconds: 60 },
  // "Tell everybody", by the three ways a space opens.
  news(["all"], { table: "spaces", from: "id", to: "access", where: [{ column: "door", in: ["in"] }] }, { ...HEARS_NEWS, from: "opens" }),
  news(["levels"], { table: "level_spaces", from: "space_id", to: "level_id" }, { table: "memberships", from: "level_id", to: "person_id", where: [{ column: "status", in: RUNNING }] }, HEARS_NEWS),
  news(["levels", "invited"], { table: "space_people", from: "space_id", to: "person_id", where: [{ column: "left_at", empty: true }] }, HEARS_NEWS),
  // ── events and the library ── Never the link to the call: that is behind the gate, on the event's page.
  { kind: "event_soon", link: link("event"), before: { table: "events", at: "starts_at", lead: { via: "space_id", table: "spaces", column: "reminder_hours", fallback: setting("event_reminder_hours"), max: 72 }, where: { column: "state", eq: "published" } }, each: { from: "id", through: [COMING, IN_NOW, wants("event_mails")] }, readsAs: "events" },
  { kind: "event_moved", link: link("event"), onChange: { table: "events", columns: ["starts_at", "place"], changed: true, where: { column: "state", eq: "published" } }, repeat: true, holdSeconds: 60, each: { from: "id", through: [COMING, IN_NOW] }, readsAs: "events" },
  { kind: "event_cancelled", link: link("event"), ...becomes("events", "cancelled"), each: { from: "id", through: [COMING, IN_NOW] }, readsAs: "events" },
  { kind: "event_place", link: link("event"), onChange: { table: "event_replies", via: "event_id", columns: ["said_by", "state"], changed: true, where: [{ column: "said_by", eq: "team" }, { column: "state", eq: "coming" }] }, repeat: true, ...person("person_id", IN_NOW), readsAs: "events" },
  recording({ onCreate: { table: "library_items", where: HAS_RECORDING } }),
  recording({ onChange: { table: "library_items", columns: ["published_at"], changed: true, where: HAS_RECORDING } }),
  // ── once a week ── For whoever asked for it, on the day and at the hour the community says, and only where something is new.
  { kind: "weekly", link: "person_id", gate: { setting: setting("weekly_on") }, every: { table: "people", day: { setting: setting("weekly_day") }, at: { setting: setting("weekly_at") }, where: { column: "weekly_ok", eq: true } }, onlyWithRows: true },
  // ── keeping order ──
  { kind: "report_received", link: link("report"), onCreate: { table: "reports", where: { column: "source", eq: "member" } }, ...person("reporter_id") },
  { kind: "report_received", link: link("report"), onCreate: { table: "reports", where: [{ column: "source", eq: "outside" }, { column: "reporter_email", isNull: false }] }, recipient: { column: "reporter_email", language: "language" } },
  // Whoever reported hears whether something was done, in words of its own for each.
  { kind: "report_decided", link: link("report"), ...becomes("reports", "decided", { where: [{ column: "source", eq: "member" }, { column: "acted", eq: true }] }), ...person("reporter_id") },
  { kind: "report_decided", link: link("report"), ...becomes("reports", "decided", { where: [{ column: "source", eq: "outside" }, { column: "reporter_email", isNull: false }, { column: "acted", eq: true }] }), recipient: { column: "reporter_email", language: "language" } },
  { kind: "report_kept", link: link("report"), ...becomes("reports", "decided", { where: [{ column: "source", eq: "member" }, { column: "acted", eq: false }] }), ...person("reporter_id") },
  { kind: "report_kept", link: link("report"), ...becomes("reports", "decided", { where: [{ column: "source", eq: "outside" }, { column: "reporter_email", isNull: false }, { column: "acted", eq: false }] }), recipient: { column: "reporter_email", language: "language" } },
  { kind: "hidden", link: link("hide"), onCreate: { table: "hides", where: { column: "target", eq: "post" } }, ...person("post_author_id") },
  { kind: "hidden", link: link("hide"), onCreate: { table: "hides", where: { column: "target", eq: "comment" } }, ...person("comment_author_id") },
  { kind: "decided", link: link("decision"), ...becomes("decisions", ["removed", "warned", "paused", "banned", "card_emptied"]) },
  { kind: "restored", link: link("decision"), ...becomes("decisions", ["put_back", "lifted"]) },
  // Once the unused days of somebody banned are given back, or kept.
  { kind: "settled", link: link("decision"), onChange: { table: "decisions", column: "settled", to: ["refunded", "kept"], where: { column: "state", eq: "banned" } } },
  { kind: "objection_received", link: link("objection"), onCreate: { table: "objections" } },
  { kind: "objection_decided", link: link("objection"), ...becomes("objections", ["upheld", "kept"]) },
  { kind: "house_rules", link: link("rules"), ...becomes("house_rules", "current", { where: { column: "again", eq: 1 } }), each: { from: "everybody", through: [{ ...IN_NOW, from: "opens" }] } },
  // ── to the team and the owner, at the community's own address ──
  // An order by the police has an hour, and a mail of its own that says so.
  { kind: "team_report", link: link("report"), onCreate: { table: "reports", where: BY_PEOPLE }, ...COMMUNITY },
  { kind: "team_order", link: link("report"), onCreate: { table: "reports", where: BY_POLICE }, ...COMMUNITY },
  // Only an open one is ever marked (`automations.ts`).
  { kind: "team_report", link: link("report"), onChange: { table: "reports", column: "reminded", to: true, where: BY_PEOPLE }, ...COMMUNITY },
  { kind: "team_order", link: link("report"), onChange: { table: "reports", column: "reminded", to: true, where: BY_POLICE }, ...COMMUNITY },
  { kind: "team_hidden", link: link("hide"), onCreate: { table: "hides", where: { column: "helper_id", isNull: false } }, ...COMMUNITY },
  { kind: "team_objection", link: link("objection"), onCreate: { table: "objections" }, ...COMMUNITY },
  { kind: "team_joining", link: link("admission"), onCreate: { table: "admissions", where: { column: "asked_way", in: ["approval", "invitation"] } }, batchMinutes: 60, dropWhen: gone("active", "refused", "left"), ...COMMUNITY },
  { kind: "owner_banned", link: link("decision"), ...becomes("decisions", "banned", { where: { column: "was_member", eq: true } }), holdSeconds: 60, dropWhen: [{ column: "settled", isNull: false, reason: "no-longer-needed" }, { column: "membership_status", eq: "ended", reason: "no-longer-needed" }], ...COMMUNITY },
  { kind: "owner_banned", link: link("decision"), onChange: { table: "decisions", column: "reminded", to: true }, ...COMMUNITY },
  // ── messages, both ways ──
  { kind: "message", link: link("message"), onCreate: { table: "thread_messages", where: { column: "from_team", eq: true } } },
  { kind: "team_message", link: link("message"), onCreate: { table: "thread_messages", where: { column: "from_team", eq: false } }, ...COMMUNITY },
];

const kinds = Object.keys(MAIL_KINDS) as MailKind[];

export const OUTBOX_WORD = {
  table: "outbox",
  columns: { kind: "kind", status: "status", to: "to_address", language: "language", due: "due_at", sentAt: "sent_at", error: "error", skipReason: "skip_reason", subjectOverride: "subject_override", bodyOverride: "body_override", repeatKey: "repeat_key", was: "was" },
  links: { ...Object.fromEntries(Object.entries(MAIL_LINKS).map(([name, [column]]) => [name, column])), who: "person_id" },
  recipient: { via: "person_id", table: "people", email: "email", name: "name", language: "language" },
  settings: { table: "settings", enabled: "mails_on", name: "name", replyTo: "email", phone: "phone" },
  pages: { booking: "/", manage: "/account" },
  kinds: Object.fromEntries(kinds.map((kind) => [kind, templateKey(kind)])),
  classes: Object.fromEntries(kinds.map((kind) => [kind, kind === "weekly" ? "marketing" : "service"])),
  producers: PRODUCERS,
};
