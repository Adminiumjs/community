/**
 * What waits for somebody of the team now. Two requests, with nobody in the community or with some thousand people: the first
 * counts, and reads the few rows that are shown; the second names whoever stands in them. Each part answers for itself, so one
 * that cannot be read takes no other with it.
 */
import { ANSWERS } from "../../app/features.ts";
import type { Answer, MoneyPanel, Question, TeamPort, SampleNow } from "../../staff/port.ts";
import { dayIn, instantIn, mondayOf } from "../../i18n/format.ts";
import { eq, oneOf } from "../people/ask.ts";
import { endNow } from "../people/member.ts";
import { filesOf, idOf, num, str, yes, type Row } from "../core/rows.ts";
import { askAbout, CARDS, countOf, IN, namer, PEOPLE, rowsOf } from "./crowd.ts";
import { DUE, dueOf as dueNotices, type Due } from "./due.ts";
import { mine, START, startOf, tonightLeft, type Card, type StartNow } from "./start.ts";
import { BOUND } from "./who.ts";

/** A part of the page: what it read, or that it could not be read. */
export type Part<T> = { ok: true; value: T } | { ok: false };
const part = <T,>(work: () => T): Part<T> => {
  try {
    return { ok: true, value: work() };
  } catch {
    return { ok: false };
  }
};

export interface Report { id: string; target: string; reason: string; police: boolean; space: string | null; due: string | null }
export interface Objection { id: string; name: string | null; text: string; what: string; decisionId: string }
export interface Decide { reports: Report[]; objections: Objection[] }
/** Why somebody who has a membership is not in the community. */
export type OutBy = "banned" | "refused" | "waiting" | "left" | "young";
/** Somebody who is not in, and has a membership all the same: it opens nothing for them. */
export interface Out {
  membershipId: string;
  personId: string;
  name: string | null;
  by: OutBy;
  level: string;
  /** Adminium takes money for it again: this sum, on this day (null: not known). */
  renews: boolean;
  next: number | null;
  nextOn: string | null;
  /** The last day it runs, when that is known. */
  until: string | null;
  /** A decision whose money nobody has settled yet: that is done with the member's own page. */
  decisionId: string | null;
}
export interface Settle {
  /** Banned, the membership has ended, and nobody has said yet what became of the money. */
  bans: { decisionId: string; personId: string; name: string | null; at: string; membershipId: string | null }[];
  out: Out[];
  /** They declared that they withdraw, and the payment service did not answer: a person ends it. `late`: it came after the last day (`until`), so it is a wish. */
  withdrew: { membershipId: string; personId: string; name: string | null; level: string; at: string; late: boolean; until: string; ends: boolean }[];
  /** A renewal that did not go through. */
  late: { personId: string; name: string | null; level: string }[];
  /** Asked to end for a serious reason: Adminium keeps the list, and its time runs. */
  serious: { personId: string | null; name: string | null; at: string }[];
  /** Sent by the form for withdrawing, and nobody has looked at it. */
  withdrawals: { id: string; name: string; email: string; contract: string; which: string | null; at: string }[];
  /** Announced to members, and its day has come. */
  due: Due[];
}
export interface Waiting { id: string; title: string; body: string; picture: string | null; space: string; spaceId: string; at: string; by: string | null; personId: string | null; first: boolean }
export interface Asking { id: string; personId: string | null; name: string | null; answer: string | null }
export interface Week { joined: number; left: number; posts: number; next: { id: string; title: string; at: string; coming: number; places: number | null } | null }
export interface TodayNow {
  decide: Part<Decide>;
  settle: Part<Settle>;
  waiting: Part<{ n: number; list: Waiting[] }>;
  asking: Part<{ n: number; list: Asking[] }>;
  messages: Part<number>;
  quiet: Part<{ n: number; days: number }>;
  /** How many payments are late in all; the settling part shows the first ones. */
  late: number;
  week: Part<Week>;
  card: Card | null;
}

