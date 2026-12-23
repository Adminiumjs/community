/** The team's side of a membership in the made-up community: what Adminium would answer and do, over the rows in memory. */
import type { MoneyPanel, PanelPeriod, TeamPort } from "../../staff/port.ts";
import { Refused } from "../core/port.ts";
import { num, str, yes, type Row as Open } from "../core/rows.ts";
import { STATUS } from "../join/sample-money.ts";
import type { World } from "./memory.ts";

const DAY = 86_400_000;
const no = (code: string, status: number, reason: string): never => {
  throw new Refused(status, code, `the sample says ${reason}`, { reason });
};

export function sampleTeamMoney(world: World, owner: boolean): Pick<TeamPort, "money" | "act" | "giveBack"> {
  const offers = new Map<string, NonNullable<MoneyPanel["priceOffer"]>>();
  const held = (id: string): Open | null => {
    const row = world.find("memberships", id);
    return row === undefined ? null : world.open("memberships", row);
  };
  const priceNow = (m: Open): number => num(world.open("levels", world.find("levels", m["level_id"])!)["price"]) ?? 0;
  /** As it was sold to them. */
  const pays = (m: Open): number => {
    const copy = m["offer_id"] === null ? undefined : world.find("offer_copies", m["offer_id"]);
    return copy === undefined ? priceNow(m) : (num(copy["price"]) ?? 0);
  };
  /** The part of the last paid period from tomorrow on, by whole days. */
  const unusedOf = (m: Open): number | null => {
    if (m["status"] === "ended") return null;
    const day = (at: unknown) => Date.parse(String(at).slice(0, 10));
    const last = world.list("membership_periods").map((p) => world.open("membership_periods", p)).filter((p) => p["membership_id"] === m["id"] && p["kind"] === "period" && p["state"] === "paid").at(-1);
    const left = last === undefined ? 0 : day(last["ends_on"]) - day(new Date(world.now).toISOString());
    return last === undefined || left <= 0 ? null : Math.round(((num(last["amount"]) ?? 0) * 100 * left) / (day(last["ends_on"]) - day(last["starts_on"]))) / 100;
  };
  /** A break that is booked or runs. */
  const breakOf = (m: Open) => world.list("membership_pauses").find((p) => world.open("membership_pauses", p)["membership_id"] === m["id"] && ["booked", "running"].includes(String(p["state"])));
  const plansOf = (m: Open): MoneyPanel["plans"] =>
    world.list("levels").map((l) => world.open("levels", l)).filter((l) => yes(l["active"]) && l["id"] !== m["level_id"]).map((l) => ({ id: String(l["id"]), name: str(l["name"]) ?? "", amount: num(l["price"]) ?? 0 }));
  /** The oldest that waits for money, where it may be marked as paid by hand. */
  const dueOf = (m: Open): MoneyPanel["due"] => {
    const due = m["way"] !== "link" ? undefined : world.list("membership_periods").map((p) => world.open("membership_periods", p)).find((p) => p["membership_id"] === m["id"] && p["state"] === "due");
    return due === undefined ? null : { periodId: String(due["id"]), amount: num(due["amount"]) ?? 0 };
  };
  const actionsOf = (m: Open): string[] => {
    const status = String(m["status"]);
    if (status === "ended" || status === "pending") return [];
    const ending = m["ends_at"] !== null;
    const pause = breakOf(m);
    const all = [
      ending ? "undo-cancel" : "cancel",
      ...(status === "active" && !ending && pause === undefined ? ["pause"] : []),
      ...(status === "paused" || pause !== undefined ? ["resume"] : []),
      ...(["active", "trial"].includes(status) && !ending ? ["change"] : []),
      ...(m["way"] === "link" ? ["desk-payment"] : []),
      ...(!owner ? [] : ["cancel-now", ...(!ending && ["trial", "active", "past_due", "paused"].includes(status) ? ["move-price"] : [])]),
    ];
    return all;
  };
  const noon = (day: unknown) => `${String(day).slice(0, 10)}T11:00:00.000Z`;
  const periodsOf = (id: string): MoneyPanel["periods"] =>
    world.list("membership_periods").map((p) => world.open("membership_periods", p)).filter((p) => p["membership_id"] === id).map((p) => ({ id: String(p["id"]), kind: String(p["kind"]) as PanelPeriod["kind"], state: String(p["state"]), amount: num(p["amount"]) ?? 0, startsAt: noon(p["starts_on"]), endsAt: noon(p["ends_on"]), attemptId: wayOf(id) === "link" ? null : String(p["id"]) }));
  const wayOf = (id: string) => held(id)?.["way"];
  return {
    giveBack: async (periodId, amount) => {
      for (const p of world.list("payments")) if (String(world.open("payments", p)["period_id"]) === periodId) world.patch("payments", p, { refunded: amount });
      return true;
    },
    money: async (id) => {
      const m = held(id);
      if (m === null) return null;
      const status = String(m["status"]);
      return { id, status: STATUS[status] ?? status, endsAt: str(m["ends_at"]), graceEndsAt: status !== "past_due" || m["paid_through"] === null ? null : new Date(Date.parse(`${String(m["paid_through"]).slice(0, 10)}T11:00:00Z`) + 7 * DAY).toISOString(), actions: actionsOf(m), unused: unusedOf(m), priceConsent: true, priceOffer: offers.get(id) ?? null, plans: plansOf(m), due: dueOf(m), ways: ["cash", "bank-transfer"], periods: periodsOf(id) };
    },
    act: async (id, { action, ...input }) => {
      const m = held(id) ?? no("NOT_FOUND", 404, "not-found");
      if (!actionsOf(m).includes(action)) no("VALIDATION_FAILED", 400, "not-now");
      const set = (values: Open) => void world.patch("memberships", world.find("memberships", id)!, values);
      const through = str(m["paid_through"]) ?? new Date(world.now).toISOString().slice(0, 10);
      const status = String(m["status"]);
      switch (action) {
        case "cancel":
          set({ status: status === "trial" ? status : "ending", ends_at: `${through.slice(0, 10)}T11:00:00.000Z`, renews_at: null, next_level_id: null });
          break;
        case "undo-cancel":
          set({ status: status === "trial" ? status : "active", ends_at: null, renews_at: m["ends_at"] });
          break;
        // From the end of the paid period, until somebody ends it.
        case "pause":
          world.insert("membership_pauses", { membership_id: id, from_on: through.slice(0, 10), state: "booked" });
          set({ pauses_at: `${through.slice(0, 10)}T11:00:00.000Z` });
          break;
        case "resume": {
          const pause = breakOf(m);
          if (pause !== undefined) world.patch("membership_pauses", pause, { state: pause["state"] === "running" ? "over" : "dropped" });
          set({ pauses_at: null, ...(status === "paused" ? { status: "active" } : {}) });
          break;
        }
        // With the next renewal, as the desk changes a level.
        case "change":
          if (!plansOf(m).some((p) => p.id === String(input["plan"]))) no("VALIDATION_FAILED", 400, "plan");
          set({ next_level_id: input["plan"] });
          break;
        case "desk-payment": {
          const due = dueOf(m);
          if (due === null || due.periodId !== String(input["periodId"])) return no("VALIDATION_FAILED", 400, "not-now");
          world.patch("membership_periods", world.find("membership_periods", due.periodId)!, { state: "paid", due: 0 });
          if (status === "past_due") set({ status: "active" });
          break;
        }
        case "cancel-now":
          set({ status: "ended", ends_at: new Date(world.now).toISOString(), renews_at: null });
          break;
        default: {
          const [now, next] = [pays(m), priceNow(m)];
          if (now === next || offers.get(id)?.amount === next) no("VALIDATION_FAILED", 400, "same-plan");
          // The community is in Germany: a dearer price moves only with the member's yes.
          if (next > now) {
            offers.set(id, { amount: next, accepted: false });
            return { offered: true, refunded: null };
          }
          set({ price_moves_at: str(m["renews_at"]) ?? new Date(world.now + 30 * DAY).toISOString() });
        }
      }
      return { offered: false, refunded: action === "cancel-now" && (input["refund"] ?? null) !== null ? true : null };
    },
  };
}
