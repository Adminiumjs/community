/**
 * Everybody who was let in, a page at a time. The server keeps the order, counts and searches, so the list holds with some
 * thousand people; only the few who need somebody are read ahead of the rest.
 */
import type { TeamPort } from "../../staff/port.ts";
import { idOf, num, str, type Row } from "../core/rows.ts";
import { BOUND, RUNNING } from "../run/who.ts";
import { askPage, eq, faceOf, like, oneOf, readNamesakes, type Condition, type Face } from "./ask.ts";

export const FILTERS = ["all", "new", "quiet", "late", "paused", "banned", "helpers"] as const;
export type Filter = (typeof FILTERS)[number];
export const PAGE = 30;
/** People let in within so many days are new. */
export const NEW_DAYS = 7;
/** Up to so many people the page is a wall of faces, with nothing to filter. */
export const FEW = 12;
/** The most people one search looks up. */
const FOUND = 200;
const LATE_ASKED = 20;
const DAY = 86_400_000;

/** What stands in the column "State". */
export type Standing =
  | { is: "late"; until: string | null }
  | { is: "paused"; until: string | null }
  | { is: "banned"; at: string | null; moneyOpen: boolean }
  | { is: "trial"; until: string }
  | { is: "ending"; until: string | null }
  | { is: "quiet" }
  | null;
export interface Member extends Face {
  admissionId: string;
  helper: boolean;
  /** The name of somebody of the team, which they go by and are not. */
  namesake: string | null;
  level: string | null;
  standing: Standing;
  since: string;
  seen: string | null;
  posts: number;
  answers: number;
}
export interface Members { rows: Member[]; total: number; /** Where the next page begins; null at the end. */ next: number | null }
export interface Head {
  counts: Record<Filter, number>;
  /** How many wait at the door. */
  asking: number;
  quietDays: number;
}

const IN = oneOf("state", ["active", "paused", "banned"]);
const iso = (ms: number) => new Date(ms).toISOString();
const helperIds = async (port: TeamPort): Promise<string[]> => [...new Set((await port.rows("space_people", { where: [eq("role", "helper")] })).filter((r) => (r["left_at"] ?? null) === null).map((r) => String(r["person_id"])))];
const lateIds = async (port: TeamPort): Promise<string[]> => [...new Set((await port.rows("memberships", { where: [eq("status", "past_due")] })).map((m) => String(m["person_id"])))];
/** Banned, and nobody has said yet what becomes of the money. */
const moneyOpen = async (port: TeamPort, persons?: readonly string[]): Promise<Set<string>> =>
  new Set((await port.rows("decisions", { where: [eq("state", "banned"), eq("was_member", true), ...(persons === undefined ? [] : [oneOf("person_id", persons)])] })).filter((d) => str(d["settled"]) === null && d["money"] !== "nothing_runs").map((d) => String(d["person_id"])));

async function quietDays(port: TeamPort): Promise<number> {
  const [settings] = await port.rows("settings", { most: 1 });
  return num(settings?.["quiet_after_days"]) ?? 30;
}
interface Question { where: Condition[]; ids?: string[]; /** Only whoever was not here since. */ unseen?: string }
async function questionOf(port: TeamPort, filter: Filter): Promise<Question> {
  switch (filter) {
    case "all": return { where: [IN] };
    case "new": return { where: [oneOf("state", ["active", "paused"]), { column: "let_in_at", op: "gte", value: iso(port.now() - NEW_DAYS * DAY) }] };
    case "paused": case "banned": return { where: [eq("state", filter)] };
    case "late": return { where: [IN], ids: await lateIds(port) };
    case "helpers": return { where: [oneOf("state", ["active", "paused"])], ids: await helperIds(port) };
    case "quiet": return { where: [], unseen: iso(port.now() - (await quietDays(port)) * DAY) };
  }
}
async function askAdmissions(port: TeamPort, q: Question, offset: number, limit: number): Promise<{ rows: Row[]; total: number }> {
  if (q.unseen !== undefined) {
    // When somebody was last here stands with the person, whoever waits longest for a word first.
    const { rows: people, total } = await askPage(port, "people", { where: [eq("standing", "active"), { column: "seen_at", op: "lt", value: q.unseen }, ...(q.ids === undefined ? [] : [oneOf("id", q.ids)])], order: "seen_at.asc", offset, limit });
    const rows = await port.rows("admissions", { where: [oneOf("person_id", people.map((p) => p["id"])), eq("state", "active")] });
    return { rows: people.flatMap((p) => rows.filter((a) => String(a["person_id"]) === String(p["id"]))), total };
  }
  return askPage(port, "admissions", { where: q.ids === undefined ? q.where : [...q.where, oneOf("person_id", q.ids)], order: "let_in_at.desc", offset, limit });
}

export async function readHead(port: TeamPort): Promise<Head> {
  const count = async (filter: Filter) => (await askAdmissions(port, await questionOf(port, filter), 0, 1)).total;
  const [days, asking, ...counts] = await Promise.all([quietDays(port), askPage(port, "admissions", { where: [eq("state", "applied")], limit: 1 }), ...FILTERS.map(count)]);
  return { quietDays: days, asking: asking.total, counts: Object.fromEntries(FILTERS.map((f, i) => [f, counts[i]!])) as Record<Filter, number> };
}

