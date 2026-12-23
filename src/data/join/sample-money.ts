/**
 * Memberships in the made-up community: what Adminium answers and does, over the rows in memory, with nothing to pay and nobody
 * to pay it to. A payment page is passed at once; `?pay=no` leaves it, as somebody does who closes it.
 */
import type { PublicMembership, PublicMembershipAction, PublicMemberships, PublicMembershipStatus } from "@adminiumjs/public-client";

import { num, str, yes, type Row as Open } from "../core/rows.ts";
import { Refused } from "../core/port.ts";
import type { World } from "../sample/memory.ts";
import { link } from "../sample/worked.ts";
import { periodOf } from "./membership.ts";
import { giveBack } from "./withdraw.ts";

const DAY = 86_400_000;
type Loose = Record<string, unknown>;
/** The made-up community keeps its dates at noon on the wall. */
const noon = (day: unknown): string | null => (day === null || day === undefined ? null : new Date(`${String(day).slice(0, 10)}T11:00:00Z`).toISOString());
const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);
function plus(day: string, n: number, period: unknown): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  if (period === "day" || period === "week") return dayOf(Date.UTC(y, m - 1, d + n * (period === "week" ? 7 : 1)));
  const months = period === "year" ? 12 * n : n;
  return dayOf(Date.UTC(y, m - 1 + months, Math.min(d, new Date(Date.UTC(y, m + months, 0)).getUTCDate())));
}
/** A copy's status by the name Adminium itself has for it. */
export const STATUS: Record<string, PublicMembershipStatus> = { trial: "trialing", ending: "cancelling" };
const no = (reason: string): never => {
  throw new Refused(409, "PUBLIC_MEMBERSHIP_REFUSED", reason, { reason });
};

export interface SampleMoney { world: World; me: () => string | null; offline?: boolean; /** The service's page is left without paying. */ stops?: boolean; /** What a payment service would answer each time one asks. */ way?: "provider" | "none" }