export const dueOf = (r: Row): string | null => (r["source"] === "police" ? str(r["due_police"]) : r["reason"] === "intimate" ? str(r["due_intimate"]) : str(r["due_other"]));
/** Rows of one kind that are read for the page; whatever there is beyond them comes up when these are done. */
const SHOWN = 30;
const LATE = 10;
const AT_THE_DOOR = 4;
const NOT_IN = ["applied", "refused", "banned", "left"];
const DAY = 86_400_000;

const questionsOf = (port: TeamPort, answers: boolean): Record<string, Question> => {
  const now = new Date(port.now()).toISOString();
  const today = dayIn(now, port.zone());
  const monday = instantIn(mondayOf(today), "00:00", port.zone());
  const since = (column: string) => ({ column, op: "gte" as const, value: monday });
  const waits = [eq("state", "shown"), eq("waiting", 1), eq("space_id.door", "in")];
  return {
    reports: { table: "reports", where: [eq("state", "open")], most: SHOWN * 3 },
    objections: { table: "objections", where: [eq("state", "open")], most: SHOWN },
    bans: { table: "decisions", where: [eq("state", "banned"), eq("was_member", true), { column: "settled", op: "is_null" }, { column: "money", op: "neq", value: "nothing_runs" }], order: "given_at.asc,id.asc", most: SHOWN },
    // By what people are now, never by what a decision said of them: a payment page opened before a ban is paid after it.
    out: { table: "memberships", where: [oneOf("status", BOUND)], any: [{ column: "person_id.standing", op: "is_null" }, oneOf("person_id.standing", NOT_IN)], order: "status.asc,id.asc", most: SHOWN * 3 },
    withdrew: { table: "memberships", where: [{ column: "withdrew_at", op: "not_null" }, { column: "status", op: "neq", value: "ended" }], most: SHOWN },
    late: { table: "memberships", where: [eq("status", "past_due"), oneOf("person_id.standing", IN)], most: LATE },
    lateAll: { table: "memberships", where: [eq("status", "past_due"), oneOf("person_id.standing", IN)], count: true },
    serious: { table: "serious_requests", where: [eq("state", "open")], most: SHOWN },
    ...(port.me().can("withdrawal_notices", "update") ? { withdrawals: { table: "withdrawal_notices", where: [eq("checked", false)], most: SHOWN } } : {}),
    ...(port.me().can("levels", "update") ? DUE(today) : {}),
    levelNames: { table: "levels" },
    ...(answers ? { waiting: { table: "posts", where: waits, order: "created_at.asc,id.asc", most: 200 }, waitingAll: { table: "posts", where: waits, count: true } } : {}),
    asking: { table: "admissions", where: [eq("state", "applied")], order: "created_at.asc,id.asc", most: AT_THE_DOOR },
    askingAll: { table: "admissions", where: [eq("state", "applied")], count: true },
    messages: { table: "threads", where: [eq("state", "open")], count: true },
    joined: { table: "admissions", where: [since("let_in_at")], count: true },
    left: { table: "admissions", where: [since("left_at"), eq("state", "left")], count: true },
    posts: { table: "posts", where: [since("created_at"), eq("state", "shown")], count: true },
    next: { table: "events", where: [eq("state", "published"), { column: "starts_at", op: "gte", value: now }], order: "starts_at.asc,id.asc", most: 1 },
    settings: { table: "settings", most: 1 },
    team: { table: "team" },
    spaces: { table: "spaces" },
  };
};
const NONE: Answer = { ok: true, rows: [], n: 0, by: new Map() };

