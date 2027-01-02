/**
 * One person as the team needs them: how it stands with their membership, what they wrote, what was decided about them, and
 * the note the team keeps. What a membership may do now is asked of Adminium, never worked out here.
 */
import type { MoneyPanel, TeamPort } from "../../staff/port.ts";
import { idOf, num, str, yes, type Row } from "../core/rows.ts";
import { putOnList, takeOffList } from "../run/spaces.ts";
import { BOUND } from "../run/who.ts";
import { eq, faceOf, oneOf, readNamesakes, readTeamNames, type Face } from "./ask.ts";
import { threadsOf, type ThreadLine } from "./threads.ts";

export const NOTE_MOST = 1000;

export interface Membership {
  id: string;
  level: string;
  levelId: string;
  status: string;
  /** A month, a year, or so many of them. */
  period: string;
  every: number;
  paidThrough: string | null;
  renewsAt: string | null;
  trialEndsAt: string | null;
  endsAt: string | null;
  pausesAt: string | null;
  nextLevel: string | null;
}
export interface Payment { id: string; membershipId: string; level: string; kind: string; from: string; until: string; amount: number; due: number; state: string }
export interface Wrote { id: string; kind: "post" | "answer"; text: string; space: string; at: string }
export interface Decided { id: string; state: string; rule: string | null; reason: string | null; by: string | null; at: string; until: string | null }
/** A ban with a membership, and nobody has said yet what becomes of the money. */
export interface MoneyOpen { decisionId: string; membershipId: string | null; wish: string | null }
export interface MemberSpace { id: string; name: string; /** Their name on its list; null where a level or the space itself opens it. */ listed: string | null; helper: boolean; open: boolean }
export interface OneMember extends Face {
  forgotten: boolean;
  admission: { id: string; state: string; letInAt: string | null; askedAt: string; pausedUntil: string | null; bannedAt: string | null; leftAt: string | null } | null;
  place: string | null;
  language: string | null;
  seen: string | null;
  invitation: string | null;
  posts: number;
  answers: number;
  /** The membership that counts now, else the last one. */
  membership: Membership | null;
  /** What Adminium says of it; null when there is none, "unknown" when it could not be asked. */
  money: MoneyPanel | null | "unknown";
  payments: Payment[];
  wrote: Wrote[];
  decided: Decided[];
  moneyOpen: MoneyOpen | null;
  /** Linked to somebody of the team in Settings: Adminium takes no pause and no ban for them. */
  ofTeam: boolean;
  /** They go by the name of somebody of the team, and are not that person. */
  namesake: string | null;
  asked: { question: string; answer: string }[];
  spaces: MemberSpace[];
  threads: ThreadLine[];
  /** The team's note. */
  note: string | null;
}

/** Newest first; of two in the same second (MySQL keeps no finer time) the one written later. */
const byDate = (column: string) => (a: Row, b: Row) => String(b[column] ?? "").localeCompare(String(a[column] ?? ""));
const newest = (column: string) => (a: Row, b: Row) => byDate(column)(a, b) || Number(b["id"]) - Number(a["id"]);
const plain = (r: Row): string => (str(r["title"]) ?? str(r["body"]) ?? "").replace(/\s+/g, " ").trim();

