/**
 * The sample and the manifest agree, and Pencil Harbour is a community that could exist. Adminium writes sample rows as history,
 * with no rule judging them, so what a person's write would have had to meet is checked here.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { parseManifest, sampleBundleIssues, sampleBundleSchema } from "@adminiumjs/manifest";
import { describe, expect, it } from "vitest";

import { TABLES } from "../../manifest/tables.ts";
import { addDays, dayIn, timeIn } from "../../i18n/format.ts";
import { buildSample, SAMPLE_FILE } from "./bundle.ts";
import { samplePeople, sampleRows } from "./harbour.ts";
import { sampleMember, World } from "./memory.ts";

const root = join(import.meta.dirname, "..", "..", "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");
const raw = JSON.parse(read("manifest.json")) as { roles: { key: string }[] };
const bundle = buildSample((name) => createHash("sha256").update(readFileSync(join(root, "seeds", "pictures", `${name}.jpg`))).digest("hex"));
const rows = sampleRows();
const all = (ref: string) => rows.get(ref) ?? [];
const labelled = new Map([...rows.values()].flat().filter((r) => r["@label"] !== undefined).map((r) => [`→${String(r["@label"])}`, r]));
const meets = (w: Record<string, unknown>, held: unknown) => ("eq" in w ? held === w["eq"] : "in" in w ? (w["in"] as unknown[]).includes(held) : "isNull" in w ? (held === null) === w["isNull"] : false);
const at = (cell: unknown) => labelled.get(String(cell));

describe("the bundle", () => {
  it("is what `npm run sample` writes", () => expect(read(SAMPLE_FILE) === `${JSON.stringify(bundle)}\n`).toBe(true));
  it("passes the checks Adminium runs before it adds it", () => expect(sampleBundleIssues(sampleBundleSchema.parse(bundle), parseManifest(raw))).toEqual([]));
  it("says every column that must be said, and only values its column takes", () => {
    const problems: string[] = [];
    for (const [ref, list] of rows) {
      const table = TABLES.find((t) => t.ref === ref)!;
      list.forEach((row, i) => {
        for (const c of table.columns) {
          const worked = ["code", "sequence", "format", "formula", "rollup", "copy"].some((k) => c.rules?.[k] !== undefined);
          const v = row[c.ref];
          if (c.role === undefined && c.nullable !== true && c.default === undefined && !worked && (v === undefined || v === null)) problems.push(`${ref}[${String(i)}].${c.ref} is required`);
          if (c.type === "enum" && typeof v === "string" && !(c.enum ?? []).includes(v)) problems.push(`${ref}[${String(i)}].${c.ref}: "${v}"`);
          if (c.type === "text" && typeof v === "string" && c.maxLength !== undefined && v.length > c.maxLength) problems.push(`${ref}[${String(i)}].${c.ref} is too long`);
          const when = c.rules?.["requiredWhen"] as { column: string; in: unknown[] } | undefined;
          if (when !== undefined && when.in.includes(row[when.column]) && (v === undefined || v === null)) problems.push(`${ref}[${String(i)}].${c.ref} is required here`);
        }
        for (const set of table.unique ?? []) {
          const key = set.map((c) => row[c] ?? null);
          if (!key.includes(null) && list.findIndex((other) => set.every((c, k) => (other[c] ?? null) === key[k])) !== i) problems.push(`${ref}[${String(i)}] repeats (${set.join(", ")})`);
        }
      });
    }
    expect(problems.slice(0, 30)).toEqual([]);
  });
  it("a day is a day: no hour is lost on the way in", () => {
    for (const t of TABLES)
      for (const c of t.columns.filter((x) => x.type === "date"))
        for (const row of rows.get(t.ref) ?? []) if ((row[c.ref] ?? null) !== null) expect(String(row[c.ref]), `${t.ref}.${c.ref}`).toMatch(/^\d{4}-\d\d-\d\d$/);
  });
  it("links only what may be linked: Adminium asks that of a sample's rows too", () => {
    const wrong: string[] = [];
    for (const { ref, rows: list } of bundle.tables)
      list.forEach((written, i) => {
        const row = rows.get(ref)![i]!;
        for (const c of TABLES.find((t) => t.ref === ref)!.columns) {
          const rule = c.rules?.["linkable"] as { where?: Record<string, unknown>[]; same?: { column: string; as: string }[] } | undefined;
          if (rule === undefined || written[c.ref] === undefined) continue;
          const other = at(row[c.ref])!;
          const fits = (rule.where ?? []).every((w) => meets(w, other[String(w["column"])] ?? null)) && (rule.same ?? []).every((s) => s.as === "id" || (other[s.column] ?? null) === (row[s.as] ?? null));
          if (!fits) wrong.push(`${ref}[${String(row["@label"] ?? i)}].${c.ref} → ${String(row[c.ref])}`);
        }
      });
    expect(wrong.slice(0, 30)).toEqual([]);
  });
  it("names only its own team, each with a role of the app", () => {
    const roles = new Set(raw.roles.map((r) => r.key));
    for (const p of samplePeople()) expect(roles.has(p.role), p.key).toBe(true);
  });
  it("queues no e-mail, and writes to example addresses alone", () => {
    expect(all("outbox")).toEqual([]);
    const addresses = read(SAMPLE_FILE).match(/[a-z0-9._+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+/gi) ?? [];
    expect(addresses.length).toBeGreaterThan(50);
    expect(addresses.filter((a) => !/@([a-z0-9-]+\.)*example(\.com)?$/i.test(a))).toEqual([]);
  });
});

describe("the rows keep the community's own rules", () => {
  it("everybody who writes, likes or is coming was let in", () => {
    const inside = new Set(all("admissions").filter((a) => (a["let_in_at"] ?? null) !== null).map((a) => a["person_id"]));
    for (const ref of ["posts", "comments", "reactions", "event_replies"]) for (const row of all(ref)) if ((row["person_id"] ?? null) !== null) expect(inside.has(row["person_id"]!), `${ref} ${String(row["person_id"])}`).toBe(true);
  });
  it("an answer, a like and a mention stand in the space of what they belong to", () => {
    for (const row of all("comments")) expect(row["space_id"]).toBe(at(row["post_id"])?.["space_id"]);
    for (const row of all("event_replies")) expect(row["space_id"]).toBe(at(row["event_id"])?.["space_id"]);
  });
  it("one person has one membership that runs", () => {
    const running = all("memberships").filter((m) => ["active", "trialing", "cancelling", "past_due", "paused"].includes(String(m["status"]))).map((m) => m["person_id"]);
    expect(new Set(running).size).toBe(running.length);
  });
  it("every hidden word and every decision gives its reason", () => {
    for (const ref of ["hides", "decisions"]) for (const row of all(ref)) expect(String(row["reason"] ?? ""), ref).not.toBe("");
  });
});

describe("whichever day it is opened", () => {
  // Over a change of the clocks, a leap day, the ends of short months, a year.
  it.each([-26, 0, 17, 48, 76, 77, 140, 292, 400])("%i days later it is the same story", async (days) => {
    const world = new World({ days });
    const day = (cell: unknown) => dayIn(new Date(world.instant(cell as string)).toISOString(), "Europe/Berlin");
    const today = world.today();
    expect(today).toBe(addDays("2027-01-12", days));
    expect(timeIn(new Date(world.now).toISOString(), "Europe/Berlin")).toBe("19:40");
    const at = (table: string, label: string) => world.list(table).find((r) => r["@label"] === label)!;
    const water = at("events", "event:water");
    expect(day(water["starts_at"])).toBe(addDays(today, 2));
    expect(timeIn(new Date(world.instant(water["starts_at"]!)).toISOString(), "Europe/Berlin")).toBe("18:00");
    const weekday = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(new Date(`${addDays(today, 2)}T12:00:00Z`));
    expect(world.list("posts").some((p) => p["title"] === `${weekday}: drawing water, live`)).toBe(true);
    expect(JSON.stringify(world.list("posts"))).not.toContain("{on:");
    const mine = async (who: string) => (await sampleMember({ world, as: who }).memberships.mine()).memberships[0]!;
    expect(await mine("noor")).toMatchObject({ status: "active", actions: expect.arrayContaining(["withdraw", "cancel"]) });
    expect(await mine("elif")).toMatchObject({ status: "trialing" });
    expect(Date.parse((await mine("elif")).trialEndsAt!)).toBeGreaterThan(world.now + 6 * 86_400_000);
    expect(await mine("henrik")).toMatchObject({ status: "past_due" });
    // Nobody's paid time ran out unseen, and no row is from tomorrow.
    for (const m of world.list("memberships")) if (m["status"] === "active") expect(day(m["paid_through"]) >= today, m["@label"]!).toBe(true);
    for (const table of ["posts", "comments", "likes", "payments", "admissions"]) for (const r of world.list(table)) expect(world.instant(r["created_at"]!), `${table} ${r["@label"]!}`).toBeLessThanOrEqual(world.now);
  });
});