/** `answers`: whether the team can answer a post from here; without it a list of what waits for an answer could only grow. */
export async function readToday(port: TeamPort, { answers = ANSWERS }: { answers?: boolean } = {}): Promise<TodayNow> {
  const a = await port.ask(questionsOf(port, answers));
  const of = (key: string): Answer => a[key] ?? NONE;
  const some = (key: string): Row[] => { const x = of(key); return x.ok ? x.rows : []; };
  const days = num(some("settings")[0]?.["quiet_after_days"]) ?? 30;
  const persons = [...some("objections"), ...some("bans"), ...some("out"), ...some("withdrew"), ...some("late"), ...some("serious"), ...some("waiting"), ...some("asking")].map((r) => r["person_id"]);
  const [about, more] = await Promise.all([
    askAbout(port, persons, {
      people: PEOPLE, cards: CARDS,
      bans: (ids) => ({ table: "decisions", where: [oneOf("person_id", ids), eq("state", "banned")], order: "given_at.desc,id.desc" }),
    }).catch(() => null),
    port.ask({
      quiet: { table: "people", where: [eq("standing", "active"), { column: "seen_at", op: "lt", value: new Date(port.now() - days * DAY).toISOString() }], count: true },
      objected: { table: "decisions", where: [oneOf("id", some("objections").map((o) => idOf(o["decision_id"])).filter((id) => id !== null))] },
      answers: { table: "join_answers", where: [oneOf("admission_id", some("asking").map((x) => x["id"]))], order: "id.asc" },
    }),
  ]);
  const people = new Map((about?.people ?? []).map((p) => [String(p["id"]), p]));
  const named = namer(about?.people ?? [], about?.cards ?? []);
  const nameOf = (id: unknown): string | null => {
    if (about === null) throw new Error("nobody could be named");
    return named(id);
  };
  const levelRows = new Map(some("levelNames").map((l) => [String(l["id"]), l]));
  const levelOf = (m: Row) => str(levelRows.get(String(m["level_id"]))?.["name"]) ?? "";
  const spaces = new Map(some("spaces").map((s) => [String(s["id"]), s]));
  const now = new Date(port.now()).toISOString();

  const decide = (): Decide => ({
    reports: rowsOf(of("reports")).map((r) => ({ id: String(r["id"]), target: str(r["target"]) ?? "", reason: str(r["reason"]) ?? "", police: r["source"] === "police", space: r["space_id"] == null ? null : str(spaces.get(String(r["space_id"]))?.["name"]), due: dueOf(r) })).sort((x, y) => (x.due ?? "9").localeCompare(y.due ?? "9")),
    objections: rowsOf(of("objections")).map((o) => {
      const d = rowsOf(more.objected).find((x) => String(x["id"]) === String(o["decision_id"]));
      return { id: String(o["id"]), name: nameOf(o["person_id"] ?? d?.["person_id"]), text: str(o["text"]) ?? "", what: str(d?.["state"]) ?? "", decisionId: String(o["decision_id"] ?? "") };
    }),
  });
  const settle = (): Settle => {
    // One that came too late may be left as it is, like anything else; one in time may not.
    const withdrew = rowsOf(of("withdrew")).filter((m) => num(m["late_mark"]) !== 1 || str(m["let_run"]) === null);
    const out = rowsOf(of("out")).filter((m) => !withdrew.some((w) => w["id"] === m["id"])).flatMap((m): Out[] => {
      const id = String(m["person_id"]);
      const standing = str(people.get(id)?.["standing"]);
      const ends = m["status"] === "ending" || str(m["ends_at"]) !== null;
      const ban = (about?.bans ?? []).find((d) => String(d["person_id"]) === id);
      const open = ban !== undefined && str(ban["settled"]) === null && yes(ban["was_member"]);
      // Whoever left of their own accord has what they paid for until it is over.
      if (standing === "left" && ends) return [];
      // It ends, and the owner has said why it may run out. Started again, it is back on the list.
      if (standing === "banned" && ends && ban !== undefined && str(ban["settled"]) !== null) return [];
      if (str(m["let_run"]) !== null && (ends || m["let_run"] !== "ending")) return [];
      const next = num(m["next_price"]) ?? num(levelRows.get(String(m["next_level_id"] ?? m["level_id"]))?.["price"]);
      return [{
        membershipId: String(m["id"]), personId: id, name: nameOf(id), level: levelOf(m), renews: !ends, next: ends ? null : next, nextOn: ends ? null : (str(m["renews_at"]) ?? str(m["trial_ends_at"]) ?? str(m["starts_at"])),
        by: standing === "banned" || standing === "refused" || standing === "left" ? standing : standing === null && !yes(people.get(id)?.["adult"]) ? "young" : "waiting",
        until: str(m["ends_at"]) ?? str(m["paid_through"]), decisionId: open ? String(ban["id"]) : null,
      }];
    });
    return {
      out,
      bans: rowsOf(of("bans")).filter((d) => !out.some((o) => o.decisionId === String(d["id"])) && !withdrew.some((w) => String(w["person_id"]) === String(d["person_id"]))).map((d) => ({ decisionId: String(d["id"]), personId: String(d["person_id"]), name: nameOf(d["person_id"]), at: String(d["given_at"] ?? d["created_at"]), membershipId: idOf(d["membership_id"]) })),
      withdrew: withdrew.map((m) => ({ membershipId: String(m["id"]), personId: String(m["person_id"]), name: nameOf(m["person_id"]), level: levelOf(m), at: String(m["withdrew_at"]), late: num(m["late_mark"]) === 1, until: lastDayToWithdraw(m), ends: m["status"] === "ending" || str(m["ends_at"]) !== null })),
      late: rowsOf(of("late")).map((m) => ({ personId: String(m["person_id"]), name: nameOf(m["person_id"]), level: levelOf(m) })),
      serious: rowsOf(of("serious")).map((s) => ({ personId: idOf(s["person_id"]), name: nameOf(s["person_id"]), at: String(s["created_at"]) })),
      withdrawals: rowsOf(of("withdrawals")).map((w) => ({ id: String(w["id"]), name: str(w["name"]) ?? "", email: str(w["email"]) ?? "", contract: str(w["order_ref"]) ?? "", which: str(w["which"]), at: String(w["received_at"] ?? w["created_at"] ?? now) })),
      due: dueNotices(port, { notices: rowsOf(of("notices")), about: rowsOf(of("about")), offers: rowsOf(of("offers")) }),
    };
  };
  const waiting = () => ({
    n: countOf(of("waitingAll")),
    list: rowsOf(of("waiting")).map((p): Waiting => ({
      id: String(p["id"]), title: str(p["title"]) ?? "", body: str(p["body"]) ?? "", picture: filesOf(p["pictures"])[0]?.id ?? null, space: str(spaces.get(String(p["space_id"]))?.["name"]) ?? "", spaceId: String(p["space_id"]),
      at: String(p["created_at"]), by: nameOf(p["person_id"]), personId: idOf(p["person_id"]), first: num(p["nth"]) === 0,
    })),
  });
  const asking = () => ({
    n: countOf(of("askingAll")),
    list: rowsOf(of("asking")).map((x): Asking => ({ id: String(x["id"]), personId: idOf(x["person_id"]), name: nameOf(x["person_id"]), answer: str(rowsOf(more.answers).find((y) => String(y["admission_id"]) === String(x["id"]))?.["answer"]) })),
  });
  const week = (): Week => {
    const [e] = rowsOf(of("next"));
    return { joined: countOf(of("joined")), left: countOf(of("left")), posts: countOf(of("posts")), next: e === undefined ? null : { id: String(e["id"]), title: str(e["title"]) ?? "", at: String(e["starts_at"]), coming: num(e["coming"]) ?? 0, places: num(e["places"]) } };
  };
  const lateAll = of("lateAll");
  return {
    decide: part(decide), settle: part(settle), waiting: part(waiting), asking: part(asking), messages: part(() => countOf(of("messages"))),
    quiet: part(() => ({ days, n: countOf(more.quiet) })), week: part(week), late: lateAll.ok ? lateAll.n : 0, card: mine(port, some("team")),
  };
}
/** What only the owner's page has besides: whether anybody ever knocked, how much of the start list is open, whether the sample is in. */
export async function readOwners(port: TeamPort): Promise<{ nobody: boolean; left: number; sample: SampleNow; start: StartNow } | null> {
  if (!port.me().can("settings", "update")) return null;
  const [a, reach, ready, sample] = await Promise.all([port.ask({ ...START, anybody: { table: "admissions", count: true } }), port.reach(), port.readiness(), port.sample()]);
  // Nobody ever knocked: then this is the whole start list. Else the names of the first ones are not asked for, and only the count of what is left is read from it.
  const start = startOf(port, a, reach, ready);
  return { nobody: countOf(a.anybody) === 0, left: tonightLeft(start), sample, start };
}

