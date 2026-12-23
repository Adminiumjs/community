/**
 * Pausing and banning a member. The decision shuts them out in the moment it is saved; the money of a membership is Adminium's to
 * move, asked for right after it, and what did not work is said and stays on the owner's list until it is settled.
 */
import type { MoneyPanel, TeamPort } from "../../staff/port.ts";
import { num, str, type Row } from "../core/rows.ts";
import { BOUND } from "../run/who.ts";
import { readLines, readNamer, readSomeone, standsInTeam, type Case, type Someone, type Thing } from "./cases.ts";
import { Already, claim, draftOf, groundOf, linksOf, pronounce, removeToo, stillOpen, type Ground } from "./decide.ts";

export const DAYS = [1, 3, 7, 14, 30] as const;

export interface Money {
  /** The membership's row. */
  id: string;
  level: string;
  period: string;
  every: number;
  status: string;
  /** The last payment of the time that runs, and how much of that time is left. */
  paid: { amount: number; at: string; days: number; left: number } | null;
  /** The bank is still deciding about the payment of the time that runs: nothing can go back from here meanwhile. */
  disputed: boolean;
  /** The last day, when nothing more is charged. */
  until: string | null;
  /** What Adminium says may be done with it, and what the unused days come to; null: it could not be asked. */
  panel: MoneyPanel | null;
}
export interface Standing {
  person: Someone;
  /** They are of the team, who is never shut out from here. */
  inTeam: "me" | "team" | null;
  /** Banned already, and by whom. */
  banned: { by: string | null; at: string } | null;
  money: Money | null;
  rules: Case["rules"];
}
const DAY = 86_400_000;
const dayOf = (v: unknown) => Date.parse(`${String(v).slice(0, 10)}T12:00:00Z`);

export async function readStanding(port: TeamPort, personId: string, today: string): Promise<Standing | null> {
  const person = await readSomeone(port, personId);
  if (person === null) return null;
  const [inTeam, rules, memberships, bans, named] = await Promise.all([
    standsInTeam(port, person), readLines(port),
    port.rows("memberships", { where: [{ column: "person_id", op: "eq", value: personId }, { column: "status", op: "in", value: [...BOUND, "lapsed"] }], order: "id.desc" }),
    person.admission?.state === "banned" ? port.rows("decisions", { where: [{ column: "person_id", op: "eq", value: personId }, { column: "state", op: "eq", value: "banned" }], order: "given_at.desc", most: 1 }) : [], readNamer(port),
  ]);
  const [held] = memberships;
  return { person, inTeam, rules, banned: person.admission?.state === "banned" ? { by: named(bans[0]?.["by_user"]), at: str(bans[0]?.["given_at"]) ?? "" } : null, money: held === undefined ? null : await readMoney(port, held, today) };
}
async function readMoney(port: TeamPort, m: Row, today: string): Promise<Money> {
  const id = String(m["id"]);
  const [[level], periods, panel] = await Promise.all([
    port.rows("levels", { where: [{ column: "id", op: "eq", value: m["level_id"] }], most: 1 }), port.rows("membership_periods", { where: [{ column: "membership_id", op: "eq", value: id }] }), port.money(id).catch(() => null),
  ]);
  const last = periods.filter((p) => p["kind"] === "period" && p["state"] === "paid" && (num(p["amount"]) ?? 0) > 0).sort((a, b) => dayOf(b["starts_on"]) - dayOf(a["starts_on"]))[0];
  const disputed = periods.some((p) => p["kind"] === "period" && p["state"] === "disputed" && dayOf(p["ends_on"]) > dayOf(today));
  const left = last === undefined ? 0 : Math.round((dayOf(last["ends_on"]) - dayOf(today)) / DAY);
  return {
    id, level: str(level?.["name"]) ?? "", period: str(level?.["period"]) ?? "month", every: num(level?.["period_count"]) ?? 1, status: str(m["status"]) ?? "", disputed,
    paid: last === undefined || left <= 0 ? null : { amount: num(last["amount"]) ?? 0, at: String(last["created_at"] ?? last["starts_on"]), days: Math.round((dayOf(last["ends_on"]) - dayOf(last["starts_on"])) / DAY), left },
    until: panel?.endsAt ?? str(m["ends_at"]) ?? str(m["paid_through"]) ?? str(m["trial_ends_at"]), panel,
  };
}
/** Only whoever Adminium lets end a membership today settles its money. */
export const maySettle = (money: Money | null): boolean => money?.panel?.actions.includes("cancel-now") === true;

export interface Who { id: string; admissionId: string }
/** What a ban or a pause decides besides: the reports, a draft begun before, and the words it is about. */
export interface Along { one: Case | null; reportId: string | null; removeWords: boolean }
const wordsOf = (along: Along): Thing | null => along.one?.thing ?? null;

