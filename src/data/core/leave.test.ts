import { describe, expect, it } from "vitest";

import { leaveForGood } from "./leave.ts";
import { Refused, type MemberPort } from "./port.ts";

/** A port that writes down what it is asked to do. */
function port(statuses: string[], posts: Record<string, unknown>[] = []) {
  const did: string[] = [];
  const of = {
    memberships: { mine: async () => ({ memberships: statuses.map((status) => ({ status, paidThrough: "2027-02-01", endsAt: null })) }) },
    all: async (door: string) => (door === "my_posts" ? posts : []),
    change: async (door: string, id: string) => (did.push(`${door} ${id}`), {}),
    forget: async () => void did.push("forget"),
  } as unknown as MemberPort;
  return { of, did };
}

describe("deleting an account", () => {
  for (const status of ["active", "trialing", "past_due", "paused", "cancelling", "scheduled", "lapsed"])
    it(`does not send the wish while a membership is ${status}`, async () => {
      const { of, did } = port([status]);
      expect(await leaveForGood(of)).toMatchObject({ may: false, until: "2027-02-01" });
      expect(did).toEqual([]);
    });
  it("does not send it when the memberships cannot be read", async () => {
    const { of, did } = port([]);
    (of as { memberships: unknown }).memberships = { mine: () => Promise.reject(new Error("no answer")) };
    await expect(leaveForGood(of)).rejects.toThrow("no answer");
    expect(did).toEqual([]);
  });
  it("says why when Adminium refuses it, and passes on every other refusal", async () => {
    const { of } = port(["pending"]);
    const refusing = (code: string, details = {}) => Object.assign(of, { forget: () => Promise.reject(new Refused(409, code, "no", details)) });
    expect(await leaveForGood(refusing("PUBLIC_MEMBERSHIP_RUNNING", { reason: "starting", until: "2027-01-12T20:00:00.000Z" }))).toEqual({ may: false, why: "starting", until: "2027-01-12T20:00:00.000Z" });
    expect(await leaveForGood(refusing("PUBLIC_MEMBERSHIP_RUNNING", { reason: "running" }))).toEqual({ may: false, why: "runs", until: null });
    await expect(leaveForGood(refusing("SOMETHING_ELSE"))).rejects.toThrow("no");
  });
  it("takes back what nobody answered and what has a picture first, never one the team is looking at", async () => {
    const posts = [
      { id: 1, state: "shown", pictures: '["f1"]', reported: 0, comments: 3 },
      { id: 2, state: "shown", pictures: ["f2"], reported: 1 },
      { id: 3, state: "hidden", pictures: ["f3"] },
      { id: 4, state: "shown", pictures: null, files: null, comments: 0 },
      { id: 5, state: "shown", pictures: null, files: null, comments: 2 },
    ];
    const { of, did } = port(["ended"], posts);
    expect(await leaveForGood(of)).toEqual({ may: true });
    expect(did).toEqual(["take_back_post 1", "take_back_post 4", "forget"]);
    // A space that is shut to them by now keeps nobody from leaving; a server that does not answer does.
    const refusing = (error: Error) => ({ ...port(["ended"], posts).of, change: () => Promise.reject(error) });
    expect(await leaveForGood(refusing(new Refused(403, "PUBLIC_NOT_HOLDING", "no")))).toEqual({ may: true });
    await expect(leaveForGood(refusing(new Refused(500, "X", "off")))).rejects.toThrow("off");
  });
});