const lastDayToWithdraw = (m: Row): string => new Date(Math.max(Date.parse(String(m["joined_at"])) + 14 * DAY, Date.parse(str(m["starts_at"]) ?? "") || 0)).toISOString();
/** What Adminium says may be done with a membership of somebody who is not in. */
export const readOut = (port: TeamPort, membershipId: string): Promise<MoneyPanel | null> => port.money(membershipId);
export type OutWish = "refund" | "end" | "stop" | "leave";
/** The owner's word on it. `leave` writes down why, and holds until the membership begins to renew again. */
export async function settleOut(port: TeamPort, o: { membershipId: string }, money: MoneyPanel | null, wish: OutWish, why: string): Promise<void> {
  if (wish === "leave") {
    const [now] = await port.rows("memberships", { where: [eq("id", o.membershipId)], most: 1 });
    const ends = now?.["status"] === "ending" || str(now?.["ends_at"]) !== null;
    return void (await port.update("memberships", o.membershipId, { let_run: ends ? "ending" : (str(now?.["status"]) ?? "active"), let_run_reason: why.trim().slice(0, 500) }));
  }
  if (money === null) throw new Error("Adminium keeps no such membership");
  if (wish === "stop") return void (await port.act(money.id, { action: "cancel" }));
  await endNow(port, money.id, wish === "refund" ? money.unused : null);
}
export const allFailed = (t: TodayNow): boolean => [t.decide, t.settle, t.asking, t.messages, t.week].every((p) => !p.ok);
/** Nothing in any part asks for somebody. */
export const nothingWaits = (t: TodayNow): boolean =>
  t.decide.ok && t.decide.value.reports.length + t.decide.value.objections.length === 0 &&
  t.settle.ok && Object.values(t.settle.value).every((l) => l.length === 0) &&
  t.waiting.ok && t.waiting.value.n === 0 && t.asking.ok && t.asking.value.n === 0 && t.messages.ok && t.messages.value === 0;

