import { describe, expect, it } from "vitest";

import { leaveForGood } from "./leave.ts";
import { Refused, type MemberPort } from "./port.ts";

/** A port that writes down what it is asked to do. */
function port(statuses: string[]) {
  const did: string[] = [];
  const of = {
    memberships: { mine: async () => ({ memberships: statuses.map((status) => ({ status, paidThrough: "2027-02-01", endsAt: null })) }) },
    forget: async (posts: string) => void did.push(`forget ${posts}`),
  } as unknown as MemberPort;
  return { of, did };
}

describe("deleting an account", () => {
  for (const status of ["active", "trialing", "past_due", "paused", "cancelling", "scheduled", "lapsed"])
    it(`does not send the wish while a membership is ${status}`, async () => {
      const { of, did } = port([status]);
      expect(await leaveForGood(of, "take")).toMatchObject({ may: false, until: "2027-02-01" });
      expect(did).toEqual([]);
    });
  it("does not send it when the memberships cannot be read", async () => {
    const { of, did } = port([]);
    (of as { memberships: unknown }).memberships = { mine: () => Promise.reject(new Error("no answer")) };
    await expect(leaveForGood(of, "take")).rejects.toThrow("no answer");
    expect(did).toEqual([]);
  });
  it("says why when Adminium refuses it, and passes on every other refusal", async () => {
    const { of } = port(["pending"]);
    const refusing = (code: string, details = {}) => Object.assign(of, { forget: () => Promise.reject(new Refused(409, code, "no", details)) });
    expect(await leaveForGood(refusing("PUBLIC_MEMBERSHIP_RUNNING", { reason: "starting", until: "2027-01-12T20:00:00.000Z" }), "take")).toEqual({ may: false, why: "starting", until: "2027-01-12T20:00:00.000Z" });
    expect(await leaveForGood(refusing("PUBLIC_MEMBERSHIP_RUNNING", { reason: "running" }), "take")).toEqual({ may: false, why: "runs", until: null });
    await expect(leaveForGood(refusing("SOMETHING_ELSE"), "take")).rejects.toThrow("no");
  });
  it("sends their word on what they wrote", async () => {
    const { of, did } = port(["ended"]);
    expect(await leaveForGood(of, "leave")).toEqual({ may: true });
    expect(did).toEqual(["forget leave"]);
  });
});
