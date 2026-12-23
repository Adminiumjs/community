/** The team's side of a membership in the made-up community: what Adminium would answer and do, over the rows in memory. */
import type { MoneyPanel, TeamPort } from "../../staff/port.ts";
import { Refused } from "../core/port.ts";
import { num, str, type Row as Open } from "../core/rows.ts";
import { STATUS } from "../join/sample-money.ts";
import type { World } from "./memory.ts";

const DAY = 86_400_000;
const no = (code: string, status: number, reason: string): never => {
  throw new Refused(status, code, `the sample says ${reason}`, { reason });
};

export function sampleTeamMoney(world: World, owner: boolean): Pick<TeamPort, "money" | "act"> {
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
  const actionsOf = (m: Open): string[] => {
    const status = String(m["status"]);
    if (status === "ended" || status === "pending") return [];
    const ending = m["ends_at"] !== null;
    const all = [ending ? "undo-cancel" : "cancel", ...(!owner ? [] : ["cancel-now", ...(!ending && ["trial", "active", "past_due", "paused"].includes(status) ? ["move-price"] : [])])];
    return all;
  };
  return {
    money: async (id) => {
      const m = held(id);
      if (m === null) return null;
      const status = String(m["status"]);
      return { id, status: STATUS[status] ?? status, endsAt: str(m["ends_at"]), actions: actionsOf(m), unused: unusedOf(m), priceConsent: true, priceOffer: offers.get(id) ?? null };
    },
    act: async (id, { action }) => {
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
        case "cancel-now":
          set({ status: "ended", ends_at: new Date(world.now).toISOString(), renews_at: null });
          break;
        default: {
          const [now, next] = [pays(m), priceNow(m)];
          if (now === next || offers.get(id)?.amount === next) no("VALIDATION_FAILED", 400, "same-plan");
          // The community is in Germany: a dearer price moves only with the member's yes.
          if (next > now) {
            offers.set(id, { amount: next, accepted: false });
            return { offered: true };
          }
          set({ price_moves_at: str(m["renews_at"]) ?? new Date(world.now + 30 * DAY).toISOString() });
        }
      }
      return { offered: false };
    },
  };
}
