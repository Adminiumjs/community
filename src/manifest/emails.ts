/**
 * The community's e-mail templates, one a kind (`mail-kinds.ts`). The layout is written once here; a language is only its
 * words (`mail-words/<tag>.ts`), which name values by a mark (`{LEVEL}`), so a translator never types a variable. A line with
 * nothing to say is left out by a variable that is empty.
 */
import { legalEmailParts, receiptTemplate, type EmailBlock } from "@adminiumjs/legal-kit/manifest";

import { colonIn, commaIn, dirFor } from "../i18n/word.ts";
import { l, type Tag } from "./labels.ts";
import { MAIL_KINDS, templateKey, type MailKind } from "./mail-kinds.ts";
import { MAIL_WORDS } from "./mail-words/index.ts";

interface Block { block: string; id: string; data: Record<string, unknown>; showWhen?: { var: string }; otherwise?: string }
interface Letter { subject: string; preheader: string; blocks: Block[]; footer?: string }
type OwnKind = Exclude<MailKind, "withdrawal">;

const moment = (name: string) => `{{${name}.date}}, {{${name}.time}}`;
/** `{PRICE}` is what new people pay. What this person pays is on their membership: `{THEIRS}`. */
const MEMBERSHIP = { "{LEVEL}": "{{membership.level.name}}", "{PRICE}": "{{membership.level.price.money}}", "{THEIRS}": "{{membership.next_price.money}}", "{AGREED}": "{{membership.agreed_price.money}}", "{FIRST}": "{{membership.first_sum.money}}", "{NEXTLEVEL}": "{{membership.next_level.name}}", "{NEXTPRICE}": "{{membership.next_level.price.money}}", "{STARTDAY}": "{{membership.starts_at.date}}", "{TRIALDAY}": "{{membership.trial_ends_at.date}}", "{RENEWDAY}": "{{membership.renews_at.date}}", "{PAIDTO}": "{{membership.paid_through}}", "{ENDDAY}": "{{membership.ends_at.date}}", "{PRICEDAY}": "{{membership.price_moves_at.date}}" };
const MARKS: Record<string, string> = {
  "{COMMUNITY}": "{{appName}}",
  "{REPORT}": "{{report.ref}}",
  "{NOTICE}": "{{notice.title}}",
  "{NOTICETEXT}": "{{notice.body}}",
  "{SUBJECT}": "{{message.thread.subject}}",
  "{MESSAGE}": "{{message.body}}",
};
const RECEIPT: Record<string, string> = { "{LEVEL}": "{{period.level_name}}", "{AMOUNT}": "{{period.amount.money}}", "{REF}": "{{period.ref}}", "{FROM}": "{{period.starts_on}}", "{TO}": "{{period.ends_on}}" };
const WITHDRAWN: Record<string, string> = { "{LEVEL}": "{{declared.level.name}}", "{WITHDREW}": moment("declared.created_at"), "{BACK}": "{{declared.membership.owed_back.money}}" };
const marksOf = (kind: OwnKind) => ({ ...MARKS, ...(kind === "receipt" ? RECEIPT : kind === "withdrawn" ? WITHDRAWN : MEMBERSHIP) });
/** A day and its time stand together as the language writes them. What Adminium puts in keeps its own direction, or in Arabic a price, a number or a Latin name turns the sentence round. */
const held = (text: string, tag: Tag) => {
  const said = text.replaceAll(".date}}, {{", `.date}}${tag.startsWith("zh") ? " " : commaIn(tag)}{{`);
  return dirFor(tag) === "rtl" ? said.replace(/\{\{[^}]+\}\}/g, (v) => `\u2068${v}\u2069`) : said;
};
const fill = (text: string, marks: Record<string, string>) => Object.entries(marks).reduce((s, [mark, value]) => s.replaceAll(mark, value), text);