export function sampleMemberships({ world, me, offline = false, stops = false, way = "provider" }: SampleMoney): PublicMemberships {
  const rowsOf = (table: string): Open[] => world.list(table).map((r) => world.open(table, r));
  const patch = (id: string, values: Loose) => world.patch("memberships", world.find("memberships", id)!, values);
  const level = (id: unknown): Open => rowsOf("levels").find((l) => String(l["id"]) === String(id)) ?? {};
  const mineRows = (): Open[] => {
    if (offline) throw new Error("offline");
    const who = me();
    if (who === null) throw new Refused(401, "PUBLIC_CLAIM_REQUIRED", "sign in first");
    return rowsOf("memberships").filter((m) => String(m["person_id"]) === who);
  };
  const own = (id: string): Open => mineRows().find((m) => String(m["id"]) === id) ?? no("not-now");
  const paid = (id: string, days: { from: string; to: string }, amount: number, kind = "period") => {
    const m = world.open("memberships", world.find("memberships", id)!);
    const row = world.insert("membership_periods", { membership_id: id, level_id: m["level_id"], kind, starts_on: days.from, ends_on: days.to, amount, due: 0, state: "paid" });
    world.patch("membership_periods", row, { person_id: m["person_id"], level_name: level(m["level_id"])["name"] });
    if (amount > 0) world.insert("payments", { period_id: world.idOf(row["@label"]!), amount, method: "online", paid_at: new Date(world.now).toISOString(), provider: "demo" });
  };
  /** The payment service said yes. */
  const opens = (id: string) => {
    const m = own(id);
    const l = level(m["level_id"]);
    const today = dayOf(world.now);
    const trial = num(l["trial_days"]) ?? 0;
    const fee = num(l["joining_fee"]) ?? 0;
    if (m["trial_ends_at"] !== null) {
      patch(id, { status: "trial", paid_through: dayOf(world.now + trial * DAY), renews_at: noon(dayOf(world.now + trial * DAY)) });
      paid(id, { from: today, to: dayOf(world.now + trial * DAY) }, 0, "trial");
      // As a payment service does: the free days do not hold the joining fee back.
      if (fee > 0) paid(id, { from: today, to: today }, fee, "fee");
    } else if (!yes(m["early_start"])) patch(id, { status: "scheduled", starts_at: noon(dayOf(world.now + 15 * DAY)) });
    else {
      const to = plus(today, num(l["period_count"]) ?? 1, l["period"]);
      patch(id, { status: "active", starts_at: new Date(world.now).toISOString(), paid_through: to, renews_at: noon(to) });
      paid(id, { from: today, to }, (num(l["price"]) ?? 0) + fee);
    }
  };
  const pauseOf = (id: string) => rowsOf("membership_pauses").find((p) => String(p["membership_id"]) === id && ["booked", "running"].includes(String(p["state"])));
  const line = (m: Open): PublicMembership => {
    const id = String(m["id"]);
    const status = STATUS[String(m["status"])] ?? (String(m["status"]) as PublicMembershipStatus);
    const l = level(m["level_id"]);
    const through = noon(m["paid_through"]);
    const started = str(m["joined_at"]) ?? new Date(world.now).toISOString();
    const pause = pauseOf(id);
    const ending = str(m["ends_at"]);
    const actions: PublicMembershipAction[] = [];
    const running = ["scheduled", "trialing", "active", "past_due", "paused"].includes(status);
    if (running && ending === null) actions.push("cancel");
    if (status !== "ended" && ending !== null) actions.push("undo-cancel");
    if (status !== "pending" && status !== "ended") actions.push("manage");
    if (["active", "trialing"].includes(status) && ending === null) actions.push("change", "upgrade");
    if (status !== "pending" && status !== "ended" && world.now <= Date.parse(started) + 14 * DAY) actions.push("withdraw");
    if (status === "active" && ending === null && pause === undefined && yes(l["pause_on"])) actions.push("pause");
    if (pause !== undefined) actions.push("resume");
    const later = str(m["starts_at"]);
    return {
      id, for: null, paidByOther: false, status, current: ["trialing", "active", "past_due", "cancelling"].includes(status), plan: String(m["level_id"]), nextPlan: m["next_level_id"] === null ? null : String(m["next_level_id"]), quantity: 1, way: "provider",
      paidThrough: status === "scheduled" ? null : through, renewsAt: ending === null ? (status === "scheduled" ? later : str(m["renews_at"])) : null, trialEndsAt: str(m["trial_ends_at"]), endsAt: status === "ended" ? (str(m["ended_at"]) ?? ending) : ending, startedAt: started,
      startsAt: status === "scheduled" ? later : null, service: null, graceEndsAt: status === "past_due" && through !== null ? new Date(Date.parse(through) + 7 * DAY).toISOString() : null, pausesAt: pause === undefined ? null : noon(pause["from_on"]),
      cancelTakesAt: actions.includes("cancel") ? (status === "scheduled" ? later : status === "trialing" ? str(m["trial_ends_at"]) : through) : null, priceOffer: null, coolingOffUntil: null,
      pause: pause === undefined ? null : { state: pause["state"] === "running" ? "running" : "booked", from: noon(pause["from_on"])!, until: noon(pause["until_on"])!, fee: null, movesTerm: false }, actions,
    };
  };
  const done = { url: null };
  const act = (id: string, action: PublicMembershipAction, work: (m: Open) => void) => {
    const m = own(id);
    if (!line(m).actions.includes(action)) no("not-now");
    work(m);
    return Promise.resolve(done);
  };
  const share = (m: Open, amount: number, floor = true): number => {
    const [last] = rowsOf("membership_periods").filter((p) => String(p["membership_id"]) === String(m["id"]) && p["kind"] === "period").slice(-1);
    if (last === undefined) return 0;
    const of = Math.round((Date.parse(String(last["ends_on"])) - Date.parse(String(last["starts_on"]))) / DAY);
    const left = Math.max(0, Math.floor((Date.parse(noon(last["ends_on"])!) - world.now) / DAY));
    return (floor ? Math.floor : Math.round)((amount * 100 * left) / of) / 100;
  };
  const breakOf = (id: string, periods: number) => {
    const m = own(id);
    const l = level(m["level_id"]);
    const from = String(m["paid_through"]).slice(0, 10);
    const [shortest, longest] = [num(l["pause_min_periods"]) ?? 1, num(l["pause_max_periods"]) ?? 1];
    const n = Math.min(longest, Math.max(shortest, periods));
    return { from: noon(from)!, until: noon(plus(from, n, l["period"]))!, periods: n, shortest, longest, left: 1, fee: null, currency: "EUR", movesTerm: false, termEndsAt: null, termEndsAfter: null, quote: `${from}:${String(n)}` };
  };
  /** Whether the community let them in, as the app asks Adminium to look; null for a stranger. */
  const admitted = (): boolean | null => {
    try {
      return rowsOf("admissions").some((a) => String(a["person_id"]) === me() && (a["state"] === "active" || a["state"] === "paused") && (a["let_in_at"] ?? null) !== null);
    } catch {
      return null;
    }
  };
  return {
    available: () => {
      if (offline) return Promise.reject(new Error("offline"));
      const shop = rowsOf("levels").filter((l) => yes(l["on_shop"]) && yes(l["active"]));
      return Promise.resolve({
        plans: shop.map((l) => ({ key: String(l["id"]), name: str(l["name"]) ?? "", amount: (num(l["price"]) ?? 0).toFixed(2), currency: "EUR", period: l["period"] as "month", periodCount: num(l["period_count"]) ?? 1, trialDays: num(l["trial_days"]) ?? 0, joiningFee: num(l["joining_fee"])?.toFixed(2) ?? null, minimumPeriods: num(l["minimum_periods"]), maxPeriods: null, maxQuantity: 1, minimumTotal: (num(l["price"]) ?? 0).toFixed(2), reminderDays: 7 })),
        ways: { provider: way === "provider", trial: false, trialWithCard: way === "provider", link: false, trialCredits: false }, ukRules: false, admitted: admitted(),
      });
    },
    start: ({ plan, legal }) => {
      if (admitted() !== true) return Promise.reject(new Refused(409, "PUBLIC_MEMBERSHIP_REFUSED", "not let in", { reason: "not-admitted" }));
      const same = mineRows().find((m) => String(m["level_id"]) === plan && m["status"] !== "ended");
      if (same !== undefined && same["status"] !== "pending") return Promise.reject(new Refused(409, "PUBLIC_MEMBERSHIP_REFUSED", "held", { reason: "already-a-member" }));
      const trial = num(level(plan)["trial_days"]) ?? 0;
      const had = mineRows().some((m) => m["trial_ends_at"] !== null);
      const id = same !== undefined ? String(same["id"]) : world.idOf(world.insert("memberships", { person_id: me(), level_id: plan, status: "pending", way: "provider", legal_version: legal?.version ?? null, early_start: legal?.earlyStart ?? false, joined_at: new Date(world.now).toISOString(), offer_id: level(plan)["offer_id"], ...(trial > 0 && !had ? { trial_ends_at: new Date(world.now + trial * DAY).toISOString() } : {}) })["@label"]!);
      if (!stops) opens(id);
      return Promise.resolve({ id, next: "page" as const, url: `sample:${stops ? "left" : "paid"}`, startsAt: null });
    },
    mine: () => {
      try {
        return Promise.resolve({ member: true, memberships: mineRows().map(line) });
      } catch (error) {
        return Promise.reject(error as Error);
      }
    },
    pay: () => Promise.resolve(done),
    cancel: async (id) => act(id, "cancel", (m) => {
      const at = line(m).cancelTakesAt;
      // A late payment: what was paid for is over, so there is nothing to wait for.
      const over = at !== null && Date.parse(at) <= world.now;
      patch(id, { status: over ? "ended" : m["status"] === "trial" ? "trial" : "ending", ends_at: at, ...(over ? { ended_at: new Date(world.now).toISOString() } : {}), renews_at: null, next_level_id: null });
    }),
    undoCancel: async (id) => act(id, "undo-cancel", (m) => void patch(id, { status: m["status"] === "trial" ? "trial" : m["paid_through"] === null ? "scheduled" : "active", ends_at: null, renews_at: str(m["ends_at"]) })),
    manage: () => Promise.resolve(done),
    change: async (id, plan, when) => act(id, when === "now" ? "upgrade" : "change", (m) => {
      if (when === "renewal") return void patch(id, { next_level_id: plan === String(m["level_id"]) ? null : plan });
      const amount = share(m, (num(level(plan)["price"]) ?? 0) - (num(level(m["level_id"])["price"]) ?? 0));
      patch(id, { level_id: plan, next_level_id: null });
      if (m["status"] !== "trial") paid(id, { from: dayOf(world.now), to: String(m["paid_through"]).slice(0, 10) }, amount, "difference");
    }),
    preview: async (id, plan) => {
      const m = own(id);
      const [then, now] = [num(level(plan)["price"]) ?? 0, num(level(m["level_id"])["price"]) ?? 0];
      if (then <= now) return no("not-an-upgrade");
      return { amount: m["status"] === "trial" ? "0.00" : share(m, then - now).toFixed(2), currency: "EUR", until: m["status"] === "trial" ? null : noon(m["paid_through"]), then: then.toFixed(2) };
    },
    join: () => Promise.resolve(done),
    withdraw: async (id) => act(id, "withdraw", (m) => {
      const [mine, periods] = [line(m), world.list("membership_periods").filter((r) => String(world.open("membership_periods", r)["membership_id"]) === id && r["state"] === "paid")];
      for (const payment of world.list("payments")) {
        const period = periods.find((p) => link(p["@label"]!) === payment["period_id"]);
        if (period !== undefined) world.patch("payments", payment, { refunded: giveBack(mine, [periodOf(world.open("membership_periods", period))], yes(m["early_start"]), world.now).back });
      }
      patch(id, { status: "ended", ends_at: new Date(world.now).toISOString(), renews_at: null });
      for (const p of periods) world.patch("membership_periods", p, { state: "refunded" });
    }),
    previewPause: async (id, periods = 1) => breakOf(id, periods),
    pause: async (id, input) => act(id, "pause", () => {
      const terms = breakOf(id, input.periods);
      if (terms.quote !== input.quote) no("not-now");
      world.insert("membership_pauses", { membership_id: id, from_on: dayOf(Date.parse(terms.from)), until_on: dayOf(Date.parse(terms.until)), state: "booked" });
      patch(id, { pauses_at: terms.from, renews_at: terms.until });
    }),
    payPause: () => Promise.resolve(done),
    resume: async (id) => act(id, "resume", () => {
      const pause = world.list("membership_pauses").find((p) => String(world.open("membership_pauses", p)["membership_id"]) === id && ["booked", "running"].includes(String(p["state"])));
      world.patch("membership_pauses", pause!, { state: "dropped" });
      patch(id, { pauses_at: null, ...(own(id)["status"] === "paused" ? { status: "active" } : {}) });
    }),
    acceptPrice: () => Promise.resolve(done),
    cancelForm: (input) => (offline ? Promise.reject(new Error("offline")) : Promise.resolve({ sentTo: input.email.replace(/^(.)[^@]*/, "$1…"), receivedAt: new Date(world.now).toISOString(), kind: input.kind ?? "ordinary", endsOn: input.endsOn ?? null, plan: input.plan ?? null })),
  };
}
