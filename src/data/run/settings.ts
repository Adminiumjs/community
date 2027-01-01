/** The community's one row of settings, in the parts the page shows, and what stands beside it: questions, rules, cards, links. */
import type { Readiness, TeamPort } from "../../staff/port.ts";
import { dayIn } from "../../i18n/format.ts";
import { codeOf, idOf, num, str, yes, type Row } from "../core/rows.ts";
import { cardOf, invitationOf, type Card, type Invitation } from "./start.ts";
import { PAYING } from "./who.ts";

export const PARTS = ["name", "looks", "joining", "talking", "rules", "mail", "money", "law", "team"] as const;
export type SettingsPart = (typeof PARTS)[number];
export const isPart = (rest: string | null): rest is SettingsPart => PARTS.includes(rest as SettingsPart);

export type FieldKind = "text" | "long" | "email" | "country" | "currency" | "number" | "percent" | "yes" | "maybe" | "time" | "choice";
export interface FieldRule { kind: FieldKind; min?: number; max?: number; options?: readonly string[]; /** May not be left empty. */ needed?: true }
export const FIELDS: Record<string, FieldRule> = {
  name: { kind: "text", max: 80, needed: true }, tagline: { kind: "text", max: 160 }, about: { kind: "long", max: 5000 },
  legal_name: { kind: "text", max: 140 }, address: { kind: "text", max: 200 }, email: { kind: "email", max: 254 }, phone: { kind: "text", max: 32 }, country: { kind: "country", max: 2 },
  joining: { kind: "choice", options: ["open", "approval", "invitation"] }, free_joining: { kind: "yes" }, answers_days: { kind: "number", min: 1, max: 365, needed: true }, keep_signed_in_days: { kind: "number", min: 1, max: 60, needed: true }, idle_days: { kind: "number", min: 1, max: 14, needed: true },
  show_likes: { kind: "yes" }, edit_hours: { kind: "number", min: 1, max: 168, needed: true }, quiet_after_days: { kind: "number", min: 7, max: 365, needed: true }, unanswered_after_hours: { kind: "number", min: 1, max: 336, needed: true },
  report_days: { kind: "number", min: 1, max: 30, needed: true }, strikes_months: { kind: "number", min: 1, max: 36, needed: true }, contact_reports: { kind: "email", max: 254 },
  mails_on: { kind: "yes" }, event_reminder_hours: { kind: "number", min: 1, max: 72, needed: true }, quiet_from: { kind: "time" }, quiet_to: { kind: "time" },
  weekly_on: { kind: "yes" }, weekly_day: { kind: "choice", options: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] }, weekly_at: { kind: "time", needed: true },
  currency: { kind: "currency", max: 3, needed: true }, vat_rate: { kind: "percent", min: 0, max: 50 },
  legal_profile: { kind: "choice", options: ["de", "uk", "us", "other"] }, sells_eu: { kind: "maybe" },
  look: { kind: "choice", options: ["sketchbook", "soft", "editorial"] }, accent: { kind: "text", max: 7 },
};
export type Draft = Record<string, string | boolean>;
/** The row as its fields show it. */
export const settingsDraft = (row: Row, columns: readonly string[]): Draft =>
  Object.fromEntries(columns.map((c) => [c, FIELDS[c]!.kind === "yes" ? yes(row[c]) : FIELDS[c]!.kind === "maybe" ? (row[c] == null ? "" : yes(row[c]) ? "yes" : "no") : FIELDS[c]!.kind === "time" ? (str(row[c]) ?? "").slice(0, 5) : (str(row[c]) ?? "")]));