export async function readMember(port: TeamPort, id: string): Promise<OneMember | null> {
  const mine = [eq("person_id", id)];
  const shown = [...mine, eq("state", "shown")];
  const [[person], [card], [admission], memberships, posts, comments, decisions, lists] = await Promise.all([
    port.rows("people", { where: [eq("id", id)], most: 1 }), port.rows("profiles", { where: mine, most: 1 }), port.rows("admissions", { where: mine, most: 1 }), port.rows("memberships", { where: mine }),
    port.rows("posts", { where: shown, order: "created_at.desc" }), port.rows("comments", { where: shown, order: "created_at.desc" }),
    port.rows("decisions", { where: [...mine, { column: "state", op: "neq", value: "draft" }] }), port.rows("space_people", { where: mine }),
  ]);
  if (person === undefined) return null;
  const [levels, spaces, opens, answers, invitations, periods, by, threads, crew, namesakes] = await Promise.all([
    port.rows("levels"), port.rows("spaces"), port.rows("level_spaces"),
    admission === undefined ? [] : port.rows("join_answers", { where: [eq("admission_id", admission["id"])] }),
    idOf(admission?.["invitation_id"]) === null ? [] : port.rows("invitations", { where: [eq("id", admission!["invitation_id"])], most: 1 }),
    port.rows("membership_periods", { where: [oneOf("membership_id", memberships.map((m) => m["id"]))] }),
    readTeamNames(port), threadsOf(port, id), port.rows("team", { where: mine, most: 1 }), readNamesakes(port),
  ]);
  const levelOf = (key: unknown) => levels.find((l) => String(l["id"]) === idOf(key));
  const levelName = (key: unknown) => str(levelOf(key)?.["name"]) ?? "";
  const m = [...memberships].sort((a, b) => Number(BOUND.includes(String(b["status"]))) - Number(BOUND.includes(String(a["status"]))) || byDate("joined_at")(a, b)).find((x) => x["status"] !== "pending");
  const spaceName = (key: unknown) => str(spaces.find((s) => String(s["id"]) === idOf(key))?.["name"]) ?? "";
  const word = (kind: "post" | "answer") => (r: Row): Wrote => ({ id: String(r["id"]), kind, text: plain(r), space: spaceName(r["space_id"]), at: String(r["created_at"]) });
  const ban = admission?.["state"] === "banned" ? [...decisions].sort(newest("given_at")).find((d) => d["state"] === "banned") : undefined;
  const covered = m !== undefined && ["trial", "active", "past_due", "ending"].includes(String(m["status"])) ? opens.filter((o) => String(o["level_id"]) === String(m["level_id"])).map((o) => String(o["space_id"])) : [];
  const money = m === undefined ? null : await port.money(String(m["id"])).catch((): "unknown" => "unknown");
  return {
    ...faceOf(person, card ?? null),
    forgotten: str(person["forgotten_at"]) !== null || (str(person["email"]) === null && str(person["name"]) === null),
    admission: admission === undefined ? null : { id: String(admission["id"]), state: str(admission["state"]) ?? "", letInAt: str(admission["let_in_at"]), askedAt: String(admission["created_at"]), pausedUntil: str(admission["paused_until"]), bannedAt: str(admission["banned_at"]), leftAt: str(admission["left_at"]) },
    place: str(card?.["place"]), language: str(person["language"]), seen: str(person["seen_at"]), invitation: str(invitations[0]?.["label"]),
    posts: posts.length, answers: comments.length,
    membership: m === undefined ? null : {
      id: String(m["id"]), levelId: String(m["level_id"]), level: levelName(m["level_id"]), status: str(m["status"]) ?? "", period: str(levelOf(m["level_id"])?.["period"]) ?? "month", every: num(levelOf(m["level_id"])?.["period_count"]) ?? 1,
      paidThrough: str(m["paid_through"]), renewsAt: str(m["renews_at"]), trialEndsAt: str(m["trial_ends_at"]), endsAt: str(m["ends_at"]), pausesAt: str(m["pauses_at"]), nextLevel: idOf(m["next_level_id"]) === null ? null : levelName(m["next_level_id"]),
    },
    money,
    payments: [...periods].sort((a, b) => byDate("starts_on")(a, b) || byDate("created_at")(a, b)).map((p) => ({ id: String(p["id"]), membershipId: String(p["membership_id"]), level: str(p["level_name"]) ?? levelName(p["level_id"]), kind: str(p["kind"]) ?? "period", from: String(p["starts_on"]).slice(0, 10), until: String(p["ends_on"]).slice(0, 10), amount: num(p["amount"]) ?? 0, due: num(p["due"]) ?? 0, state: str(p["state"]) ?? "" })),
    wrote: [...posts.slice(0, 3).map(word("post")), ...comments.slice(0, 3).map(word("answer"))].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 3),
    decided: [...decisions].sort(newest("given_at")).map((d) => ({ id: String(d["id"]), state: str(d["state"]) ?? "", rule: str(d["rule"]), reason: str(d["reason"]), by: by(d["by_user"]), at: str(d["given_at"]) ?? String(d["created_at"]), until: str(d["until"]) })),
    ofTeam: crew.length > 0,
    namesake: namesakes.of(id, faceOf(person, card ?? null).name),
    moneyOpen: ban === undefined || !yes(ban["was_member"]) || str(ban["settled"]) !== null || ban["money"] === "nothing_runs" ? null : { decisionId: String(ban["id"]), membershipId: idOf(ban["membership_id"]), wish: str(ban["money"]) },
    asked: answers.flatMap((a) => (str(a["answer"]) === null ? [] : [{ question: str(a["question"]) ?? "", answer: str(a["answer"])! }])),
    spaces: spaces.filter((s) => s["kind"] !== "members").sort((a, b) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0)).flatMap((s): MemberSpace[] => {
      const key = String(s["id"]);
      const list = lists.find((l) => String(l["space_id"]) === key && (l["left_at"] ?? null) === null);
      return s["access"] === "all" || covered.includes(key) || list !== undefined ? [{ id: key, name: str(s["name"]) ?? "", listed: list === undefined ? null : String(list["id"]), helper: list?.["role"] === "helper", open: s["door"] === "in" }] : [];
    }),
    threads,
    note: str(admission?.["staff_note"]),
  };
}