/** A sheet can stay open while somebody else bans the same person: they are told, and nobody is banned twice. */
async function notYetOut(port: TeamPort, who: Who): Promise<void> {
  const [now] = await port.rows("admissions", { where: [{ column: "id", op: "eq", value: who.admissionId }], most: 1 });
  if (now?.["state"] !== "banned") return;
  const [[last], named] = await Promise.all([port.rows("decisions", { where: [{ column: "person_id", op: "eq", value: who.id }, { column: "state", op: "eq", value: "banned" }], order: "given_at.desc", most: 1 }), readNamer(port)]);
  throw new Already(named(last?.["by_user"]));
}

async function shut(port: TeamPort, who: Who, along: Along, ground: Ground, state: "paused" | "banned", more: Row): Promise<string> {
  const thing = wordsOf(along);
  if (along.one !== null) await stillOpen(port, along.one);
  if (state === "banned") await notYetOut(port, who);
  const id = await draftOf(port, along.one?.draft ?? null, { ...groundOf(ground), ...linksOf(thing), report_id: along.reportId, person_id: who.id, admission_id: who.admissionId, ...more });
  if (along.one !== null) await claim(port, along.one, true);
  if (along.removeWords && thing !== null) await removeToo(port, thing, ground, along.reportId);
  await pronounce(port, id, state);
  return id;
}
export const pause = (port: TeamPort, who: Who, along: Along, ground: Ground, days: number): Promise<string> => shut(port, who, along, ground, "paused", { days });

export type Wish = "end_refund" | "end_no_refund" | "keep";
/** `renewal`: Adminium did not stop it. `money`: the membership still stands as it did. `back`: it ended, and the sum did not go back. `note`: all done, only not written down. */
export type Open = "renewal" | "money" | "back" | "note";
export interface Banned { decisionId: string; open: Open | null }

/** `money` null: no membership. `wish` null: whoever bans may not settle it, so only the renewal is stopped, and until the owner says otherwise the unused days are to go back. */
export async function ban(port: TeamPort, who: Who, along: Along, ground: Ground, money: Money | null, wish: Wish | null, why: string): Promise<Banned> {
  const decisionId = await shut(port, who, along, ground, "banned", money === null ? { was_member: false, money: "nothing_runs" } : { was_member: true, membership_id: money.id, money: wish ?? "end_refund" });
  // From here on they are out. What follows never undoes that. A place that stays taken harms nobody who is out.
  await freePlaces(port, who.id).catch(() => undefined);
  return { decisionId, open: money === null ? null : await settle(port, decisionId, money, wish, why) };
}
/** Their yes to an event to come takes nobody's place any more. */
async function freePlaces(port: TeamPort, personId: string): Promise<void> {
  const said = await port.rows("event_replies", { where: [{ column: "person_id", op: "eq", value: personId }, { column: "state", op: "in", value: ["coming", "waiting"] }] });
  const ahead = new Set((await port.rows("events", { where: [{ column: "id", op: "in", value: said.map((r) => r["event_id"]) }, { column: "starts_at", op: "gt", value: new Date(port.now()).toISOString() }] })).map((e) => String(e["id"])));
  for (const r of said) if (ahead.has(String(r["event_id"]))) await port.update("event_replies", String(r["id"]), { state: "not_coming" });
}
/** Asked of Adminium again each time: a second try begins where the first one stopped. */
export async function settle(port: TeamPort, decisionId: string, money: Money, wish: Wish | null, why: string): Promise<Open | null> {
  let panel: MoneyPanel | null;
  try {
    panel = await port.money(money.id);
  } catch {
    return "renewal";
  }
  // The renewal first, whatever else is asked for: nobody is charged for a month they are shut out of.
  if (panel?.actions.includes("cancel") === true) {
    try {
      await port.act(panel.id, { action: "cancel" });
    } catch {
      return "renewal";
    }
  }
  if (wish === null) return null;
  // It has ended meanwhile, or nobody can say what the unused days come to: a person looks at it.
  if (wish === "end_refund" && (panel?.unused ?? null) === null) return panel?.actions.includes("cancel-now") === true ? "money" : "back";
  const sum = wish === "end_refund" ? panel!.unused : null;
  if (wish !== "keep" && panel?.actions.includes("cancel-now") === true) {
    try {
      const { refunded } = await port.act(panel.id, { action: "cancel-now", refund: sum === null ? null : sum.toFixed(2) });
      if (sum !== null && refunded === false) return "back";
    } catch {
      return "money";
    }
  }
  try {
    await writeSettled(port, decisionId, sum, why);
  } catch {
    return "note";
  }
  return null;
}
export async function writeSettled(port: TeamPort, decisionId: string, sum: number | null, why: string): Promise<void> {
  const [row] = await port.rows("decisions", { where: [{ column: "id", op: "eq", value: decisionId }], most: 1 });
  if (str(row?.["settled"]) !== null) return;
  await port.update("decisions", decisionId, sum === null ? { settled: "kept", settled_reason: why.trim().slice(0, 500) } : { settled: "refunded", settled_sum: sum.toFixed(2) });
}
