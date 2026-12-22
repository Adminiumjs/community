import { describe, expect, it } from "vitest";

import { leaveForGood } from "./leave.ts";
import type { MemberPort } from "./port.ts";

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
  it("takes back what has a picture first, never one the team is looking at", async () => {
    const { of, did } = port(["ended"], [
      { id: 1, state: "shown", pictures: '["f1"]', reported: 0 },
      { id: 2, state: "shown", pictures: ["f2"], reported: 1 },
      { id: 3, state: "hidden", pictures: ["f3"] },
      { id: 4, state: "shown", pictures: null, files: null },
    ]);
    expect(await leaveForGood(of)).toEqual({ may: true });
    expect(did).toEqual(["take_back_post 1", "forget"]);
  });
});
