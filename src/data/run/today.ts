/** What waits for somebody of the team now. Each part is read by itself, so one that cannot be read takes no other with it. */
import type { TeamPort } from "../../staff/port.ts";
import { dayIn, instantIn, mondayOf } from "../../i18n/format.ts";
import { filesOf, idOf, num, str, yes, type Row } from "../core/rows.ts";
import { readLevels, type NoticeLine } from "./levels.ts";

/** A part of the page: what it read, or that it could not be read. */
export type Part<T> = { ok: true; value: T } | { ok: false };
const part = <T,>(work: Promise<T>): Promise<Part<T>> => work.then((value): Part<T> => ({ ok: true, value }), (): Part<T> => ({ ok: false }));

export interface Report { id: string; target: string; reason: string; police: boolean; space: string | null; due: string | null }
export interface Objection { id: string; name: string | null; text: string; what: string; decisionId: string }
export interface Decide { reports: Report[]; objections: Objection[] }
export interface Settle {
  bans: { decisionId: string; personId: string; name: string | null; at: string; money: string | null; membershipId: string | null }[];
  /** A renewal that did not go through. */
  late: { personId: string; name: string | null; level: string }[];
  /** Asked to end for a serious reason: Adminium keeps the list, and its time runs. */
  serious: { personId: string | null; name: string | null; at: string }[];
  /** Sent by the form for withdrawing, and nobody has looked at it. */
  withdrawals: { id: string; name: string; email: string; contract: string; which: string | null; at: string }[];
  /** Announced to members, and its day has come. */
  due: NoticeLine[];
}
export interface Waiting { id: string; title: string; body: string; picture: string | null; space: string; spaceId: string; at: string; by: string | null; personId: string | null; first: boolean }
export interface Asking { id: string; personId: string | null; name: string | null; answer: string | null }
export interface Week { joined: number; left: number; posts: number; next: { id: string; title: string; at: string; coming: number; places: number | null } | null }
export interface TodayNow {
  decide: Part<Decide>;
  settle: Part<Settle>;
  waiting: Part<Waiting[]>;
  asking: Part<Asking[]>;
  messages: Part<number>;
  quiet: Part<{ n: number; days: number }>;
  week: Part<Week>;
}

const eq = (column: string, value: unknown) => ({ column, op: "eq" as const, value });
/** The names people go by here: on their card, else as they signed in. */
async function readNames(port: TeamPort): Promise<(id: unknown) => string | null> {
  const [cards, people] = await Promise.all([port.rows("profiles"), port.rows("people")]);
  const names = new Map(people.map((p) => [String(p["id"]), str(p["name"])]));
  for (const c of cards) if (str(c["name"]) !== null) names.set(String(c["person_id"]), str(c["name"]));
  return (id) => names.get(String(id)) ?? null;
}
export const dueOf = (r: Row): string | null => (r["source"] === "police" ? str(r["due_police"]) : r["reason"] === "intimate" ? str(r["due_intimate"]) : str(r["due_other"]));