export const saveNote = async (port: TeamPort, admissionId: string, note: string): Promise<void> => void (await port.update("admissions", admissionId, { staff_note: note.trim() === "" ? null : note.trim() }));

/** What a level opens, for putting somebody on the lists of its spaces: no membership, no payment, no end by itself. */
export interface ByHand { levels: { id: string; name: string; spaces: string[] }[]; spaces: { id: string; name: string }[] }
export async function readByHand(port: TeamPort): Promise<ByHand> {
  const [levels, opens, spaces] = await Promise.all([port.rows("levels"), port.rows("level_spaces"), port.rows("spaces")]);
  const shut = spaces.filter((s) => s["access"] !== "all" && s["kind"] !== "members").sort((a, b) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0));
  return {
    spaces: shut.map((s) => ({ id: String(s["id"]), name: str(s["name"]) ?? "" })),
    levels: levels.filter((l) => yes(l["active"])).map((l) => ({ id: String(l["id"]), name: str(l["name"]) ?? "", spaces: opens.filter((o) => String(o["level_id"]) === String(l["id"]) && shut.some((s) => String(s["id"]) === String(o["space_id"]))).map((o) => String(o["space_id"])) })).filter((l) => l.spaces.length > 0),
  };
}
export async function openByHand(port: TeamPort, personId: string, spaceIds: readonly string[]): Promise<void> {
  for (const space of spaceIds) await putOnList(port, space, personId, "member");
}
export { takeOffList };

/** Ends a ban or a pause: a decision like any other, with a reason, which the person gets by mail. */
export async function lift(port: TeamPort, who: { id: string; admissionId: string }, reason: string): Promise<void> {
  const made = await port.create("decisions", { person_id: who.id, admission_id: who.admissionId, reason: reason.trim() });
  await port.update("decisions", String(made["id"]), { state: "lifted" });
}
/**
 * What became of the money after a ban. Adminium ends the membership and gives the sum back; the decision then says so, and
 * the person is told. `refund` null: nothing goes back, and `why` says why.
 */
export async function settleBan(port: TeamPort, open: MoneyOpen, money: MoneyPanel | null, how: { end: boolean; refund: number | null; why: string }): Promise<void> {
  if (money !== null) {
    if (how.end && money.actions.includes("cancel-now")) await endNow(port, money.id, how.refund);
    else if (!how.end && money.actions.includes("cancel")) await port.act(money.id, { action: "cancel" });
  }
  await port.update("decisions", open.decisionId, how.refund === null ? { settled: "kept", settled_reason: how.why.trim() } : { settled: "refunded", settled_sum: how.refund.toFixed(2) });
}
/** The membership has ended, and the payment service did not give the money back. */
export class NotGivenBack extends Error {}
/** Ends it today. A sum goes back only of the period that runs, and never more than was paid for it. */
export async function endNow(port: TeamPort, moneyId: string, refund: number | null): Promise<void> {
  const answer = (await port.act(moneyId, { action: "cancel-now", refund: refund === null ? null : refund.toFixed(2) })) as { refunded?: boolean | null };
  if (refund !== null && answer.refunded === false) throw new NotGivenBack("the membership ended, the refund did not go through");
}