const page = (path: string) => `{{booking_url}}${path}`;
const staff = (path: string) => `{{staff_url}}${path}`;
/** Where each e-mail's button leads. The pages behind the gate ask again who is reading. */
const TO: Partial<Record<OwnKind, string>> = {
  invited: page("join?code={{invite.invitation.code}}"),
  asked: page(""),
  let_in: page(""),
  welcome: page("membership"),
  receipt: page("membership"),
  trial_ends: page("membership"),
  renews: page("membership"),
  price: page("membership"),
  failed: page("membership"),
  lapsed: page("membership"),
  ending: page("membership"),
  withdrawn: page("membership"),
  change: page("membership/notices"),
  reply: page("posts/{{comment.post_id}}"),
  follow: page("posts/{{comment.post_id}}"),
  mention: page("replies"),
  news: page("posts/{{post.id}}"),
  event_soon: page("events/{{event.id}}"),
  event_moved: page("events/{{event.id}}"),
  event_cancelled: page("events/{{event.id}}"),
  event_place: page("events/{{event.id}}"),
  recording: page("library/{{item.id}}"),
  weekly: page(""),
  hidden: page("account/decisions"),
  decided: page("account/decisions"),
  restored: page("account/decisions"),
  settled: page("account/decisions"),
  objection_decided: page("account/decisions"),
  house_rules: page("house-rules"),
  message: page("messages/{{message.thread_id}}"),
  team_report: staff("reports/{{report.id}}"),
  team_order: staff("reports/{{report.id}}"),
  team_hidden: staff("reports/h-{{hide.id}}"),
  team_objection: staff("reports"),
  team_joining: staff("approve"),
  owner_banned: staff("today"),
  team_message: staff("messages/{{message.thread_id}}"),
};
const TO_TEAM: OwnKind[] = ["team_report", "team_order", "team_hidden", "team_objection", "team_joining", "owner_banned", "team_message"];
const TO_ADDRESS: OwnKind[] = ["invited", "report_received", "report_decided", "report_kept"];

const IDENTITY = { name: "{{appName}}", address: "{{practice.address|}}", email: "{{practice.email|}}" };

function blocks(kind: OwnKind, tag: Tag): Block[] {
  const w = MAIL_WORDS[tag]!;
  const words = w.mail[kind];
  const n = w.label;
  const f = (text: string) => held(fill(text, marksOf(kind)), tag);
  const heading: Block = { block: "email.heading", id: "heading", data: { text: f(words.h) } };
  const body: Block = { block: "email.text", id: "body", data: { paras: words.b.map(f) } };
  /** A line of its own, left out where the value is empty. */
  const line = (id: string, variable: string, label: string, value = `{{${variable}}}`): Block => ({ block: "email.text", id, data: { paras: [held(`${label}${colonIn(tag)}${value}`, tag)] }, showWhen: { var: variable } });
  /** A sentence of its own, said only where the value is there. */
  const only = (id: string, variable: string, text: string, otherwise?: string): Block => ({ block: "email.text", id, data: { paras: [f(text)] }, showWhen: { var: variable }, ...(otherwise === undefined ? {} : { otherwise: f(otherwise) }) });
  /** What the next charge takes: their own price, a new one they agreed to, or that of the level they change to. */
  const charge = (text: string): Block[] => [
    only("theirs", "membership.next_price", text.replace("{SUM}", "{THEIRS}")),
    only("moved", "membership.price_moves", text.replace("{SUM}", "{PRICE}")),
    only("booked", "membership.next_level.name", n.booked),
  ];
  const to = TO[kind];
  const button: Block[] = to === undefined || words.button === undefined ? [] : [{ block: "email.button", id: "button", data: { label: f(words.button), url: to } }];
  /** Somebody's words, left out where there are none. */
  const said = (variable: string): Block => ({ block: "email.text", id: variable.split(".")[1]!, data: { paras: [`{{${variable}}}`] }, showWhen: { var: variable } });
  const event: Block[] = [said("event.title"), line("when", "event.starts_at", n.day, moment("event.starts_at")), line("place", "event.place", n.place)];
  const extra: Partial<Record<OwnKind, Block[]>> = {
    refused: [line("note", "admission.refusal_note", n.answer)],
    welcome: [
      only("starts", "membership.starts_at", n.starts, n.startsNow),
      only("free", "membership.trial_ends_at", n.free),
      line("price", "membership.agreed_price", n.price, `{{membership.agreed_price.money}} · {{membership.level.period.label}}`),
      line("fee", "membership.agreed_fee", n.fee, "{{membership.agreed_fee.money}}"),
      line("term", "membership.level.minimum_total", n.minimum, "{{membership.level.minimum_total.money}}"),
      line("opens", "membership.offer.opens", n.opens),
      line("offer", "membership.offer.text", n.gives),
    ],
    receipt: [only("what", "period.fee_mark", n.forFee, n.forTime)],
    trial_ends: charge(n.afterTrial),
    renews: charge(n.renewal),
    // A payment service may not say the day a minimum term ends: the sentence on the term holds whether it does or not.
    // That nothing more is charged is said only where neither a term nor a day they named runs past what is paid.
    ending: [only("on", "membership.goes_on_mark", n.goesOn), only("paid", "membership.paid_through", n.runsTo), only("free", "membership.free_mark", n.freeTo), only("unbegun", "membership.unbegun_mark", n.neverBegan), only("term", "membership.own_minimum", n.mayRunOn), only("ends", "membership.ends_there_mark", n.endsSo)],
    withdrawn: [only("late", "declared.membership.late_mark", n.tooLate, n.inTime), only("back", "declared.membership.owed_mark", n.wentBack, n.goesBack)],
    // What the reader's own page would show of it, no more.
    reply: [said("comment.body")],
    follow: [said("comment.body")],
    news: [said("post.title"), said("post.body")],
    event_soon: event,
    event_moved: event,
    event_place: event,
    event_cancelled: [...event, said("event.cancel_note")],
    recording: [said("item.title")],
    weekly: [{ block: "email.rows", id: "posts", data: { from: { entry: "feed", since: { column: "created_at", days: 7 }, orderBy: "comments.desc", limit: 10, except: [{ is: "person_id" }, { table: "hidden_people", person: "person_id", other: "hidden_id", is: "person_id" }] }, row: { title: `{{row.title|${n.untitled}}}`, meta: "{{row.created_at.date}}" } } } as unknown as Block],
    change: [line("from", "notice.effective_on", n.from)],
    hidden: [line("reason", "hide.reason", n.reason), line("rule", "hide.rule", n.rule)],
    decided: [line("what", "decision.state", n.decision, "{{decision.state.label}}"), line("reason", "decision.reason", n.reason), line("rule", "decision.rule", n.rule), line("until", "decision.until", n.until), { block: "email.text", id: "charged", data: { paras: [n.stopped] }, showWhen: { var: "decision.banned_again_at" } }],
    restored: [line("what", "decision.state", n.decision, "{{decision.state.label}}"), line("reason", "decision.reason", n.reason)],
    settled: [line("back", "decision.settled_sum", n.back, "{{decision.settled_sum.money}}"), line("kept", "decision.settled_reason", n.kept)],
    objection_decided: [line("what", "objection.state", n.decision, "{{objection.state.label}}"), line("answer", "objection.answer", n.answer)],
    house_rules: [line("what", "rules.what_changed", n.reason)],
    team_report: [line("why", "report.reason", n.reason, "{{report.reason.label}}"), line("due48", "report.due_intimate", n.decideBy, moment("report.due_intimate")), line("due", "report.due_other", n.decideBy, moment("report.due_other"))],
    team_order: [line("due", "report.due_police", n.decideBy, moment("report.due_police"))],
  };
  const legal: Block[] =
    kind !== "welcome"
      ? []
      : [
          only("early", "membership.early_mark", n.early),
          only("early-free", "membership.early_free_mark", n.earlyFree),
          ...(legalEmailParts({ terms: "legal.terms", withdrawalInfo: "legal.withdrawal_info", euOn: "practice.eu_on" }, tag, { identity: IDENTITY }) as (EmailBlock & Block)[]),
        ];
  return [heading, ...(kind === "decided" || kind === "restored" || kind === "hidden" || kind === "objection_decided" ? [...(extra[kind] ?? []), body] : [body, ...(extra[kind] ?? [])]), ...button, ...legal];
}

