/** The sample in the browser keeps the same gate as Adminium: a page built on it shows no more than it would there. */
import { describe, expect, it } from "vitest";

import { readMe, readSpaces } from "../core/community.ts";
import { sampleMember, World } from "./memory.ts";

const world = new World();
const insideOf = async (as: string | null) => {
  const port = sampleMember({ world, as });
  const spaces = await port.all("inside").catch(() => []);
  const seen = new Set(spaces.map((s) => String(s["id"])));
  for (const door of ["feed", "events", "collections", "library_items"] as const) for (const row of await port.all(door).catch(() => [])) expect(seen.has(String(row["space_id"])), `${String(as)}: ${door}`).toBe(true);
  return spaces.map((s) => String(s["name"])).sort();
};

describe("Pencil Harbour in memory", () => {
  it("a visitor and somebody who waits are in no space", async () => {
    expect(await insideOf(null)).toEqual([]);
    expect(await insideOf("malte")).toEqual([]);
  });
  it("somebody banned is in no space, and still reads why", async () => {
    expect(await insideOf("viktor")).toEqual([]);
    expect((await sampleMember({ world, as: "viktor" }).all("decisions")).map((d) => d["state"])).toContain("banned");
  });
  it("a paying member has more than somebody with nothing, and lacks what another level opens", async () => {
    const [mine, theirs] = [await insideOf("jonas"), await insideOf("lucia")];
    expect(theirs.length).toBeGreaterThan(0);
    expect(mine.length).toBeGreaterThan(theirs.length);
    expect(theirs.every((name) => mine.includes(name))).toBe(true);
    const port = sampleMember({ world, as: "jonas" });
    const spaces = await readSpaces(port, await readMe(port));
    expect(spaces.filter((s) => s.lacks !== null).map((s) => s.name)).toEqual(["Studio Rounds"]);
  });
  it("a door refuses what the manifest does not let anybody write", async () => {
    const port = sampleMember({ world: new World(), as: "jonas" });
    await expect(port.make("write_post", { space_id: "1", body: "x", by_team: true })).rejects.toThrow();
  });
});
