/** The app's pages in the dashboard: plain pages over the tables, for what the community's own screens do not cover. */
import { l, titles } from "./labels.ts";

export const NAV_GROUPS = [
  { key: "talk", label: l("Community"), order: 1 },
  { key: "members", label: l("Members"), order: 2 },
  { key: "money", label: l("Money"), order: 3 },
  { key: "setup", label: l("Setting up"), order: 4 },
];

type Field = Record<string, unknown>;
const f = (column: string, control?: string): Field => ({ column, ...(control === undefined ? {} : { control }) });
const title = (column: string): Field => ({ column, control: "title", span: 2 });
const wide = (column: string): Field => ({ column, control: "textarea", span: 2 });
const toggle = (column: string): Field => f(column, "toggle-row");
const ref = (column: string) => f(column, "reference");
const sel = (column: string) => f(column, "select");
const when = (column: string) => f(column, "datetime");
const day = (column: string) => f(column, "date");
const num = (column: string) => f(column, "number");
const cash = (column: string) => f(column, "currency");

interface PageSpec { ref: string; title: string; group: string; icon: string; order: number; table: string; fields: Field[] }
const page = (ref: string, titleText: string, group: string, icon: string, order: number, table: string, fields: Field[]): PageSpec => ({ ref: `com-${ref}`, title: titleText, group, icon, order, table, fields });

const SPECS: PageSpec[] = [
  page("posts", "Posts", "talk", "messages-square", 1, "posts", [title("title"), ref("space_id"), sel("kind"), toggle("by_team"), ref("team_id"), wide("body"), when("pinned_at"), toggle("tell_all")]),
  page("answers", "Answers", "talk", "message-circle", 2, "comments", [ref("space_id"), ref("post_id"), toggle("by_team"), ref("team_id"), wide("body")]),
  page("events", "Events", "talk", "calendar", 3, "events", [title("title"), ref("space_id"), wide("body"), when("starts_at"), when("ends_at"), sel("where_kind"), f("place"), f("call_link"), num("places"), wide("move_note"), ref("team_id"), toggle("on_shop"), sel("state")]),
  page("library", "Library", "talk", "library", 4, "library_items", [title("title"), ref("space_id"), ref("collection_id"), sel("kind"), wide("about"), f("film_link"), f("link"), num("position"), when("published_at"), when("until")]),
  page("collections", "Collections", "talk", "folder", 5, "collections", [title("title"), ref("space_id"), wide("about"), num("position"), toggle("active")]),
  page("reports", "Reports", "talk", "flag", 6, "reports", [f("ref"), sel("source"), sel("reason"), wide("note"), sel("state")]),
  page("decisions", "Decisions", "talk", "gavel", 7, "decisions", [ref("person_id"), sel("basis"), f("rule"), wide("reason"), num("days"), sel("state")]),
  page("objections", "Objections", "talk", "scale", 8, "objections", [ref("person_id"), wide("text"), wide("answer"), sel("state")]),
  page("people", "People", "members", "users", 1, "people", [title("name"), f("email", "email"), f("language")]),
  page("admissions", "Admissions", "members", "door-open", 2, "admissions", [ref("person_id"), sel("state"), wide("refusal_note"), wide("staff_note")]),
  page("cards", "Name cards", "members", "id-card", 3, "profiles", [title("name"), ref("person_id"), wide("about"), toggle("listed")]),
  page("invitations", "Invitations", "members", "ticket", 4, "invitations", [title("label"), num("uses_most"), day("ends_on"), ref("level_id"), sel("state")]),
  page("invited", "Invited people", "members", "mail-plus", 5, "invite_list", [f("email", "email"), f("name"), ref("invitation_id"), sel("basis"), sel("state")]),
  page("threads", "Conversations", "members", "inbox", 6, "threads", [title("subject"), ref("person_id"), sel("state")]),
  page("memberships", "Memberships", "money", "badge-check", 1, "memberships", [ref("person_id"), ref("level_id"), sel("status"), day("paid_through")]),
  page("payments", "Payments", "money", "credit-card", 2, "payments", [cash("amount"), sel("method"), when("paid_at"), ref("period_id")]),
  page("levels", "Levels", "money", "layers", 3, "levels", [title("name"), wide("description"), cash("price"), sel("period"), num("trial_days"), num("minimum_periods"), toggle("on_shop"), toggle("active"), num("sort")]),
  page("offers", "Offers as sold", "money", "file-check", 4, "offer_copies", [title("name"), ref("level_id"), wide("text"), cash("price"), sel("period")]),
  page("notices", "Notices of a change", "money", "megaphone", 5, "change_notices", [title("title"), wide("body"), toggle("worse"), day("effective_on"), sel("state")]),
  page("withdrawals", "Withdrawals sent by form", "money", "file-pen", 6, "withdrawal_notices", [f("name"), f("order_ref"), f("email", "email"), when("received_at"), toggle("checked"), wide("staff_note")]),
  page("spaces", "Spaces", "setup", "layout-grid", 1, "spaces", [title("name"), wide("about"), sel("kind"), sel("access"), sel("door"), sel("post_door"), sel("comment_door"), toggle("on_shop"), num("position")]),
  page("space-people", "People in spaces", "setup", "user-check", 2, "space_people", [ref("space_id"), ref("person_id"), sel("role"), when("left_at")]),
  page("team", "Team", "setup", "user-round", 3, "team", [title("name"), f("user_id"), wide("about"), toggle("active")]),
  page("questions", "Questions while joining", "setup", "circle-help", 4, "join_questions", [title("question"), toggle("required"), num("position"), toggle("active")]),
  page("house-rules", "House rules", "setup", "scroll-text", 5, "house_rules", [num("version"), wide("body"), wide("what_changed"), sel("state")]),
  page("mail", "E-mails", "setup", "mail", 6, "outbox", [sel("kind"), ref("person_id"), f("to_address"), sel("status"), when("due_at"), when("sent_at"), f("error")]),
  page("settings", "Community settings", "setup", "settings", 7, "settings", [
    title("name"), f("tagline"), wide("about"), f("legal_name"), f("address"), f("country"), f("email", "email"), f("phone"), f("currency"), num("vat_rate"), sel("legal_profile"),
    sel("joining"), toggle("free_joining"), num("answers_days"), toggle("show_likes"), num("edit_hours"), num("quiet_after_days"), num("unanswered_after_hours"), num("report_days"), num("strikes_months"), f("contact_reports", "email"),
    toggle("mails_on"), toggle("weekly_on"), sel("weekly_day"), f("weekly_at"), wide("postal_address"), num("event_reminder_hours"), f("quiet_from"), f("quiet_to"),
  ]),
];

export const pages = (): unknown[] =>
  SPECS.map((spec) => ({
    ref: spec.ref,
    template: "page-crud",
    title: { key: `mft.${spec.ref.replaceAll("-", ".")}`, fallback: spec.title },
    titles: titles(spec.title),
    nav: { group: spec.group, icon: spec.icon, order: spec.order },
    bindings: { rows: spec.table },
    config: { form: { v: 2, sections: [{ id: "s1", fields: spec.fields }] } },
  }));

export const PAGE_TABLES: Record<string, string> = Object.fromEntries(SPECS.map((spec) => [spec.ref, spec.table]));
