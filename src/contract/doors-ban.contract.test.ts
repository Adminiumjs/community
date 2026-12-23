/**
 * A BAN WHILE A MEMBERSHIP RUNS. Everything inside shuts with the decision itself, for the sign-in that is open already as for
 * a new one: lists, rows, pictures, the link to the call, the calendar, e-mails. What the law keeps open stays open: the
 * contract, the decision with its reason, the objection, one's own data. Taken back, it opens again.
 */
import { beforeAll, describe, expect, it } from "vitest";

import type { Door } from "../data/core/port.ts";
import { ENGINES, until } from "../testing/contract-harness.ts";
import { communityOn, HOUR, MINUTE, why, type Person, type Row, type Staff } from "../testing/community.ts";

const INSIDE: Door[] = ["inside", "level_space_names", "feed", "one_post", "likes", "follows", "mentions", "events", "call", "event_replies", "collections", "library_items", "cards", "member_list"];
const ALWAYS: Door[] = ["people", "my_admission", "my_card", "memberships", "membership_periods", "offer_copies", "decisions", "my_posts", "house_rules"];

describe.skipIf(why !== null)(`a ban while a membership runs${why === null ? "" : `, skipped: ${why}`}`, () => {
  for (const [engine, available] of ENGINES)
    describe.skipIf(!available)(`on ${engine}`, () => {
      const at = communityOn(engine, "ban");
      let [vik, other]: Person[] = [];
      let [level, post, mine, event]: Row[] = [];
      let team_id: unknown;
      let harbour = "";
      let ben: Staff;
      let feedLink = "";
      const picture = async (who: Person) => {
        const held = (await at.row("posts", post!["id"]))["pictures"];
        const files = (typeof held === "string" ? JSON.parse(held) : held) as (string | { id: string })[];
        return (await at.ask(who, "GET", `files/${at.door("feed", post!["id"]).replace("records/", "")}/pictures?file=${typeof files[0] === "string" ? files[0] : files[0]!.id}`)).status;
      };
      /** What the community has for them on its list, sent or not. */
      const written = async () => (await at.rows("outbox")).filter((m) => String(m["person_id"]) === vik!.id).map((m) => `${String(m["kind"])} ${String(m["id"])}`);
      const calendar = async () => {
        const res = await fetch(feedLink.replace(/^https?:\/\/[^/]+/, at.base));
        return res.status === 200 ? [...(await res.text()).matchAll(/SUMMARY:(.*)/g)].map((m) => m[1]!.trim()) : [];
      };
      const inside = async (who: Person) => Object.fromEntries(await Promise.all(INSIDE.map(async (door) => [door, (await at.list(who, door)).length > 0] as const)));

      beforeAll(async () => {
        level = await at.level("Harbour");
        harbour = await at.space("Feedback", {}, level);
        const hello = await at.space("Hello");
        const [settings] = await at.rows("settings");
        const members = await at.space("Members", { kind: "members", post_door: "shut" });
        await at.set("settings", settings!["id"], { members_space_id: members });
        team_id = (await at.make("team", { name: "Mara" }))["id"];
        vik = await at.member("vik", level);
        other = await at.member("other");
        ben = await at.hire("ben");
        const now = at.now();
        post = await at.make("posts", { space_id: harbour, by_team: true, team_id, title: "Paid", body: "Paid words", pictures: [await at.upload("posts", "pictures")] });
        event = await at.make("events", { space_id: harbour, title: "Paid evening", starts_at: at.iso(now + 50 * MINUTE), ends_at: at.iso(now + 3 * HOUR), call_link: "https://call.example.com/paid" });
        await at.set("events", event["id"], { state: "published" });
        const shelf = await at.make("collections", { space_id: harbour, title: "Shelf" });
        await at.make("library_items", { space_id: harbour, collection_id: shelf["id"], title: "Sheet", kind: "link", link: "https://example.com/sheet", published_at: at.iso(now - HOUR) });
        mine = (await at.write(vik, "write_post", { space_id: harbour, kind: "post", title: "By Vik", body: "My own words" })).body.data;
        await at.write(vik, "likes", { space_id: harbour, target: "post", post_id: post["id"] });
        await at.write(vik, "follows", { space_id: harbour, post_id: post["id"] });
        await at.write(vik, "event_replies", { space_id: harbour, event_id: event["id"] });
        // Adminium opens the calendar for no membership bought in test mode: an evening for everybody stands in it instead.
        const forAll = await at.make("events", { space_id: hello, title: "Evening for all", starts_at: at.iso(now + 50 * MINUTE), ends_at: at.iso(now + 3 * HOUR) });
        await at.set("events", forAll["id"], { state: "published" });
        await at.write(vik, "event_replies", { space_id: hello, event_id: forAll["id"] });
        const card = (await at.list(vik, "my_card"))[0]!;
        await at.edit(vik, "change_card", card["id"], { listed: true });
        await at.write(vik, "write_post", { space_id: harbour, kind: "post", body: "@vik" }, { mentions: [{ space_id: harbour, profile_id: card["id"] }] });
        feedLink = (await at.ask<{ link: string }>(vik, "GET", "calendar-feed")).body.data.link;
      }, 900_000);

      it("before it, everything they pay for is there", async () => {
        expect(await inside(vik!)).toEqual(Object.fromEntries(INSIDE.map((door) => [door, true])));
        expect(await picture(vik!)).toBe(200);
        expect(await picture(other!)).not.toBe(200);
        expect(await calendar()).toEqual(["Evening for all"]);
      });
      it("a member of the team bans, and stops the renewal; the money is not theirs", async () => {
        const [row] = (await ben.port.rows("memberships")).filter((m) => m["person_id"] === vik!.id);
        const decision = await at.decide(vik!, "banned", { membership_id: Number(row!["id"]), was_member: true, money: "end_refund", rule: "No advertising." }, ben.caller);
        const money = (await ben.port.money(String(row!["id"])))!;
        await ben.port.act(money.id, { action: "cancel" });
        await expect(ben.port.act(money.id, { action: "cancel-now", refund: null })).rejects.toThrow();
        // What became of the money is the owner's to say.
        expect((await ben.caller.patch(`${at.url("decisions")}/${String(decision["id"])}`, { values: { settled: "refunded", settled_sum: "1.00" } })).status).toBeGreaterThanOrEqual(400);
      });
      it("after it, nothing inside is there: in no list, by no number, in no picture, no calendar, no write", async () => {
        expect(await inside(vik!)).toEqual(Object.fromEntries(INSIDE.map((door) => [door, false])));
        for (const [door, id] of [["feed", post!["id"]], ["one_post", post!["id"]], ["events", event!["id"]], ["call", event!["id"]], ["inside", harbour]] as [Door, unknown][]) expect((await at.ask(vik!, "GET", at.door(door, id))).status, door).toBeGreaterThanOrEqual(400);
        expect(await picture(vik!)).not.toBe(200);
        expect(await calendar()).toEqual([]);
        for (const [door, values] of [["write_post", { space_id: harbour, body: "x" }], ["write_answer", { space_id: harbour, post_id: post!["id"], body: "x" }], ["report", { space_id: harbour, target: "post", post_id: post!["id"], reason: "spam" }]] as [Door, Row][]) expect((await at.write(vik!, door, values)).status, door).toBeGreaterThanOrEqual(400);
        expect((await at.edit(vik!, "change_post", mine!["id"], { body: "Changed" })).status).toBeGreaterThanOrEqual(400);
        // Nor by asking to join once more.
        expect((await at.write(vik!, "ask", { rules_version: 1 })).status).toBeGreaterThanOrEqual(400);
        // And their card is gone for the others.
        expect((await at.list(other!, "cards")).map((c) => c["name"])).not.toContain("vik Card");
      });
      it("the contract, the reason, the objection and their data stay theirs", async () => {
        for (const door of ALWAYS) expect((await at.ask<Row[]>(vik!, "GET", `${at.door(door)}?limit=5`)).status, door).toBe(200);
        const [decision] = await at.list(vik!, "decisions");
        expect(decision).toMatchObject({ state: "banned", reason: "For this test.", rule: "No advertising." });
        expect((await vik!.port.memberships.mine()).memberships[0]!.status).toBe("cancelling");
        expect((await at.write(vik!, "object", { target: "decision", decision_id: decision!["id"], text: "It was a joke" })).status).toBeLessThan(300);
        expect((await vik!.port.download()).size).toBeGreaterThan(100);
      });
      it("no e-mail from inside reaches them; the one about the decision does", async () => {
        const letter = await until(async () => (await at.letters(/decision about you/i))[0], "the decision by e-mail", 60_000, 500);
        expect(letter.text).toContain("For this test.");
        const before = await written();
        await at.make("comments", { space_id: harbour, post_id: mine!["id"], by_team: true, team_id, body: "An answer to Vik" });
        await at.make("posts", { space_id: harbour, by_team: true, team_id, title: "To everybody", body: "News", tell_all: true });
        await at.set("events", event!["id"], { state: "cancelled", cancel_note: "Ill" });
        await at.later(at.now() + 20 * MINUTE);
        // The others' e-mail is what tells that the post has gone out by now.
        await at.make("posts", { space_id: await at.space("For all"), by_team: true, team_id, title: "To everybody", body: "News", tell_all: true });
        await at.later(at.now() + 5 * MINUTE);
        await until(async () => ((await at.told(other!, "news")) > 0 ? true : undefined), "the news to the others", 90_000, 500);
        const inside = ["reply", "mention", "news", "event_soon", "event_moved", "event_cancelled", "recording"];
        expect((await written()).filter((m) => !before.includes(m) && inside.includes(m.split(" ")[0]!))).toEqual([]);
      });
      it("once the owner has settled the money, they are told: the sum, or why it is kept", async () => {
        const decision = (await at.rows("decisions")).find((d) => d["state"] === "banned")!;
        expect((await at.owner.caller.patch(`${at.url("decisions")}/${String(decision["id"])}`, { values: { settled: "kept" } })).status, "kept without a reason").toBeGreaterThanOrEqual(400);
        const row = (await at.rows("memberships")).find((m) => String(m["person_id"]) === vik!.id)!;
        const money = (await at.owner.port.money(String(row["id"])))!;
        await at.owner.port.act(money.id, { action: "cancel-now", refund: "12.50" });
        await at.set("decisions", decision["id"], { settled: "refunded", settled_sum: "12.50" });
        const letter = await until(async () => (await at.letters(/money is settled/i))[0], "the settled money by e-mail", 60_000, 500);
        expect(letter.text).toMatch(/12[.,]50/);
        expect(letter.text).not.toMatch(/Not given back/);
        expect((await at.list(vik!, "decisions"))[0]).toMatchObject({ settled: "refunded" });
      });
      it("lifted, the open spaces are theirs again; the membership that was ended is not", async () => {
        await at.decide(vik!, "lifted");
        expect((await at.list(vik!, "inside")).map((s) => s["name"]).sort()).toEqual(["For all", "Hello", "Members"]);
        expect((await at.list(vik!, "my_admission"))[0]).toMatchObject({ state: "active" });
      });
    });
});
