/**
 * What a withdrawal gives back, by the day, as Adminium works it out when it is asked (`jn` contract test holds the two together).
 *
 * Adminium says neither before nor after a withdrawal how much it is. A person is told the sum before they press, so it is
 * worked out here, once, from Adminium's own record of what was paid.
 */
import type { PublicMembership } from "@adminiumjs/public-client";

import type { PaidPeriod } from "./membership.ts";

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