export type FieldProblem = "needed" | "number" | "email" | "country" | "currency";
export function fieldProblem(column: string, value: string | boolean): FieldProblem | null {
  const rule = FIELDS[column]!;
  if (typeof value === "boolean") return null;
  const text = value.trim();
  if (text === "") return rule.needed === true ? "needed" : null;
  switch (rule.kind) {
    case "number": return /^\d+$/.test(text) && Number(text) >= rule.min! && Number(text) <= rule.max! ? null : "number";
    case "percent": { const n = Number(text.replace(",", ".")); return Number.isFinite(n) && n >= rule.min! && n <= rule.max! ? null : "number"; }
    case "email": return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) ? null : "email";
    case "country": return /^[A-Za-z]{2}$/.test(text) ? null : "country";
    case "currency": return /^[A-Za-z]{3}$/.test(text) ? null : "currency";
    default: return null;
  }
}
export function settingsPatch(row: Row, draft: Draft): Row {
  const before = settingsDraft(row, Object.keys(draft));
  const out: Row = {};
  for (const [c, v] of Object.entries(draft)) {
    if (v === before[c]) continue;
    const { kind } = FIELDS[c]!;
    const text = typeof v === "string" ? v.trim() : "";
    out[c] = kind === "yes" ? v : text === "" ? null : kind === "maybe" ? text === "yes" : kind === "number" ? Number(text) : kind === "percent" ? Number(text.replace(",", ".")) : kind === "country" || kind === "currency" ? text.toUpperCase() : text;
  }
  return out;
}
/** Memberships whose payments are still to come. */
export const readPaying = async (port: TeamPort): Promise<number> => (await port.page("memberships", { where: [{ column: "status", op: "in", value: PAYING }], limit: 1 })).total;
/**
 * The currencies that memberships with payments to come were sold in: what stands on their own rows, and not what the settings
 * say today, which somebody may have changed since. One that names none was sold in the settings'.
 */
export async function readSoldIn(port: TeamPort, row: Row): Promise<string[]> {
  const typed = str(row["currency"]);
  const paying = { column: "status", op: "in" as const, value: PAYING };
  const [all, others] = await Promise.all([port.page("memberships", { where: [paying], limit: 1 }), port.page("memberships", { where: [paying, { column: "currency", op: "neq", value: typed ?? "" }], limit: 200 })]);
  const codes = [...(all.total > others.total ? [typed] : []), ...others.rows.map((m) => m["currency"])].map(codeOf);
  return [...new Set(codes)].filter((c): c is string => c !== null && /^[A-Z]{3}$/.test(c));
}
/**
 * A membership is paid in the currency it was sold in. With one that runs the settings may only become that one, asked right
 * before it is written: somebody may have signed up since the page was opened.
 */
export async function mayBecome(port: TeamPort, row: Row, code: unknown): Promise<void> {
  if (codeOf(row["currency"]) === codeOf(code)) return;
  const sold = await readSoldIn(port, row);
  if (sold.length > 0 && !sold.includes(codeOf(code) ?? "")) throw new Error(`memberships are paid in ${sold.join(", ")}`);
}
/** Another currency is the levels' too: an e-mail names a price by the currency on its row. */
export async function saveSettings(port: TeamPort, row: Row, patch: Row): Promise<Row> {
  if (patch["currency"] !== undefined) await mayBecome(port, row, patch["currency"]);
  const saved = await port.update("settings", String(row["id"]), patch);
  if (patch["currency"] !== undefined) for (const l of await port.rows("levels")) if (l["currency"] !== saved["currency"]) await port.update("levels", String(l["id"]), { currency: saved["currency"] });
  return saved;
}

export interface Question { id: string; question: string; required: boolean; active: boolean; position: number }
export interface JoiningNow { questions: Question[]; invitations: Invitation[]; levels: Row[]; spacesForAll: { id: string; name: string }[]; opened: { levelId: string; spaceId: string }[]; waiting: number }
export async function readJoining(port: TeamPort): Promise<JoiningNow> {
  const today = dayIn(new Date(port.now()).toISOString(), port.zone());
  const [questions, invitations, levels, spaces, opens, applied] = await Promise.all([port.rows("join_questions"), port.rows("invitations"), port.rows("levels"), port.rows("spaces"), port.rows("level_spaces"), port.page("admissions", { where: [{ column: "state", op: "eq", value: "applied" }], limit: 1 })]);
  return {
    questions: questions.map((q) => ({ id: String(q["id"]), question: str(q["question"]) ?? "", required: yes(q["required"]), active: yes(q["active"]), position: num(q["position"]) ?? 0 })).sort((a, b) => a.position - b.position || Number(a.id) - Number(b.id)),
    invitations: invitations.map((r) => invitationOf(r, today)).sort((a, b) => Number(b.works) - Number(a.works) || Number(b.id) - Number(a.id)),
    levels: levels.filter((l) => yes(l["active"])),
    spacesForAll: spaces.filter((s) => s["access"] === "all" && s["door"] === "in" && s["kind"] !== "members").map((s) => ({ id: String(s["id"]), name: str(s["name"]) ?? "" })),
    opened: opens.map((o) => ({ levelId: String(o["level_id"]), spaceId: String(o["space_id"]) })),
    waiting: applied.total,
  };
}
/** So many questions a member is asked at most. */
export const MOST_QUESTIONS = 5;
export async function saveQuestionRow(port: TeamPort, q: Omit<Question, "id" | "position"> & { id: string | null; position?: number }): Promise<void> {
  const values = { question: q.question.trim(), required: q.required, active: q.active, ...(q.position === undefined ? {} : { position: q.position }) };
  if (q.id === null) await port.create("join_questions", values);
  else await port.update("join_questions", q.id, values);
}
/** Spaces that are open to everybody become spaces of these levels: the levels' rows first, so nobody who pays is shut out between. */
export async function moveToLevels(port: TeamPort, now: JoiningNow, spaceIds: readonly string[], levelIds: readonly string[]): Promise<void> {
  for (const spaceId of spaceIds) {
    for (const levelId of levelIds) if (!now.opened.some((o) => o.levelId === levelId && o.spaceId === spaceId)) await port.create("level_spaces", { level_id: levelId, space_id: spaceId });
    await port.update("spaces", spaceId, { access: "levels" });
  }
}

