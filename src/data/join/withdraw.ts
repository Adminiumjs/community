/**
 * What a withdrawal gives back, by the day, as Adminium works it out when it is asked (`jn` contract test holds the two together).
 *
 * Adminium says neither before nor after a withdrawal how much it is. A person is told the sum before they press, so it is
 * worked out here, once, from Adminium's own record of what was paid.
 */
import type { PublicMembership } from "@adminiumjs/public-client";

import { Refused, type MemberPort } from "../core/port.ts";
import { idOf } from "../core/rows.ts";
import type { Held, PaidPeriod } from "./membership.ts";

const DAY = 86_400_000;
/** The days to change one's mind. */
export const WITHDRAW_DAYS = 14;

export interface GiveBack {
  back: number;
  paid: number;
  /** Of how many days; null where nothing was used up: it had not begun, or they never asked to start early. */
  used: { days: number; of: number } | null;
}
const cents = (amount: number) => Math.round(amount * 100);

export function giveBack(mine: Pick<PublicMembership, "paidThrough" | "coolingOffUntil" | "startedAt" | "startsAt">, periods: readonly PaidPeriod[], earlyStart: boolean, now: number): GiveBack {
  const paid = periods.filter((p) => p.state === "paid" && p.kind !== "trial" && p.amount > 0);
  // Withdrawing from a renewal gives back that renewal; what came before it stands.
  const renewal = mine.coolingOffUntil != null && now > ownUntil(mine);
  const counted = renewal ? paid.filter((p) => p.kind === "period").slice(-1) : paid;
  const through = mine.paidThrough === null ? null : Date.parse(mine.paidThrough);
  let back = 0;
  let used: GiveBack["used"] = null;
  for (const p of counted) {
    if (p.kind === "fee" || (!earlyStart && !renewal) || through === null) {
      back += cents(p.amount);
      continue;
    }
    const of = Math.max(1, Math.round((Date.parse(p.to) - Date.parse(p.from)) / DAY));
    // The end is known to the minute only for the period that runs now; it is the same one each of these ends with.
    const left = Math.max(0, Math.min(of, Math.floor((through - now) / DAY)));
    back += Math.floor((cents(p.amount) * left) / of);
    if (p.kind === "period") used = { days: of - left, of };
  }
  return { back: back / 100, paid: counted.reduce((sum, p) => sum + cents(p.amount), 0) / 100, used };
}
/** The last moment for the contract itself: fourteen days, and as long as it has not begun. */
const ownUntil = (mine: Pick<PublicMembership, "startedAt" | "startsAt">): number => Math.max(Date.parse(mine.startedAt) + WITHDRAW_DAYS * DAY, mine.startsAt == null ? 0 : Date.parse(mine.startsAt));
/** Until when they may withdraw, or null: that time is over. Whether they may is said by Adminium (`actions`). */
export function withdrawUntil(mine: Pick<PublicMembership, "startedAt" | "startsAt" | "coolingOffUntil" | "actions">): string | null {
  if (!mine.actions.includes("withdraw")) return null;
  return new Date(Math.max(ownUntil(mine), mine.coolingOffUntil == null ? 0 : Date.parse(mine.coolingOffUntil))).toISOString();
}
/** Declared, still running, and Adminium asked now would give back just what they were told: the page may ask it once more. */
export function sameSumNow(held: Pick<Held, "mine" | "periods" | "earlyStart" | "declared">, now: number): boolean {
  const { mine, declared } = held;
  return declared !== null && !declared.late && declared.sum !== null && mine.status !== "ended" && mine.actions.includes("withdraw") && giveBack(mine, held.periods, held.earlyStart, now).back === declared.sum;
}
/** Withdraws, and says what goes back: Adminium's own sum where it names one. `pending`: a payment still on its way comes back later. */
export async function withdrawNow(port: MemberPort, id: string, worked: number): Promise<{ url: string | null; back: number; pending: boolean }> {
  const answer = (await port.memberships.withdraw(id)) as { url: string | null; refund?: string | null; pending?: boolean };
  return { url: answer.url, back: answer.refund === undefined ? worked : Number(answer.refund ?? 0), pending: answer.pending === true };
}
/**
 * Their word, on record before Adminium is asked to end it: it stands even if the payment service is away, the team sees it, and
 * the e-mail with the sum goes by it. Once for each membership; one that is there already is as good.
 */
export async function declare(port: MemberPort, held: Pick<Held, "rowId" | "withdrewAt">): Promise<void> {
  const { rowId, withdrewAt } = held;
  if (rowId === null || withdrewAt !== null) return;
  try {
    await port.make("withdrawals", { membership_id: rowId });
  } catch (error) {
    if (!(error instanceof Refused) || !(await port.all("withdrawals")).some((w) => idOf(w["membership_id"]) === rowId)) throw error;
  }
}
