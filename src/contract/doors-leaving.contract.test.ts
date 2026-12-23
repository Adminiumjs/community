/**
 * STARTING AND LEAVING. Without "start now" a paid level opens after the fourteen days, and nothing is charged before. An
 * account cannot go while a contract runs, and what somebody leaves behind carries no name and no picture.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { firstDays } from "../data/core/first-days.ts";
import { leaveForGood, mayLeave } from "../data/core/leave.ts";
import { ENGINES, until } from "../testing/contract-harness.ts";
import { aPicture, communityOn, DAY, MINUTE, why, type Person, type Row } from "../testing/community.ts";

describe.skipIf(why !== null)(`starting and leaving${why === null ? "" : `, skipped: ${why}`}`, () => {
  for (const [engine, available] of ENGINES)
    describe.skipIf(!available)(`on ${engine}`, () => {
      const at = communityOn(engine, "leaving");
      let [later, pays, free]: Person[] = [];
      let [level, post]: Row[] = [];
      let open = "";
      const has = async (who: Person) => (await at.list(who, "inside")).map((s) => s["name"]).sort();
      /** The app's port, but what it asks Adminium to delete is only counted. */
      const watched = (who: Person) => {
        const sent: string[] = [];
        return { sent, port: { ...who.port, forget: async () => void sent.push("forget") } };
      };

      beforeAll(async () => {
        level = await at.level("Harbour");
        open = await at.space("Open");
        const paid = await at.space("Paid", {}, level);
        const team_id = (await at.make("team", { name: "Mara" }))["id"];
        post = await at.make("posts", { space_id: paid, by_team: true, team_id, title: "Paid", body: "Paid words" });
        later = await at.member("later", level, false);
        pays = await at.member("pays", level);
        free = await at.member("free");
      }, 900_000);

      it("without \"start now\", a paid level waits its fourteen days: nothing of it is open, and nothing is charged", async () => {
        const [held] = await at.list(later!, "memberships");
        expect(held).toMatchObject({ status: "scheduled", early_start: false });
        const days = (Date.parse(String(held!["starts_at"])) - at.now()) / DAY;
        expect(days).toBeGreaterThan(13);
        expect(days).toBeLessThan(16);
        expect(await has(later!)).toEqual(["Open"]);
        expect((await at.ask(later!, "GET", at.door("one_post", post!["id"]))).status).toBeGreaterThanOrEqual(400);
        expect((await at.rows("membership_periods")).filter((p) => p["membership_id"] === held!["id"] && p["state"] === "paid")).toEqual([]);
        const own = (await at.rows("membership_periods")).filter((p) => String(p["membership_id"]) === String(held!["id"])).map((p) => p["id"]);
        expect((await at.rows("payments")).filter((p) => own.includes(p["period_id"]))).toEqual([]);
        expect(await mayLeave(later!.port)).toMatchObject({ may: false, why: "starts-later" });
      });
      it("free days begin at once, whatever they ticked: the page says the same", async () => {
        const tries = await at.member("tries", await at.level("Tried", { trial_days: 7 }), false);
        const [held] = await at.list(tries, "memberships");
        const days = firstDays({ trial_days: 7 }, false, at.now(), "Europe/Berlin");
        expect(held).toMatchObject({ status: "trial" });
        expect(String(held!["trial_ends_at"]).slice(0, 10)).toBe(days.charged);
        expect(Date.parse(String(held!["starts_at"] ?? at.iso(at.now())))).toBeLessThanOrEqual(at.now() + MINUTE);
      });
      it("somebody who pays cannot delete their account, and the app does not even ask", async () => {
        const { sent, port } = watched(pays!);
        expect(await leaveForGood(port, "take")).toMatchObject({ may: false, why: "runs" });
        const row = (await at.rows("memberships")).find((m) => String(m["person_id"]) === pays!.id)!;
        const money = (await at.owner.port.money(String(row["id"])))!;
        await at.owner.port.act(money.id, { action: "cancel" });
        // Cancelled, and paid until the end of the month.
        expect(await leaveForGood(port, "take")).toMatchObject({ may: false, why: "ends-later" });
        expect(sent).toEqual([]);
        expect((await at.row("people", pays!.id))["name"]).toBe("pays Legal-Name");
      });
      it("whoever leaves takes their name, their words and their pictures along, and is out", async () => {
        const picture = await free!.port.upload("write_post", "pictures", aPicture(), "a.png");
        const drawn = await free!.port.make("write_post", { space_id: open, kind: "post", title: "Drawn", body: "With a picture", pictures: [picture] as never });
        const said = await free!.port.make("write_post", { space_id: open, kind: "post", title: "Said", body: "Only words" });
        const talked = await free!.port.make("write_post", { space_id: open, kind: "question", title: "Asked", body: "Why?" });
        await at.make("comments", { space_id: open, post_id: talked["id"], by_team: true, team_id: post!["team_id"], body: "Because." });
        expect(await leaveForGood(free!.port, "take")).toEqual({ may: true });
        // What was answered stays, without a word of theirs.
        expect(await at.row("posts", talked["id"])).toMatchObject({ state: "shown", title: null, body: null });
        for (const id of [drawn["id"], said["id"]]) {
          const left = await at.row("posts", id);
          expect(left["state"]).toBe("taken_back");
          expect([left["title"], left["body"], left["pictures"]].filter((v) => v !== null && v !== "" && v !== "[]")).toEqual([]);
        }
        expect(await at.row("people", free!.id)).toMatchObject({ name: null, email: null });
        await at.later(at.now() + 2 * MINUTE);
        await until(async () => ((await at.admissionOf(free!))["state"] === "left" ? true : undefined), "the admission to be left", 90_000, 1000);
        expect(await at.list(free!, "feed")).toEqual([]);
        expect(await at.list(later!, "cards")).not.toContainEqual(expect.objectContaining({ name: "free Card" }));
      });
      it("the paid level opens by itself once the fourteen days are over, and is charged then", async () => {
        // Its page with the payment service is a rehearsal, and a rehearsal lasts four hours.
        await at.later(at.now() + 16 * DAY);
        await at.owner.caller.put("/api/v1/payments/rehearsal", { on: true });
        const [row] = await until(async () => { const list = (await at.rows("memberships")).filter((m) => String(m["person_id"]) === later!.id && m["status"] === "active"); return list.length > 0 ? list : undefined; }, "the level to start", 120_000, 2000);
        expect(row).toMatchObject({ status: "active" });
        const paid = await until(async () => (await at.rows("membership_periods")).find((p) => p["membership_id"] === row!["id"] && p["state"] === "paid"), "the first payment", 60_000, 1000);
        expect(Number(paid["amount"])).toBe(19);
        await at.again(later!);
        expect(await has(later!)).toEqual(["Open", "Paid"]);
      });
    });
});
