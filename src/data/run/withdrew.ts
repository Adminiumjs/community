/**
 * Somebody declared that they withdraw while the payment service was away. What they were told holds: the day is the one they
 * declared on, and the sum is that of that day (`memberships.owed_back`), the joining fee with it, however late the team comes
 * to it. What was charged after that day goes back whole.
 */
import type { MoneyPanel, PanelPeriod, TeamPort } from "../../staff/port.ts";
import { eq } from "../people/ask.ts";
import { num, str, yes } from "../core/rows.ts";

const DAY = 86_400_000;
const cents = (amount: number) => Math.round(amount * 100);
export interface Part { period: PanelPeriod; amount: number }
export interface Owed {
  withdrewAt: string;
  sum: number;
  parts: Part[];
  /** Paid by bank transfer or at a desk: no payment service can give that back. */
  byHand: number;
}
/** What of each payment goes back, by the day they declared it: the rule Adminium has for a withdrawal it ends itself. */
export function owedParts(periods: readonly PanelPeriod[], how: { withdrewAt: string; early: boolean; sum: number | null }): Part[] {
  const at = Date.parse(how.withdrewAt);
  const parts = periods.filter((p) => (p.state === "paid" || p.state === "disputed") && p.kind !== "trial" && p.amount > 0).map((period): Part => {
    const [from, to] = [Date.parse(period.startsAt), Date.parse(period.endsAt)];
    if (period.kind === "fee" || !how.early || from > at) return { period, amount: period.amount };
    const of = Math.max(1, Math.ceil((to - from) / DAY));
    const left = Math.max(0, Math.min(of, Math.floor((to - at) / DAY)));
    return { period, amount: Math.floor((cents(period.amount) * left) / of) / 100 };
  });
  // The sum they were told is the one that counts, to the cent.
  const then = parts.filter((p) => p.period.kind === "fee" || Date.parse(p.period.startsAt) <= at);
  const time = then.filter((p) => p.period.kind === "period").sort((a, b) => Date.parse(b.period.startsAt) - Date.parse(a.period.startsAt))[0];
  if (how.sum !== null && time !== undefined) {
    const off = cents(how.sum) - then.reduce((sum, p) => sum + cents(p.amount), 0);
    time.amount = Math.max(0, Math.min(cents(time.period.amount), cents(time.amount) + off)) / 100;
  }
  return parts.filter((p) => p.amount > 0);
}
export async function readOwed(port: TeamPort, membershipId: string): Promise<{ owed: Owed; money: MoneyPanel } | null> {
  const [[m], money] = await Promise.all([port.rows("memberships", { where: [eq("id", membershipId)], most: 1 }), port.money(membershipId)]);
  const withdrewAt = str(m?.["withdrew_at"]);
  if (m === undefined || money === null || withdrewAt === null) return null;
  const parts = owedParts(money.periods, { withdrewAt, early: yes(m["early_start"]), sum: num(m["owed_back"]) });
  const total = (list: readonly Part[]) => list.reduce((sum, p) => sum + cents(p.amount), 0) / 100;
  return { money, owed: { withdrewAt, parts, sum: total(parts), byHand: total(parts.filter((p) => p.period.attemptId === null)) } };
}
/**
 * Ends it and gives back all of it: the period that runs with the end, every other payment by itself. Pressed again, nothing is
 * given twice: each has one key. What could not be given is answered, for a person to pay it another way.
 */
export async function endWithdrawn(port: TeamPort, { owed, money }: { owed: Owed; money: MoneyPanel }): Promise<{ left: number }> {
  const now = port.now();
  const running = owed.parts.find((p) => p.period.kind === "period" && p.period.state === "paid" && p.period.attemptId !== null && Date.parse(p.period.startsAt) <= now && Date.parse(p.period.endsAt) > now);
  let left = cents(owed.byHand);
  // The end first: until then a payment service may charge once more.
  const { refunded } = await port.act(money.id, { action: "cancel-now", refund: running === undefined ? null : running.amount.toFixed(2) });
  if (running !== undefined && refunded === false) left += cents(running.amount);
  for (const { period, amount } of owed.parts) {
    if (period.attemptId === null || period.id === running?.period.id) continue;
    if (!(await port.giveBack(period.attemptId, amount, `community-withdrawal-${period.id}`).catch(() => false))) left += cents(amount);
  }
  return { left: left / 100 };
}
