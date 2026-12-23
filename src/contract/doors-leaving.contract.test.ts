/**
 * STARTING AND LEAVING. Without "start now" a paid level opens after the fourteen days, and nothing is charged before. An
 * account cannot go while a contract runs, and what somebody leaves behind carries no name and no picture.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { firstDays } from "../data/core/first-days.ts";
import { leaveForGood, mayLeave } from "../data/core/leave.ts";
import { ENGINES, until } from "../testing/contract-harness.ts";
import { aPicture, communityOn, DAY, MINUTE, refusal, why, type Person, type Row } from "../testing/community.ts";

describe.skipIf(why !== null)(`starting and leaving${why === null ? "" : `, skipped: ${why}`}`, () => {
  for (const [engine, available] of ENGINES)
    describe.skipIf(!available)(`on ${engine}`, () => {
      const at = communityOn(engine, "leaving");
      let [later, pays, free, stays]: Person[] = [];
      let [level, post, hello]: Row[] = [];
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
        hello = await at.make("posts", { space_id: open, by_team: true, team_id, title: "Hello", body: "Say hello" });
        later = await at.member("later", level, false);
        pays = await at.member("pays", level);
        free = await at.member("free");
        stays = await at.member("stays");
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
      /** One's own answer to "What happens to your posts?", with a picture and an answer by the team; what is left of it all. */
      const leaves = async (person: Person, posts: "take" | "leave") => {
        // Deleting asks for a mailbox proved a moment ago.
        await at.again(person);
        const write = (door: "write_post" | "write_answer", values: Row) => person.port.make(door, { space_id: open, ...values } as never);
        const picture = await person.port.upload("write_post", "pictures", aPicture(), "a.png");
        const drawn = await write("write_post", { kind: "post", title: "Drawn", body: "With a picture", pictures: [picture] });
        const talked = await write("write_post", { kind: "question", title: "Asked", body: "Why?" });
        const answered = await write("write_answer", { post_id: hello!["id"], body: "My answer" });
        await at.make("comments", { space_id: open, post_id: talked["id"], by_team: true, team_id: post!["team_id"], body: "Because." });
        const held = JSON.stringify((await at.row("posts", drawn["id"]))["pictures"]);
        const files = held.match(/[0-9A-Za-z_-]{16,}/g) ?? [];
        expect(files.length).toBeGreaterThan(0);
        expect(await at.shot(later!, "feed", String(drawn["id"]), "pictures")).toBe(true);
        // Nobody is asked half: without a word on their posts, nothing goes.
        expect(await refusal(person.client.forgetMe())).toBe("PUBLIC_FORGET_CHOICE");
        expect(await leaveForGood(person.port, posts)).toEqual({ may: true });
        expect(await at.row("people", person.id)).toMatchObject({ name: null, email: null });
        await at.later(at.now() + 2 * MINUTE);
        await until(async () => ((await at.admissionOf(person))["state"] === "left" ? true : undefined), "the admission to be left", 90_000, 1000);
        expect(await at.list(person, "feed")).toEqual([]);
        expect(await at.list(later!, "cards")).not.toContainEqual(expect.objectContaining({ name: `${person.key} Card` }));
        // Their pictures go either way, off the page and off the disk.
        expect(await at.shot(later!, "feed", String(drawn["id"]), "pictures")).toBe(false);
        // Adminium deletes them a few minutes after, by a job.
        await at.later(at.now() + 6 * MINUTE);
        await until(async () => ((await Promise.all(files.map(async (id) => (await at.owner.caller.get(`/api/v1/files/${id}`)).status))).every((status) => status === 404) ? true : undefined), `the files to go: ${files.join(", ")}`, 60_000, 2000);
        const feed = (await at.list(later!, "feed")).map((r) => String(r["id"]));
        return { drawn: await at.row("posts", drawn["id"]), talked: await at.row("posts", talked["id"]), answer: await at.row("comments", answered["id"]), feed: [drawn, talked].map((r) => feed.includes(String(r["id"]))) };
      };
      it("whoever leaves takes their words and their pictures along, if they say so", async () => {
        const left = await leaves(free!, "take");
        // What was answered stays for the answer's sake, without a word of theirs; the other is gone from every page.
        for (const one of [left.drawn, left.talked]) expect([one["title"], one["body"]]).toEqual([null, null]);
        expect(left.answer).toMatchObject({ state: "taken_back", body: null });
        expect(left.feed).toEqual([false, true]);
      });
      it("or leaves the words there, and nobody's name is on them", async () => {
        const left = await leaves(stays!, "leave");
        expect(left.drawn).toMatchObject({ state: "shown", title: "Drawn", body: "With a picture" });
        expect(left.talked).toMatchObject({ title: "Asked", body: "Why?" });
        expect(left.answer).toMatchObject({ state: "shown", body: "My answer" });
        expect(left.feed).toEqual([true, true]);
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