/** The people whose name or address has these letters. */
async function found(port: TeamPort, typed: string): Promise<string[]> {
  const value = like(typed);
  const [people, cards] = await Promise.all([
    askPage(port, "people", { any: [{ column: "name", op: "ilike", value }, { column: "email", op: "ilike", value }], limit: FOUND }),
    askPage(port, "profiles", { where: [{ column: "name", op: "ilike", value }], limit: FOUND }),
  ]);
  return [...new Set([...people.rows.map((p) => String(p["id"])), ...cards.rows.map((c) => String(c["person_id"]))])];
}

/** The first page begins with those who need somebody: a payment that is late, money still open after a ban, a name of the team's, a pause. */
export async function readMembers(port: TeamPort, { filter = "all", search = "", offset = 0, limit = PAGE }: { filter?: Filter; search?: string; offset?: number; limit?: number } = {}): Promise<Members> {
  const q = await questionOf(port, filter);
  if (search.trim() !== "") {
    const hits = await found(port, search);
    q.ids = q.ids === undefined ? hits : q.ids.filter((id) => hits.includes(id));
  }
  const page = await askAdmissions(port, q, offset, limit);
  let rows = page.rows;
  if (filter === "all" && search.trim() === "") {
    const needs = [...new Set([...(await lateIds(port)), ...(await moneyOpen(port)), ...(await (await readNamesakes(port)).ids())])];
    const [some, paused] = await Promise.all([askPage(port, "admissions", { where: [IN, oneOf("person_id", needs)], limit: 200 }), askPage(port, "admissions", { where: [eq("state", "paused")], order: "let_in_at.desc", limit: 50 })]);
    const rank = (a: Row) => (needs.includes(String(a["person_id"])) ? needs.indexOf(String(a["person_id"])) : needs.length);
    const first = [...some.rows, ...paused.rows.filter((p) => !some.rows.some((s) => s["id"] === p["id"]))].sort((a, b) => rank(a) - rank(b));
    const isFirst = (a: Row) => first.some((x) => String(x["id"]) === String(a["id"]));
    rows = [...(offset === 0 ? first : []), ...rows.filter((a) => !isFirst(a))];
  }
  return { rows: await described(port, rows), total: page.total, next: offset + page.rows.length < page.total && page.rows.length > 0 ? offset + page.rows.length : null };
}

async function described(port: TeamPort, admissions: Row[]): Promise<Member[]> {
  const ids = admissions.map((a) => String(a["person_id"]));
  if (ids.length === 0) return [];
  const mine = [oneOf("person_id", ids)];
  const [people, cards, memberships, levels, lists, open, days, namesakes] = await Promise.all([
    port.rows("people", { where: [oneOf("id", ids)] }), port.rows("profiles", { where: mine }), port.rows("memberships", { where: [...mine, oneOf("status", BOUND)] }), port.rows("levels"),
    port.rows("space_people", { where: [...mine, eq("role", "helper")] }), moneyOpen(port, ids), quietDays(port), readNamesakes(port),
  ]);
  // Until when a level stays open is Adminium's to say, for the few whose payment is late.
  const late = memberships.filter((m) => m["status"] === "past_due").slice(0, LATE_ASKED);
  const graces = new Map(await Promise.all(late.map(async (m) => [String(m["id"]), (await port.money(String(m["id"])).catch(() => null))?.graceEndsAt ?? null] as const)));
  const free = levels.find((l) => (num(l["price"]) ?? 0) === 0);
  return admissions.map((a): Member => {
    const id = String(a["person_id"]);
    const person = people.find((p) => String(p["id"]) === id) ?? { id };
    const own = memberships.filter((m) => String(m["person_id"]) === id).sort((x, y) => Number(RUNNING.includes(String(y["status"]))) - Number(RUNNING.includes(String(x["status"]))));
    const m = own[0];
    const since = str(a["let_in_at"]) ?? String(a["created_at"]);
    const seen = str(person["seen_at"]);
    return {
      ...faceOf(person, cards.find((c) => String(c["person_id"]) === id) ?? null),
      admissionId: String(a["id"]), since, seen,
      namesake: namesakes.of(id, faceOf(person, cards.find((c) => String(c["person_id"]) === id) ?? null).name),
      helper: lists.some((l) => String(l["person_id"]) === id && (l["left_at"] ?? null) === null),
      level: str((m === undefined ? free : levels.find((l) => String(l["id"]) === idOf(m["level_id"])))?.["name"]),
      posts: num(person["posts_made"]) ?? 0, answers: num(person["answers_made"]) ?? 0,
      standing: standingOf(a, m, { graces, open: open.has(id), quiet: a["state"] === "active" && seen !== null && Date.parse(seen) < port.now() - days * DAY }),
    };
  });
}
function standingOf(a: Row, m: Row | undefined, { open, quiet, graces }: { open: boolean; quiet: boolean; graces: Map<string, string | null> }): Standing {
  if (a["state"] === "banned") return { is: "banned", at: str(a["banned_at"]), moneyOpen: open };
  if (m?.["status"] === "past_due") return { is: "late", until: graces.get(String(m["id"])) ?? null };
  if (a["state"] === "paused") return { is: "paused", until: str(a["paused_until"]) };
  if (m?.["status"] === "trial" && str(m["trial_ends_at"]) !== null) return { is: "trial", until: str(m["trial_ends_at"])! };
  if (m?.["status"] === "ending") return { is: "ending", until: str(m["ends_at"]) ?? str(m["paid_through"]) };
  return quiet ? { is: "quiet" } : null;
}