export interface RulesNow { current: { id: string; version: number; body: string; from: string | null } | null; draft: { id: string; body: string; what: string } | null; members: number }
export async function readRules(port: TeamPort): Promise<RulesNow> {
  const [rows, admissions] = await Promise.all([port.rows("house_rules"), port.page("admissions", { where: [{ column: "state", op: "in", value: ["active", "paused"] }, { column: "let_in_at", op: "not_null" }], limit: 1 })]);
  const newest = (state: string) => rows.filter((r) => r["state"] === state).sort((a, b) => (num(b["version"]) ?? 0) - (num(a["version"]) ?? 0))[0];
  const [now, next] = [newest("current"), newest("draft")];
  return {
    current: now === undefined ? null : { id: String(now["id"]), version: num(now["version"]) ?? 1, body: str(now["body"]) ?? "", from: str(now["from_on"])?.slice(0, 10) ?? null },
    draft: next === undefined ? null : { id: String(next["id"]), body: str(next["body"]) ?? "", what: str(next["what_changed"]) ?? "" },
    members: admissions.total,
  };
}
export async function saveRulesDraft(port: TeamPort, now: RulesNow, body: string, what: string): Promise<string> {
  const values = { body: body.trim(), what_changed: what.trim() === "" ? null : what.trim() };
  if (now.draft !== null) return String((await port.update("house_rules", now.draft.id, values))["id"]);
  return String((await port.create("house_rules", values))["id"]);
}
/** In force from now: the new ones first, then the old ones are put away, so there is no moment without any. */
export async function publishRules(port: TeamPort, now: RulesNow, body: string, what: string): Promise<void> {
  const id = await saveRulesDraft(port, now, body, what);
  await port.update("house_rules", id, { state: "current" });
  if (now.current !== null) await port.update("house_rules", now.current.id, { state: "replaced" });
}

export const readCards = async (port: TeamPort): Promise<Card[]> => (await port.rows("team")).map(cardOf);
/** The member with this address, or null when nobody has it. */
export async function memberAt(port: TeamPort, email: string): Promise<string | null> {
  const [person] = await port.rows("people", { where: [{ column: "email", op: "eq", value: email.trim().toLowerCase() }], most: 1 });
  return idOf(person?.["id"]);
}
export const addressOf = async (port: TeamPort, personId: string): Promise<string> => str((await port.rows("people", { where: [{ column: "id", op: "eq", value: personId }], most: 1 }))[0]?.["email"]) ?? "";
export const showCard = async (port: TeamPort, id: string, active: boolean): Promise<void> => void (await port.update("team", id, { active }));

/** The three things to read once before selling, and when somebody did. */
export const WARNINGS = ["teaching", "money", "health"] as const;
export type Warning = (typeof WARNINGS)[number];
export const readAt = (row: Row, w: Warning): string | null => str(row[`warned_${w}_at`]);
export const markRead = (port: TeamPort, row: Row, w: Warning): Promise<Row> => saveSettings(port, row, { [`warned_${w}_at`]: new Date(port.now()).toISOString() });
/** What the law asks to be named before anything is sold, and is not there yet. */
export const sellerMissing = (row: Row): string[] => ["legal_name", "address", "email", "country"].filter((c) => str(row[c]) === null);
export const draftsLeft = (r: Readiness | null): string[] => (r === null ? [] : r.legal.filter((l) => !l.published).map((l) => l.kind));
