import { describe, expect, it, vi } from "vitest";

import type { MoneyPanel, PanelPeriod, TeamPort } from "../../staff/port.ts";
import { endWithdrawn, owedParts } from "./withdrew.ts";

const period = (over: Partial<PanelPeriod>): PanelPeriod => ({ id: "p1", kind: "period", state: "paid", amount: 31, startsAt: "2027-01-01T10:00:00Z", endsAt: "2027-02-01T10:00:00Z", attemptId: "a1", ...over });
const fee = period({ id: "f", kind: "fee", amount: 10, attemptId: "a2" });
const how = { withdrewAt: "2027-01-04T12:00:00Z", early: true, sum: null };

describe("what is owed after a withdrawal", () => {
  it("counts to the day they declared it, and the joining fee whole", () => {
    expect(owedParts([period({}), fee], how).map((p) => p.amount)).toEqual([27, 10]);
  });
  it("is everything where nobody asked to start early, and what was charged after that day", () => {
    expect(owedParts([period({}), fee], { ...how, early: false }).map((p) => p.amount)).toEqual([31, 10]);
    const free = period({ id: "t", kind: "trial", amount: 0, attemptId: null });
    const after = period({ id: "p2", startsAt: "2027-01-08T10:00:00Z", endsAt: "2027-02-08T10:00:00Z" });
    expect(owedParts([free, fee, after], { ...how, sum: 10 }).map((p) => [p.period.id, p.amount])).toEqual([["f", 10], ["p2", 31]]);
  });
  it("is the sum they were told, to the cent", () => {
    expect(owedParts([period({}), fee], { ...how, sum: 37.02 }).map((p) => p.amount)).toEqual([27.02, 10]);
    expect(owedParts([period({ state: "refunded" })], how)).toEqual([]);
  });
  it("ends it first, gives each payment back once, and says what could not be given", async () => {
    const act = vi.fn(() => Promise.resolve({ refunded: true }));
    const giveBack = vi.fn((attempt: string) => Promise.resolve(attempt !== "a3"));
    const port = { now: () => Date.parse("2027-01-10T10:00:00Z"), act, giveBack } as unknown as TeamPort;
    const parts = owedParts([period({}), fee, period({ id: "f2", kind: "fee", amount: 5, attemptId: "a3" }), period({ id: "f3", kind: "fee", amount: 2, attemptId: null })], how);
    expect(await endWithdrawn(port, { money: { id: "m" } as MoneyPanel, owed: { withdrewAt: how.withdrewAt, parts, sum: 44, byHand: 2 } })).toEqual({ left: 7 });
    expect(act).toHaveBeenCalledWith("m", { action: "cancel-now", refund: "27.00" });
    expect(giveBack.mock.calls).toEqual([["a2", 10, "community-withdrawal-f"], ["a3", 5, "community-withdrawal-f2"]]);
  });
});
