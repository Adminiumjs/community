import { describe, expect, it } from "vitest";

import { sampleMember, World } from "../sample/memory.ts";
import { startVisit } from "./visit.ts";

const seen = async (port: ReturnType<typeof sampleMember>) => (await port.page("people")).rows[0]!;

describe("a visit", () => {
  it("is new after half an hour away, and counted once while the page is open", async () => {
    const world = new World();
    const port = sampleMember({ world, as: "jonas" });
    world.now += 3 * 3_600_000;
    const before = (await seen(port))["seen_at"];
    expect(await startVisit(port)).toBe(true);
    expect((await seen(port))["seen_before"]).toBe(before);
    expect(await startVisit(port)).toBe(false);
    // A second tab a minute later.
    world.now += 60_000;
    expect(await startVisit(sampleMember({ world, as: "jonas" }))).toBe(false);
  });
  it("is somebody else's when somebody else signs in on the same page", async () => {
    const world = new World();
    world.now += 3 * 3_600_000;
    const port = sampleMember({ world, as: "jonas" });
    expect(await startVisit(port)).toBe(true);
    await port.signOut(false);
    expect(await startVisit(port)).toBe(false);
    await port.enter({ email: "lucia@example.com", code: "123456" }, false);
    expect(await startVisit(port)).toBe(true);
  });
});
