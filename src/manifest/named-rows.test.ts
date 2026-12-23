/**
 * From 0.4.12 on, Adminium takes a row a member names only when a door of the same key shows it to them. So every link a
 * browser may write needs a door over the rows it points at, and one that shows more than the person themself.
 */
import { describe, expect, it } from "vitest";

import { LATER } from "./later.ts";
import { PUBLIC_ACCESS, type Entry } from "./public.ts";
import { TABLES } from "./tables.ts";

const DOORS: Entry[] = [...PUBLIC_ACCESS, ...LATER];
const nameOf = (e: Entry) => e.name ?? e.table;
/** The links a browser writes, by door: also into the rows it sends along. */
const links = PUBLIC_ACCESS.flatMap((e) => {
  const sent: [string, string[]][] = [[e.table, (e["writable"] ?? []) as string[]], ...Object.entries((e["children"] ?? {}) as Record<string, { writable: string[] }>).map(([table, c]): [string, string[]] => [table, c.writable])];
  return sent.flatMap(([table, writable]) => TABLES.find((t) => t.ref === table)!.columns.filter((c) => c.references !== undefined && writable.includes(c.ref)).map((c) => ({ where: `${nameOf(e)}: ${table}.${c.ref}`, to: c.references! })));
});
/** What is one's own by its nature: an admission, a membership, a hiding, a decision, a conversation. */
const OWN = ["memberships", "admissions", "hides", "decisions", "threads"];

describe("rows a member names", () => {
  it("are looked for at every door that takes one", () => expect(links.length).toBeGreaterThan(20));
  for (const { where, to } of links)
    it(`${where} names a row of ${to} that is shown to them`, () => {
      const shown = DOORS.filter((e) => e.table === to && e.methods.includes("GET") && e["claim"] === undefined);
      expect(shown.map(nameOf)).not.toEqual([]);
      const others = shown.filter((e) => e["claimedBy"] === undefined);
      expect(others.length > 0).toBe(!OWN.includes(to));
    });
});
