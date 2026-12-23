/**
 * What Adminium itself keeps to: the team's yes before a contract, a month's notice after a year and the unused days back, a
 * film that plays only while its space is open, and so many posts an hour from one person.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { reasonOf } from "../data/join/paying.ts";
import { troubleOf } from "../data/talk/trouble.ts";
import { ENGINES, until } from "../testing/contract-harness.ts";
import { communityOn, DAY, HOUR, MINUTE, why, type Person, type Row } from "../testing/community.ts";

/** The first bytes of a film: enough for Adminium to know it for one. */
const FILM = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypmp42"), Buffer.from([0, 0, 0, 0]), Buffer.from("mp42isom"), Buffer.alloc(4096, 7)]);

describe.skipIf(why !== null)(`what Adminium keeps to${why === null ? "" : `, skipped: ${why}`}`, () => {
  for (const [engine, available] of ENGINES)
    describe.skipIf(!available)(`on ${engine}`, () => {
      const at = communityOn(engine, "more", { joining: "approval" });
      let [level, year]: Row[] = [];
      let [asks, yearly]: Person[] = [];
      let [paid, open]: string[] = [];
      const letIn = async (who: Person) => {
        const admission = await at.admissionOf(who);
        await at.set("admissions", admission["id"], { state: "active" });
        await who.port.make("make_card", { admission_id: String(admission["id"]), name: `${who.key} Card` });
      };
      const mine = async (who: Person) => (await who.port.memberships.mine()).memberships[0]!;

      beforeAll(async () => {
        level = await at.level("Harbour");
        year = await at.level("Harbour, by the year", { price: "190.00", period: "year", notice_months: 1 });
        paid = await at.space("Paid", {}, level);
        open = await at.space("Open");
        await at.make("level_spaces", { level_id: year["id"], space_id: paid });
        asks = await at.account("asks", true);
        await at.asks(asks);
        yearly = await at.account("yearly", true);
        await at.asks(yearly);
      }, 900_000);

      it("a level is on sale while the team says yes first: nobody pays before it, and everybody may after", async () => {
        expect((await asks!.port.memberships.available()).admitted).toBe(false);
        expect(reasonOf(await at.buys(asks!, level!).catch((error: unknown) => error))).toBe("not-admitted");
        expect(await at.rows("memberships")).toEqual([]);
        await letIn(asks!);
        await letIn(yearly!);
        await at.buys(asks!, level!);
        expect((await mine(asks!)).status).toBe("active");
      });

      it("a film plays for whoever has its space, by a link that is of no use without it", async () => {
        const collection = await at.make("collections", { space_id: paid, title: "Films" });
        const film = await at.upload("library_items", "film", FILM, "a.mp4");
        const item = await at.make("library_items", { space_id: paid, collection_id: collection["id"], title: "Light", kind: "film", film, published_at: at.iso(at.now() - MINUTE) });
        const id = String(item["id"]);
        const url = await asks!.port.film(id, "film");
        const got = await asks!.loads(url, { range: "bytes=0-15" });
        expect([got.status, got.bytes.length]).toEqual([206, 16]);
        expect(await yearly!.port.film(id, "film").then(() => "plays", () => "no")).toBe("no");
        // Paused or put out, the link they had stops with it.
        await at.decide(asks!, "banned", { money: "keep" });
        // Adminium keeps an answer for two seconds, so that a film's pieces do not each ask anew.
        await until(async () => ((await asks!.loads(url, { range: "bytes=0-15" })).status >= 400 ? true : undefined), "the film to stop", 10_000, 500);
      });

      it("twenty posts an hour, and the page can say until when", async () => {
        const write = () => yearly!.port.make("write_post", { space_id: open, kind: "post", title: "Again", body: "And again" } as never);
        let refused: unknown = null;
        let n = 0;
        for (; n < 40 && refused === null; n += 1)
          await write().catch(async (error: unknown) => {
            if ((error as { status?: number }).status === 429) return void (await at.later(at.now() + 61_000));
            refused = error;
          });
        const trouble = troubleOf(refused, at.now());
        expect(trouble, String(refused)).toMatchObject({ kind: "limit" });
        expect((await at.rows("posts")).filter((p) => String(p["person_id"]) === yearly!.id)).toHaveLength(20);
      });

      it("after the first year a cancellation takes a month, and gives the unused days back", async () => {
        await at.owner.caller.put("/api/v1/payments/rehearsal", { on: true });
        await at.buys(yearly!, year!);
        const first = await mine(yearly!);
        // In the first year it runs to the year's end, and nothing goes back.
        expect(Math.round((Date.parse(first.cancelTakesAt!) - at.now()) / DAY)).toBeGreaterThan(360);
        expect(first.cancelGivesBack ?? null).toBeNull();
        await at.later(Date.parse(first.renewsAt!) + 40 * DAY);
        await at.owner.caller.put("/api/v1/payments/rehearsal", { on: true });
        await at.again(yearly!);
        const second = await until(async () => { const m = await mine(yearly!); return m.renewsAt !== null && Date.parse(m.renewsAt) > at.now() ? m : undefined; }, "the second year", 60_000, 3000);
        const takes = (Date.parse(second.cancelTakesAt!) - at.now()) / DAY;
        expect(takes).toBeGreaterThan(27);
        expect(takes).toBeLessThan(32);
        const back = Number(second.cancelGivesBack!.amount);
        expect(back).toBeGreaterThan(190 * 0.75);
        expect(back).toBeLessThan(190);
        await yearly!.port.memberships.cancel(second.id, { locale: "en-US" });
        const after = await mine(yearly!);
        expect(Number(after.givesBack!.amount)).toBe(back);
        expect(Math.abs(Date.parse(after.endsAt!) - Date.parse(second.cancelTakesAt!))).toBeLessThan(HOUR);
      });
    });
});
