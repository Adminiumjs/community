/** The sample added from Adminium, as an owner does it: every row is there, and what Adminium works out is what the sample says. */
import { describe, expect, it } from "vitest";

import { LEFT_OUT } from "../data/sample/bundle.ts";
import { sampleRows } from "../data/sample/harbour.ts";
import { linked } from "../data/sample/worked.ts";
import { TABLES } from "../manifest/tables.ts";
import { ENGINES, ok, until } from "../testing/contract-harness.ts";
import { communityOn, why, type Row } from "../testing/community.ts";

describe.skipIf(why !== null)(`the sample on Adminium${why === null ? "" : `, skipped: ${why}`}`, () => {
  for (const [engine, available] of ENGINES)
    describe.skipIf(!available)(`on ${engine}`, () => {
      const at = communityOn(engine, "sample", {});
      const sample = sampleRows();
      sample.delete(LEFT_OUT);
      // The owner's own row stays, and the sample's is not added beside it.
      const kept = ["settings", "house_rules"];
      const held = new Map<string, Row[]>();
      const first = new Map<string, number>();
      it("adds Pencil Harbour: every table holds the bundle's rows", async () => {
        for (const t of TABLES) first.set(t.ref, (await at.rows(t.ref)).length);
        const { jobId } = ok(await at.owner.caller.post<{ jobId: string }>("/api/v1/apps/community/sample-data"));
        const job = await until(async () => {
          const reply = await at.owner.caller.get<{ data: { status: string; lastError?: string } }>(`/api/v1/jobs/${jobId}`).catch(() => null);
          if (reply === null) return undefined;
          const { data } = ok(reply);
          return ["succeeded", "failed"].includes(data.status) ? data : undefined;
        }, "the sample to be added", 600_000, 1000);
        expect(job.lastError ?? null).toBeNull();
        const wrong: string[] = [];
        for (const t of TABLES) {
          const rows = (await at.rows(t.ref)).sort((a, b) => Number(a["id"]) - Number(b["id"])).slice(first.get(t.ref));
          held.set(t.ref, rows);
          const want = kept.includes(t.ref) ? 0 : (sample.get(t.ref)?.length ?? 0);
          if (rows.length !== want) wrong.push(`${t.ref}: ${String(rows.length)}, not ${String(want)}`);
        }
        expect(wrong).toEqual([]);
      }, 900_000);
      it("works out what the sample says", () => {
        const wrong: string[] = [];
        // "Most helpful" is not in the sample an owner adds, so nobody has helped yet.
        const without = ["profiles.helped"];
        for (const t of TABLES.filter((x) => !kept.includes(x.ref)))
          for (const c of t.columns.filter((x) => ["formula", "rollup"].some((rule) => x.rules?.[rule] !== undefined) && !without.includes(`${t.ref}.${x.ref}`)))
            (sample.get(t.ref) ?? []).forEach((row, i) => {
              const [want, have] = [row[c.ref] ?? null, held.get(t.ref)?.[i]?.[c.ref] ?? null];
              // A moment is counted from the day it is added.
              if (linked(want) !== null || c.type === "timestamptz") return;
              const same = typeof want === "number" ? Math.abs(Number(have) - want) < 0.005 : typeof want === "boolean" ? Boolean(have) === want : (want ?? "") === (have ?? "");
              if (!same) wrong.push(`${t.ref}[${String(row["@label"] ?? i)}].${c.ref}: sample ${String(want)}, Adminium ${String(have)}`);
            });
        expect(wrong.slice(0, 40), `${String(wrong.length)} differ`).toEqual([]);
      });
      it("writes to none of its people", async () => expect((await at.rows("outbox")).length).toBe(first.get("outbox")));
      it("shows a stranger the community and its levels, and nobody in it", async () => {
        const visitor = await at.visitor();
        expect((await visitor.port.page("levels")).rows.length).toBeGreaterThan(0);
        expect(await at.list(visitor, "cards")).toEqual([]);
        expect(await at.list(visitor, "feed")).toEqual([]);
      });
    });
});
