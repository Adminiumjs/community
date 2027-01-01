/** Somebody's own membership: what Adminium says of it now, what was paid, and the offer as it was sold to them. */
import type { PublicMembership } from "@adminiumjs/public-client";

import { dayIn, timeIn, addDays } from "../../i18n/format.ts";
import type { MemberPort } from "../core/port.ts";
import { idOf, num, str, yes, type Row } from "../core/rows.ts";
import { levelOf, type Level, type Period } from "./offer.ts";

export interface PaidPeriod { id: string; ref: string | null; level: string; kind: "period" | "difference" | "fee" | "trial"; from: string; to: string; amount: number; due: number; /** What went back of it, as booked. */ back: number; state: string }
export interface Sold { name: string; text: string | null; price: number; period: Period; noticeMonths: number; opens: string[] }
export interface Held {
  mine: PublicMembership;
  /** Its level as it is on sale now, or null: it is not sold any more. */
  level: Level | null;
  next: Level | null;
  /** The level's name, on sale or not. */
  name: string;
  /** Oldest first. */
  periods: PaidPeriod[];
  /** The offer as it was, where it is still the level they have. */
  sold: Sold | null;
  soldAt: string | null;
  earlyStart: boolean;
  /** What each period costs them, and what the next charge takes. */
  price: number;
  nextPrice: number;
  period: Period;
  /** The community's own copy of it, by its number. */
  rowId: string | null;
  /** When they declared that they withdraw. */
  withdrewAt: string | null;
  /** The same, with what they were told goes back (null: not to be said in one sum), and whether it came after the last day. */
  declared: { at: string; sum: number | null; late: boolean } | null;
  /** When it was cancelled. */
  endingAt: string | null;
  /** The e-mails about it. */
  mails: MailLine[];
}
/** The e-mails a page may speak of. */
export type ContractMail = "welcome" | "ending" | "withdrawn";
export interface MailLine { kind: string; membershipId: string | null; status: string; at: string }
export async function readContractMails(port: MemberPort): Promise<MailLine[]> {
  const mails = await port.all("my_mails");
  // The mail about a withdrawal hangs on what they declared, and that names the membership.
  const declared = mails.some((m) => idOf(m["declared_id"]) !== null) ? await port.all("withdrawals") : [];
  const about = (m: Row) => idOf(m["membership_id"]) ?? idOf(declared.find((d) => String(d["id"]) === idOf(m["declared_id"]))?.["membership_id"]);
  return mails.map((r) => ({ kind: str(r["kind"]) ?? "", membershipId: about(r), status: str(r["status"]) ?? "", at: String(r["created_at"]) }));
}
/** `sent`: it went out. `coming`: it is written and waits. Null: there is none, so no page speaks of one. */
export function mailed(mails: readonly MailLine[], kind: ContractMail, rowId: string | null, since: string | null = null): "sent" | "coming" | null {
  // One that was cancelled, taken up again and cancelled once more has an older e-mail about the first time.
  const from = since === null ? 0 : Date.parse(since) - 60_000;
  const of = mails.filter((m) => m.kind === kind && rowId !== null && m.membershipId === rowId && Date.parse(m.at) >= from).map((m) => m.status);
  return of.includes("sent") ? "sent" : of.some((s) => s !== "skipped" && s !== "failed") ? "coming" : null;
}

const KINDS = ["period", "difference", "fee", "trial"] as const;
export const periodOf = (r: Row): PaidPeriod => ({ id: String(r["id"]), ref: str(r["ref"]), level: str(r["level_name"]) ?? "", kind: KINDS.find((k) => k === r["kind"]) ?? "period", from: String(r["starts_on"]).slice(0, 10), to: String(r["ends_on"]).slice(0, 10), amount: num(r["amount"]) ?? 0, due: num(r["due"]) ?? 0, back: num(r["given_back"]) ?? 0, state: str(r["state"]) ?? "" });

/** The most wanted first: what runs, what waits to begin, a sign-up still open, what ended last. */
const RANK: Record<PublicMembership["status"], number> = { active: 0, trialing: 0, past_due: 0, cancelling: 0, paused: 1, lapsed: 1, scheduled: 2, pending: 3, ended: 4 };
export const inOrder = (all: readonly PublicMembership[]): PublicMembership[] => [...all].sort((a, b) => RANK[a.status] - RANK[b.status] || Date.parse(b.startedAt) - Date.parse(a.startedAt));
/** Runs, or will: a contract somebody has. */
export const stands = (m: PublicMembership): boolean => m.status !== "pending" && m.status !== "ended";

