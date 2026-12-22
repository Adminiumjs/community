/** What opens a space somebody lacks: its levels, and the price of the first. Never what is in it. */
import type { MemberPort } from "../core/port.ts";
import { num, str, type Row } from "../core/rows.ts";
import type { Space } from "../core/community.ts";

export interface Offer { levelId: string; name: string; about: string | null; price: number; period: "month" | "year" | string; trialDays: number }
const offerOf = (l: Row): Offer => ({ levelId: String(l["id"]), name: str(l["name"]) ?? "", about: str(l["description"]), price: num(l["price"]) ?? 0, period: str(l["period"]) ?? "month", trialDays: num(l["trial_days"]) ?? 0 });

/** The cheapest level on sale that opens it, or null: nothing is on sale. */
export async function offerFor(port: MemberPort, space: Space): Promise<Offer | null> {
  if (space.lacks === null) return null;
  const opening = new Set(space.lacks.levels.map((l) => l.id));
  const all = (await port.all("levels")).filter((l) => opening.has(String(l["id"]))).map(offerOf);
  return all.sort((a, b) => a.price - b.price)[0] ?? null;
}

export interface Late { level: string; price: number; since: string | null; until: string | null }
/** A payment that did not go through, while the level still stands; `until` is said by Adminium's own record of it. */
export async function latePayment(port: MemberPort): Promise<Late | null> {
  const row = (await port.all("memberships")).find((m) => m["status"] === "past_due");
  if (row === undefined) return null;
  const [levels, mine] = await Promise.all([port.all("levels"), port.memberships.mine().catch(() => null)]);
  const level = levels.find((l) => String(l["id"]) === String(row["level_id"]));
  if (level === undefined) return null;
  return { level: str(level["name"]) ?? "", price: num(level["price"]) ?? 0, since: str(row["paid_through"]), until: mine?.memberships.find((m) => m.status === "past_due")?.graceEndsAt ?? null };
}