function letter(kind: OwnKind, tag: Tag): Letter {
  const w = MAIL_WORDS[tag]!;
  const words = w.mail[kind];
  const f = (text: string) => held(fill(text, marksOf(kind)), tag);
  const why = TO_TEAM.includes(kind) ? w.why.team : TO_ADDRESS.includes(kind) ? w.why.address : w.why.member;
  return { subject: f(words.s), preheader: f(words.p), blocks: blocks(kind, tag), footer: `${held("{{appName}} · {{practice.address|}} · {{practice.email|}}", tag)}\n${f(why)}` };
}

const WRITTEN = Object.keys(MAIL_WORDS) as Tag[];
const OWN_KINDS = (Object.keys(MAIL_KINDS) as MailKind[]).filter((kind): kind is OwnKind => kind !== "withdrawal");
/** The community's own name and address, its logo where Adminium has one, and the app's ink in place of Adminium's accent. */
export const BRAND = { name: "", mark: "logo", accent: "#6a2c5f", fromName: "", fromEmail: "" };
/** What must stay in a copy the owner edits: Adminium puts a dropped one back. */
const MUST_CARRY: Partial<Record<OwnKind, string[]>> = { welcome: ["terms", "withdraw", "form"] };

/** The receipt of a withdrawal sent with no sign-in: the law asks for it at once, and the legal kit has it in every language. */
function withdrawalReceipt() {
  return { ...(receiptTemplate({ key: templateKey("withdrawal"), identity: IDENTITY, orderNumber: l("Contract, as typed") }) as { locales: Record<string, unknown> }), name: l(MAIL_KINDS.withdrawal), brand: BRAND };
}

export const emailTemplates = (): unknown[] => [
  ...OWN_KINDS.map((kind) => ({
    key: templateKey(kind),
    name: l(MAIL_KINDS[kind]),
    brand: BRAND,
    ...(MUST_CARRY[kind] === undefined ? {} : { mustCarry: MUST_CARRY[kind] }),
    locales: Object.fromEntries(WRITTEN.map((tag) => [tag, letter(kind, tag)])),
  })),
  withdrawalReceipt(),
];