export async function readMine(port: MemberPort): Promise<PublicMembership[]> {
  // Without its list of actions, a membership is shown and nothing is offered on it.
  return inOrder((await port.memberships.mine()).memberships.filter((m) => m.paidByOther !== true).map((m) => ({ ...m, actions: (m.actions as typeof m.actions | undefined) ?? [] })));
}
/** Everything of theirs, the most wanted first. */
export async function readHeld(port: MemberPort): Promise<Held[]> {
  // Adminium settles an open sign-up while it answers this: what was written down is read after it.
  const mine = await readMine(port);
  if (mine.length === 0) return [];
  const [mails, rows, periods, offers, levels, opens, spaces] = await Promise.all([readContractMails(port).catch(() => []), port.all("memberships"), port.all("membership_periods"), port.all("offer_copies").catch(() => []), port.all("levels"), port.all("level_spaces"), port.all("shop_spaces")]);
  const shelf = new Map(levels.map((r) => [String(r["id"]), levelOf(r, spaces.filter((s) => s["access"] !== "all" && opens.some((o) => idOf(o["level_id"]) === String(r["id"]) && idOf(o["space_id"]) === String(s["id"]))).map((s) => ({ id: String(s["id"]), name: str(s["name"]) ?? "", about: str(s["about"]), kind: str(s["kind"]) ?? "talk", free: false, picture: null })), opens.some((o) => idOf(o["level_id"]) === String(r["id"])))]));
  // The community's own copy of each: matched by its level and the day it was taken out, as neither names the other.
  const left = [...rows];
  return mine.map((m) => {
    const near = left.filter((r) => idOf(r["level_id"]) === m.plan).sort((a, b) => away(a, m) - away(b, m))[0];
    if (near !== undefined) left.splice(left.indexOf(near), 1);
    const own = near === undefined ? [] : periods.filter((p) => idOf(p["membership_id"]) === String(near["id"])).map(periodOf).sort((a, b) => a.from.localeCompare(b.from) || Number(a.id) - Number(b.id));
    const offer = offers.find((o) => String(o["id"]) === idOf(near?.["offer_id"]) && idOf(o["level_id"]) === m.plan);
    const level = shelf.get(m.plan) ?? null;
    const next = m.nextPlan === null ? null : (shelf.get(m.nextPlan) ?? null);
    const name = level?.name ?? str(offer?.["name"]) ?? own.at(-1)?.level ?? "";
    const last = own.filter((p) => p.kind === "period" && p.level === name && p.amount > 0).at(-1);
    const price = num(near?.["own_price"]) ?? last?.amount ?? num(offer?.["price"]) ?? level?.price ?? 0;
    const moves = str(near?.["price_moves_at"]);
    const sold: Sold | null = offer === undefined ? null : { name: str(offer["name"]) ?? "", text: str(offer["text"]), price: num(offer["price"]) ?? 0, period: levelOf(offer).period, noticeMonths: num(offer["notice_months"]) ?? 0, opens: (str(offer["opens"]) ?? "").split(",").map((s) => s.trim()).filter((s) => s !== "") };
    return {
      mine: m, level, next, name, periods: own, sold, soldAt: str(near?.["joined_at"]) ?? m.startedAt, earlyStart: yes(near?.["early_start"]), price,
      rowId: near === undefined ? null : String(near["id"]), withdrewAt: str(near?.["withdrew_at"]), declared: near === undefined || str(near["withdrew_at"]) === null ? null : { at: str(near["withdrew_at"])!, sum: num(near["owed_back"]), late: num(near["late_mark"]) === 1 }, endingAt: str(near?.["ending_at"]), mails,
      nextPrice: num(near?.["next_price"]) ?? next?.price ?? (moves !== null && level !== null && m.renewsAt !== null && Date.parse(moves) <= Date.parse(m.renewsAt) ? level.price : price),
      period: level?.period ?? sold?.period ?? "month",
    };
  });
}
const away = (r: Row, m: PublicMembership): number => Math.abs(Date.parse(String(r["joined_at"] ?? m.startedAt)) - Date.parse(m.startedAt));

/**
 * Whether an end at this moment comes later than what is paid for, free, or not begun: a minimum term, or a day they named
 * themselves. What falls due before it is still charged.
 */
export function goesOn(mine: Pick<PublicMembership, "paidThrough" | "trialEndsAt" | "startsAt">, at: string | null): boolean {
  const reach = mine.paidThrough ?? mine.trialEndsAt ?? mine.startsAt ?? null;
  return at !== null && reach !== null && Date.parse(at) - Date.parse(reach) > 2 * 86_400_000;
}

const DAYS: Record<Period, number> = { day: 1, week: 7, month: 30, year: 365 };
/**
 * Whether a cancelled membership may run on past the end it names. Not every payment service says the day when a minimum term
 * ends: then the end named is that of the paid period, though the term, counted from its first day, is not over by then.
 */
export function mayRunOn({ mine, level }: Pick<Held, "mine" | "level">): boolean {
  if (level === null || level.minimum === 0 || mine.status === "ended" || mine.endsAt === null || goesOn(mine, mine.endsAt)) return false;
  return Date.parse(mine.startsAt ?? mine.startedAt) + level.minimum * level.every * DAYS[level.period] * 86_400_000 > Date.parse(mine.endsAt) + 2 * 86_400_000;
}

/** The last day of something that ends at this moment: one that ends at midnight was last open the day before. */
export function lastDay(moment: string, zone: string): string {
  const day = dayIn(moment, zone);
  return timeIn(moment, zone) === "00:00" && moment.length > 10 ? addDays(day, -1) : day;
}
/**
 * What the first charge of a period takes; null once one was paid. The joining fee comes with it, but not where it was charged on
 * its own: with free days that is at the order, and some payment services do so before a later start as well.
 */
export const firstCharge = (held: Held): number | null =>
  held.periods.some((p) => p.kind === "period" && p.amount > 0 && p.state !== "due" && p.state !== "void") ? null : held.nextPrice + (held.mine.status === "scheduled" && feeApart(held) === null ? (held.level?.joiningFee ?? 0) : 0);
/** The joining fee, where it was charged on its own. */
export const feeApart = (held: Held): number | null => held.periods.find((p) => p.kind === "fee" && p.amount > 0 && p.state !== "void")?.amount ?? null;
/** What was paid, newest first: a trial that cost nothing is no receipt. */
export const receiptsOf = (held: Held): PaidPeriod[] => [...held.periods].filter((p) => p.amount > 0 && ["paid", "refunded", "disputed"].includes(p.state)).reverse();
/** Whether free days were had before: Adminium gives them once, and says nothing when it leaves them out. */
export const hadTrial = async (port: MemberPort): Promise<boolean> => (port.signedIn() ? (await port.all("memberships").catch(() => [])).some((r) => str(r["trial_ends_at"]) !== null && r["status"] !== "pending") : false);
