/** The app on a real Adminium: it installs whole, every door is called what the pages call it, and the owner's first visit sets it up. */
import { describe, expect, it } from "vitest";

import DOORS from "../data/core/doors.json" with { type: "json" };
import { firstRun } from "../data/core/first-run.ts";
import type { Door } from "../data/core/port.ts";
import { PUBLIC_ACCESS } from "../manifest/public.ts";
import { ENGINES } from "../testing/contract-harness.ts";
import { communityOn, refusal, why } from "../testing/community.ts";

describe.skipIf(why !== null)(`the app on Adminium${why === null ? "" : `, skipped: ${why}`}`, () => {
  for (const [engine, available] of ENGINES)
    describe.skipIf(!available)(`on ${engine}`, () => {
      const at = communityOn(engine, "install");
      it("calls no door by a name the pages do not know", async () => {
        const visitor = await at.visitor();
        const { refs } = (await visitor.client.config()) as unknown as { refs: Record<string, unknown> | string[] };
        const said = Array.isArray(refs) ? refs.map((r) => (typeof r === "string" ? r : (r as { ref: string }).ref)) : Object.keys(refs);
        expect(said.filter((ref) => !(Object.values(DOORS) as string[]).includes(ref))).toEqual([]);
        // Those a stranger is not told of are the ones only somebody who is in may read.
        const silent = (Object.keys(DOORS) as Door[]).filter((door) => !said.includes(DOORS[door]));
        expect(silent.map((door) => PUBLIC_ACCESS.find((e) => (e.name ?? e.table) === door)?.["holds"] !== undefined)).toEqual(silent.map(() => true));
      });
      it("answers a member at every door that is read", async () => {
        const member = await at.member("reader");
        // There is no space yet: to a page that is an empty list, and never an error.
        const answers = await Promise.all(PUBLIC_ACCESS.filter((e) => e.methods.includes("GET")).map(async (e) => [e.name ?? e.table, await refusal(member.port.page((e.name ?? e.table) as Door))]));
        expect(answers.filter(([, code]) => code !== "nothing refused")).toEqual([]);
      });
      it("shows a stranger the community, and nothing else", async () => {
        const visitor = await at.visitor();
        const [settings] = (await visitor.port.page("settings")).rows;
        expect(settings?.["name"]).toBe("Pencil Harbour");
        // What the community keeps for itself is in no answer.
        for (const hidden of ["contact_police", "strikes_months", "quiet_from"]) expect(Object.keys(settings ?? {})).not.toContain(hidden);
      });
      it("shows a stranger the community's logo and cover", async () => {
        const [made] = await at.rows("settings");
        await at.set("settings", made!["id"], { logo: await at.upload("settings", "logo"), cover: await at.upload("settings", "cover") });
        const visitor = await at.visitor("looks");
        const [settings] = (await visitor.port.page("settings")).rows;
        for (const column of ["logo", "cover"]) {
          const address = visitor.port.picture("settings", settings!, column);
          expect([column, (await visitor.loads(address!)).status]).toEqual([column, 200]);
        }
      });
      it("lets somebody in at once while anybody may join", async () => {
        const member = await at.member("first");
        const [admission] = (await member.port.page("my_admission")).rows;
        expect(admission).toMatchObject({ state: "active", asked_way: "open" });
      });
      it("the owner's first visit sets up a community with no settings and no space, once, and people can join it", async () => {
        const [made] = await at.rows("settings");
        await at.owner.port.remove("settings", String(made!["id"]));
        expect([await at.rows("settings"), await at.rows("spaces")]).toEqual([[], []]);
        const words = { hello: "Hello", helloAbout: "a", talk: "Talk", talkAbout: "b", news: "News", newsAbout: "c", members: "Members" };
        await firstRun(at.owner.port, words);
        const row = await firstRun(at.owner.port, words);
        expect(await at.rows("settings")).toHaveLength(1);
        const spaces = await at.rows("spaces");
        expect(spaces.map((s) => s["name"]).sort()).toEqual(["Hello", "Members", "News", "Talk"]);
        expect(String(row!["members_space_id"])).toBe(String(spaces.find((s) => s["kind"] === "members")!["id"]));
        const newcomer = await at.member("newcomer");
        expect((await at.list(newcomer, "inside")).map((s) => s["name"]).sort()).toEqual(["Hello", "Members", "News", "Talk"]);
        expect((await at.list(newcomer, "cards")).map((c) => c["name"])).toContain("newcomer Card");
      });
    });
});