export function readToday(port: TeamPort): Promise<TodayNow> {
  const names = readNames(port);
  const spaces = port.rows("spaces").then((rows) => new Map(rows.map((s) => [String(s["id"]), s])));
  const spaceName = async (id: unknown) => str((await spaces).get(String(id))?.["name"]);
  const me = port.me();
  const now = new Date(port.now()).toISOString();
  const today = dayIn(now, port.zone());

  const decide = async (): Promise<Decide> => {
    const [reports, objections, nameOf] = await Promise.all([port.rows("reports", { where: [eq("state", "open")] }), port.rows("objections", { where: [eq("state", "open")] }), names]);
    const decisions = await port.rows("decisions", { where: [{ column: "id", op: "in", value: objections.map((o) => idOf(o["decision_id"])).filter((id) => id !== null) }] });
    return {
      reports: (await Promise.all(reports.map(async (r) => ({ id: String(r["id"]), target: str(r["target"]) ?? "", reason: str(r["reason"]) ?? "", police: r["source"] === "police", space: r["space_id"] == null ? null : await spaceName(r["space_id"]), due: dueOf(r) })))).sort((a, b) => (a.due ?? "9").localeCompare(b.due ?? "9")),
      objections: objections.map((o) => {
        const d = decisions.find((x) => String(x["id"]) === String(o["decision_id"]));
        return { id: String(o["id"]), name: nameOf(o["person_id"] ?? d?.["person_id"]), text: str(o["text"]) ?? "", what: str(d?.["state"]) ?? "", decisionId: String(o["decision_id"] ?? "") };
      }),
    };
  };
  const settle = async (): Promise<Settle> => {
    const [bans, late, serious, withdrawals, levels, nameOf] = await Promise.all([
      port.rows("decisions", { where: [eq("state", "banned"), eq("was_member", true)] }),
      port.rows("memberships", { where: [eq("status", "past_due")] }),
      port.rows("serious_requests", { where: [eq("state", "open")] }),
      me.can("withdrawal_notices", "update") ? port.rows("withdrawal_notices", { where: [eq("checked", false)] }) : [],
      readLevels(port), names,
    ]);
    return {
      bans: bans.filter((d) => str(d["settled"]) === null && d["money"] !== "nothing_runs").map((d) => ({ decisionId: String(d["id"]), personId: String(d["person_id"]), name: nameOf(d["person_id"]), at: String(d["given_at"] ?? d["created_at"]), money: str(d["money"]), membershipId: idOf(d["membership_id"]) })),
      late: late.map((m) => ({ personId: String(m["person_id"]), name: nameOf(m["person_id"]), level: levels.levels.find((l) => l.id === String(m["level_id"]))?.name ?? "" })),
      serious: serious.map((s) => ({ personId: idOf(s["person_id"]), name: nameOf(s["person_id"]), at: String(s["created_at"]) })),
      withdrawals: withdrawals.map((w) => ({ id: String(w["id"]), name: str(w["name"]) ?? "", email: str(w["email"]) ?? "", contract: str(w["order_ref"]) ?? "", which: str(w["which"]), at: String(w["received_at"] ?? w["created_at"] ?? now) })),
      due: me.can("levels", "update") ? levels.notices.filter((n) => n.due) : [],
    };
  };
  const waiting = async (): Promise<Waiting[]> => {
    const [posts, nameOf, all] = await Promise.all([port.rows("posts", { where: [eq("state", "shown"), eq("waiting", 1)], order: "created_at.asc" }), names, spaces]);
    return posts.filter((p) => all.get(String(p["space_id"]))?.["door"] === "in").map((p) => ({
      id: String(p["id"]), title: str(p["title"]) ?? "", body: str(p["body"]) ?? "", picture: filesOf(p["pictures"])[0]?.id ?? null, space: str(all.get(String(p["space_id"]))?.["name"]) ?? "", spaceId: String(p["space_id"]),
      at: String(p["created_at"]), by: nameOf(p["person_id"]), personId: idOf(p["person_id"]), first: num(p["nth"]) === 0,
    }));
  };
  const asking = async (): Promise<Asking[]> => {
    const applied = await port.rows("admissions", { where: [eq("state", "applied")], order: "created_at.asc" });
    const [answers, nameOf] = await Promise.all([port.rows("join_answers", { where: [{ column: "admission_id", op: "in", value: applied.map((a) => a["id"]) }] }), names]);
    return applied.map((a) => ({ id: String(a["id"]), personId: idOf(a["person_id"]), name: nameOf(a["person_id"]), answer: str(answers.find((x) => String(x["admission_id"]) === String(a["id"]))?.["answer"]) }));
  };
  const quiet = async () => {
    const [settings, admissions, people] = await Promise.all([port.rows("settings", { most: 1 }), port.rows("admissions", { where: [eq("state", "active")] }), port.rows("people")]);
    const days = num(settings[0]?.["quiet_after_days"]) ?? 30;
    const line = port.now() - days * 86_400_000;
    const seen = new Map(people.map((p) => [String(p["id"]), str(p["seen_at"])]));
    // Somebody who was let in and never came counts from the day they were let in.
    return { days, n: admissions.filter((a) => str(a["let_in_at"]) !== null && Date.parse(seen.get(String(a["person_id"])) ?? String(a["let_in_at"])) < line).length };
  };
  const week = async (): Promise<Week> => {
    const monday = instantIn(mondayOf(today), "00:00", port.zone());
    const since = (column: string) => ({ column, op: "gte" as const, value: monday });
    const [joined, left, posts, events] = await Promise.all([
      port.rows("admissions", { where: [since("let_in_at")] }), port.rows("admissions", { where: [since("left_at"), eq("state", "left")] }), port.rows("posts", { where: [since("created_at"), eq("state", "shown")] }),
      port.rows("events", { where: [eq("state", "published"), { column: "starts_at", op: "gte", value: now }], order: "starts_at.asc", most: 1 }),
    ]);
    const [e] = events;
    return { joined: joined.length, left: left.length, posts: posts.length, next: e === undefined ? null : { id: String(e["id"]), title: str(e["title"]) ?? "", at: String(e["starts_at"]), coming: num(e["coming"]) ?? 0, places: num(e["places"]) } };
  };
  const messages = async () => (await port.rows("threads", { where: [eq("state", "open")] })).length;
  // A promise nobody waited for yet must not end the page when it fails: each part answers for it.
  names.catch(() => undefined);
  spaces.catch(() => undefined);
  return Promise.all([part(decide()), part(settle()), part(waiting()), part(asking()), part(messages()), part(quiet()), part(week())]).then(([d, s, w, a, m, q, k]) => ({ decide: d, settle: s, waiting: w, asking: a, messages: m, quiet: q, week: k }));
}
export const allFailed = (t: TodayNow): boolean => Object.values(t).every((p) => !p.ok);
/** Nothing in any part asks for somebody. */
export const nothingWaits = (t: TodayNow): boolean =>
  t.decide.ok && t.decide.value.reports.length + t.decide.value.objections.length === 0 &&
  t.settle.ok && Object.values(t.settle.value).every((l) => l.length === 0) &&
  t.waiting.ok && t.waiting.value.length === 0 && t.asking.ok && t.asking.value.length === 0 && t.messages.ok && t.messages.value === 0;

