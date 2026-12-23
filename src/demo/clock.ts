/**
 * What the days bring to the memberships while a visitor skips ahead: a period that ended is followed by the next, paid as
 * the ones before; one that was cancelled ends; free days turn into the first paid month.
 *
 * Demo build only.
 */
import { SAMPLE_ZONE } from "../data/sample/harbour.ts";
import type { World } from "../data/sample/memory.ts";
import type { Row } from "../data/sample/worked.ts";
import { dayIn } from "../i18n/format.ts";

const dayOf = (at: number) => dayIn(new Date(at).toISOString(), SAMPLE_ZONE);
function monthsOn(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}
export function keepUp(world: World): void {
  const today = dayOf(world.now);
  for (const row of [...world.list("memberships")]) {
    const status = String(row["status"]);
    const ends = row["ends_at"] ?? null;
    if (["trial", "active", "ending"].includes(status) && ends !== null && world.instant(ends) <= world.now) {
      world.patch("memberships", row, { status: "ended" });
      continue;
    }
    if (ends !== null || !["trial", "active"].includes(status)) continue;
    for (let from = String(row["paid_through"]).slice(0, 10); from <= today; from = String(row["paid_through"]).slice(0, 10)) {
      const level = world.list("levels").find((l) => `→${l["@label"]!}` === row["level_id"]);
      if (level === undefined) break;
      const to = monthsOn(from, level["period"] === "year" ? 12 : 1);
      world.insert("membership_periods", { created_at: `${from} 12:00`, membership_id: world.idOf(row["@label"]!), level_id: world.idOf(level["@label"]!), kind: "period", starts_on: from, ends_on: to, amount: level["price"] ?? 0, due: 0, state: "paid" });
      world.patch("memberships", row, { status: "active", paid_through: to, renews_at: `${to} 12:00` });
    }
  }
}
/** The payment that did not go through does now: the days it was for are paid, and the next one is a month on. */
export function payLate(world: World, row: Row): void {
  const due = world.list("membership_periods").filter((p) => p["membership_id"] === `→${row["@label"]!}` && p["state"] === "due").at(-1);
  if (due === undefined) return;
  world.patch("membership_periods", due, { state: "paid", due: 0 });
  world.insert("payments", { period_id: world.idOf(due["@label"]!), amount: due["amount"] ?? 0, currency: "EUR", vat_rate: 19, method: "online", paid_at: new Date(world.now).toISOString(), provider: "demo" });
  world.patch("memberships", row, { status: "active", paid_through: due["ends_on"], renews_at: `${String(due["ends_on"])} 12:00` });
}