export interface WholePost { id: string; spaceId: string; title: string; body: string; pictures: { id: string }[]; answers: { id: string; by: string | null; team: boolean; body: string; at: string }[] }
/** A post and what was answered to it, as the team reads it. */
export async function readPost(port: TeamPort, id: string): Promise<WholePost | null> {
  const a = await port.ask({ post: { table: "posts", where: [eq("id", id)], most: 1 }, comments: { table: "comments", where: [eq("post_id", id), eq("state", "shown")], order: "created_at.asc,id.asc" }, team: { table: "team" } });
  const [[post], comments, team] = [rowsOf(a.post), rowsOf(a.comments), rowsOf(a.team)];
  if (post === undefined) return null;
  const about = await askAbout(port, comments.map((c) => c["person_id"]), { people: PEOPLE, cards: CARDS });
  const nameOf = namer(about.people, about.cards);
  return {
    id, spaceId: String(post["space_id"]), title: str(post["title"]) ?? "", body: str(post["body"]) ?? "", pictures: filesOf(post["pictures"]),
    answers: comments.map((c) => ({ id: String(c["id"]), team: yes(c["by_team"]), by: yes(c["by_team"]) ? str(team.find((t) => String(t["id"]) === String(c["team_id"]))?.["name"]) : nameOf(c["person_id"]), body: str(c["body"]) ?? "", at: String(c["created_at"]) })),
  };
}
/** An answer by whoever of the team is signed in, under their own card. */
export const answer = async (port: TeamPort, post: { id: string; spaceId: string }, body: string, cardId: string): Promise<void> => void (await port.create("comments", { space_id: post.spaceId, post_id: post.id, body: body.trim(), by_team: true, team_id: cardId }));
/** A form for withdrawing was looked at. */
export const lookedAt = async (port: TeamPort, id: string): Promise<void> => void (await port.update("withdrawal_notices", id, { checked: true }));