export interface WholePost { id: string; spaceId: string; title: string; body: string; pictures: { id: string }[]; answers: { id: string; by: string | null; team: boolean; body: string; at: string }[] }
/** A post and what was answered to it, as the team reads it. */
export async function readPost(port: TeamPort, id: string): Promise<WholePost | null> {
  const [[post], comments, team, nameOf] = await Promise.all([port.rows("posts", { where: [eq("id", id)], most: 1 }), port.rows("comments", { where: [eq("post_id", id), eq("state", "shown")], order: "created_at.asc" }), port.rows("team"), readNames(port)]);
  if (post === undefined) return null;
  return {
    id, spaceId: String(post["space_id"]), title: str(post["title"]) ?? "", body: str(post["body"]) ?? "", pictures: filesOf(post["pictures"]),
    answers: comments.map((c) => ({ id: String(c["id"]), team: yes(c["by_team"]), by: yes(c["by_team"]) ? str(team.find((t) => String(t["id"]) === String(c["team_id"]))?.["name"]) : nameOf(c["person_id"]), body: str(c["body"]) ?? "", at: String(c["created_at"]) })),
  };
}
/** An answer by whoever of the team is signed in, under their own card. */
export const answer = async (port: TeamPort, post: { id: string; spaceId: string }, body: string, cardId: string): Promise<void> => void (await port.create("comments", { space_id: post.spaceId, post_id: post.id, body: body.trim(), by_team: true, team_id: cardId }));
/** A form for withdrawing was looked at. */
export const lookedAt = async (port: TeamPort, id: string): Promise<void> => void (await port.update("withdrawal_notices", id, { checked: true }));
