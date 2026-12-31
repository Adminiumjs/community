import { expect, it } from "vitest";

import type { TeamPort } from "../../staff/port.ts";
import { sampleTeam, World } from "../sample/memory.ts";
import { firstRun } from "./first-run.ts";
import type { Row } from "./rows.ts";

const WORDS = { hello: "Hello", helloAbout: "a", talk: "Talk", talkAbout: "b", news: "News", newsAbout: "c", members: "Members" };
function memory(can = true) {
  const tables: Record<string, Row[]> = { settings: [], spaces: [] };
  let next = 1;
  let breakAt = Number.POSITIVE_INFINITY;
  const port = {
    me: () => ({ can: () => can }),
    currency: () => "GBP",
    rows: async (t: string) => [...tables[t]!],
    create: async (t: string, values: Row) => {
      if (next >= breakAt) throw new Error("gone");
      if (Object.keys(values).length === 0) throw new Error("at least one column");
      const row = { id: String(next++), ...values };
      tables[t]!.push(row);
      return row;
    },
    update: async (t: string, id: string, patch: Row) => Object.assign(tables[t]!.find((r) => r["id"] === id)!, patch),
  } as unknown as TeamPort;
  return { port, tables, breakAfter: (n: number) => (breakAt = n) };
}

it("makes the settings and four spaces, once", async () => {
  const { port, tables } = memory();
  await firstRun(port, WORDS);
  const row = await firstRun(port, WORDS);
  expect(tables["settings"]).toMatchObject([{ joining: "open", currency: "GBP" }]);
  expect(tables["spaces"]!.map((s) => s["name"])).toEqual(["Hello", "Talk", "News", "Members"]);
  expect(row!["members_space_id"]).toBe(tables["spaces"]![3]!["id"]);
});
it("sets up a community that has no row at all", async () => {
  const port = sampleTeam({ world: new World({ empty: true }) });
  await expect(port.create("settings", {})).rejects.toThrow();
  const row = await firstRun(port, WORDS);
  expect((await port.rows("spaces", { where: [{ column: "kind", op: "eq", value: "members" }] })).map((s) => s["id"])).toEqual([row!["members_space_id"]]);
});
it("finishes a first visit that broke off", async () => {
  const { port, tables, breakAfter } = memory();
  breakAfter(3);
  await expect(firstRun(port, WORDS)).rejects.toThrow("gone");
  breakAfter(100);
  await firstRun(port, WORDS);
  expect(tables["spaces"]!.filter((s) => s["kind"] === "members")).toHaveLength(1);
  expect(tables["settings"]).toHaveLength(1);
});
it("makes nothing for somebody of the team", async () => {
  const { port, tables } = memory(false);
  expect(await firstRun(port, WORDS)).toBeNull();
  expect(tables["spaces"]).toEqual([]);
});
