/**
 * READING AND WRITING, as the people themselves on a real Adminium, through what the members' pages read and write with: the
 * feed, one post, likes, names, an evening with its call, the library, the other members, and all of it gone with a ban.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { Refused, type MemberPort } from "../data/core/port.ts";
import { draftKey, forgetMemory, NO_DRAFT, readDraft } from "../data/talk/drafts.ts";
import { callLink, isFull, readEvents, readReplies, reply } from "../data/talk/events.ts";
import { EMPTY_FEED, lookAgain, readOn, readPinned } from "../data/talk/feed.ts";
import { hidePerson, readHidden, showPerson } from "../data/talk/hidden.ts";
import { opens, readLibrary } from "../data/talk/library.ts";
import { likeKey, readLikes, setLike } from "../data/talk/marks.ts";
import { nextMembers, NOBODY_YET, readMyCard } from "../data/talk/members.ts";
import { cardsNamed } from "../data/talk/names.ts";
import { readForMe } from "../data/talk/news.ts";
import { readHelpers, readPeople } from "../data/talk/people.ts";
import { send, type Letter } from "../data/talk/send.ts";
import { ENGINES } from "../testing/contract-harness.ts";
import { communityOn, HOUR, MINUTE, why, type Person, type Row } from "../testing/community.ts";

describe.skipIf(why !== null)(`talk${why === null ? "" : `, skipped: ${why}`}`, () => {
  for (const [engine, available] of ENGINES)
    describe.skipIf(!available)(`on ${engine}`, () => {
      const at = communityOn(engine, "talk");
      let [ana, bo]: Person[] = [];
      let [hello, harbour] = ["", ""];
      let [paid, evening]: Row[] = [];
      /** Adminium counts requests by the minute: past them the clock moves on by one, as a page would wait. */
      const calm = async <T>(work: () => Promise<T>): Promise<T> => {
        for (let n = 0; ; n += 1)
          try {
            return await work();
          } catch (error) {
            if (!(error instanceof Refused) || error.status !== 429 || n > 3) throw error;
            await at.later(at.now() + 61_000);
          }
      };
      const whole = (who: Person) => calm(async () => {
        let feed = EMPTY_FEED;
        while (feed.more) feed = await readOn(who.port, feed, () => true, 49);
        return feed;
      });
      const letter = (who: Person, body: string, more: Partial<Letter> = {}): Letter => ({ key: draftKey(who.id, "new"), draft: { ...NO_DRAFT, spaceId: hello, body }, door: "write_post", values: { space_id: hello, kind: "post", body }, mentions: [], ...more });
      const posts = async (body: string) => (await at.rows("posts")).filter((p) => p["body"] === body).length;

      beforeAll(async () => {
        const level = await at.level("Harbour");
        hello = await at.space("Hello");
        harbour = await at.space("Feedback", {}, level);
        const members = await at.space("Members", { kind: "members", post_door: "shut" });
        const [settings] = await at.rows("settings");
        await at.set("settings", settings!["id"], { members_space_id: members });
        const team_id = (await at.make("team", { name: "Mara" }))["id"];
        const now = at.now();
        await at.make("posts", { space_id: hello, by_team: true, team_id, title: "Welcome", body: "Sit down.", pinned_at: at.iso(now) });
        paid = await at.make("posts", { space_id: harbour, by_team: true, team_id, title: "Paid title", body: "Paid words" });
        evening = await at.make("events", { space_id: harbour, title: "Paid evening", starts_at: at.iso(now + 100 * MINUTE), ends_at: at.iso(now + 3 * HOUR), places: 1, call_link: "https://call.example.com/paid" });
        await at.set("events", evening["id"], { state: "published" });
        const shelf = await at.make("collections", { space_id: harbour, title: "Shelf" });
        for (const [n, more] of ([{ kind: "link", link: "https://example.com/sheet" }, { kind: "film_link", film_link: "https://vimeo.com/123456789" }, { kind: "post", post_id: paid["id"] }] as Row[]).entries())
          await at.make("library_items", { space_id: harbour, collection_id: shelf["id"], title: `Thing ${String(n)}`, position: n, published_at: at.iso(now - HOUR), ...more });
        ana = await at.member("ana", level);
        bo = await at.member("bo");
        for (const space_id of [hello, harbour]) await at.make("space_people", { space_id, person_id: ana.id, role: "helper" });
        const card = (await at.list(ana, "my_card"))[0]!;
        await at.edit(ana, "change_card", card["id"], { listed: true, place: "Kiel", ask_me: "ink" });
      }, 900_000);

      it("each reads the feed of what they may read, and what is pinned", async () => {
        expect((await whole(ana!)).rows.map((r) => r["title"]).sort()).toEqual(["Paid title", "Welcome"]);
        const bos = await whole(bo!);
        expect(bos.rows.map((r) => r["title"])).toEqual(["Welcome"]);
        expect((await calm(() => readPinned(bo!.port))).map((r) => r["title"])).toEqual(["Welcome"]);
        expect(await calm(() => bo!.port.one("one_post", String(paid!["id"])))).toBeNull();
      });
      it("who keeps order is told where somebody may read, and nowhere else", async () => {
        const [card] = await calm(() => at.list(ana!, "my_card"));
        const seen = async (who: Person) => Object.fromEntries(await calm(() => readHelpers(who.port)));
        expect(await seen(ana!)).toEqual({ [hello]: [String(card!["id"])], [harbour]: [String(card!["id"])] });
        expect(await seen(bo!)).toEqual({ [hello]: [String(card!["id"])] });
      });
      it("a text is in once: after a second press, and after an answer that got lost", async () => {
        forgetMemory();
        const first = await calm(() => send(ana!.port, letter(ana!, "Fog on the pier.")));
        expect(first).toMatchObject({ ok: true, before: false });
        expect(await calm(() => send(ana!.port, letter(ana!, "Fog on the pier.")))).toEqual({ ...first, before: true });
        expect(await posts("Fog on the pier.")).toBe(1);
        let lost = true;
        const lossy: MemberPort = { ...ana!.port, make: async (...x) => { const row = await ana!.port.make(...x); if (lost) { lost = false; throw new TypeError("Failed to fetch"); } return row; } };
        const again = letter(ana!, "Sent into a tunnel.");
        expect(await calm(() => send(lossy, again))).toEqual({ ok: false, trouble: { kind: "offline" } });
        expect(await calm(() => send(lossy, { ...again, draft: readDraft(again.key) }))).toMatchObject({ ok: true, before: true });
        expect(await posts("Sent into a tunnel.")).toBe(1);
      });
      it("what came meanwhile is seen, and what was hidden is let go of", async () => {
        const feed = await whole(bo!);
        const fog = (await at.rows("posts")).find((p) => p["body"] === "Fog on the pier.")!;
        expect(feed.rows.some((r) => String(r["id"]) === String(fog["id"]))).toBe(true);
        await calm(() => send(ana!.port, letter(ana!, "And one more.")));
        await at.make("hides", { space_id: hello, target: "post", post_id: fog["id"], reason: "For this test" });
        const look = await calm(() => lookAgain(bo!.port, feed));
        expect(look.fresh.map((r) => r["body"])).toEqual(["And one more."]);
        expect(look.feed.rows.some((r) => String(r["id"]) === String(fog["id"]))).toBe(false);
      });
      it("whoever is named hears of it, and only by a name that is there", async () => {
        const people = await calm(() => readPeople(bo!.port));
        expect(people.named.map((n) => n.name).sort()).toEqual(["ana Card", "bo Card"]);
        const body = "Look at this, @ana Card.";
        const names = cardsNamed(body, people.named, bo!.id);
        expect(names).toHaveLength(1);
        expect(await calm(() => send(bo!.port, letter(bo!, body, { mentions: names.map((id) => ({ space_id: hello, profile_id: id })) })))).toMatchObject({ ok: true });
        const read = async (who: Person) => (await calm(async () => readForMe(who.port, { known: [], hidden: await readHidden(who.port), answers: false, me: who.id }))).list;
        expect((await read(ana!)).map((x) => [x.kind, x.row?.["body"]])).toEqual([["mention", body]]);
        expect(await read(bo!)).toEqual([]);
        // Hidden from one's own view, they are not heard of; shown again, they are.
        await calm(() => hidePerson(ana!.port, people.named.find((n) => n.personId === bo!.id)!.cardId));
        expect(await read(ana!)).toEqual([]);
        await calm(() => showPerson(ana!.port, bo!.id));
        expect(await read(ana!)).toHaveLength(1);
      });
      it("a like goes on and off, and is one", async () => {
        const [post] = (await whole(bo!)).rows.filter((r) => r["title"] === "Welcome");
        const id = String(post!["id"]);
        const likes = async () => Number((await calm(() => bo!.port.one("one_post", id)))!["likes"]);
        for (const on of [true, false, true]) {
          await calm(async () => setLike(bo!.port, await readLikes(bo!.port), "post", id, hello, on));
          expect(await likes()).toBe(on ? 1 : 0);
          expect((await calm(() => readLikes(bo!.port))).get(likeKey("post", id))?.on).toBe(on);
        }
      });
      it("the evening: one place, one yes, and the call from an hour before", async () => {
        const events = async (who: Person) => (await calm(() => readEvents(who.port))).rows;
        expect(await events(bo!)).toEqual([]);
        const [event] = await events(ana!);
        expect(event).not.toHaveProperty("call_link");
        const id = String(event!["id"]);
        expect(await calm(() => callLink(ana!.port, id))).toBeNull();
        expect(await calm(() => reply(ana!.port, event!, "coming"))).toBe("done");
        expect(await calm(() => reply(ana!.port, event!, "coming"))).toBe("done");
        expect((await calm(() => readReplies(ana!.port))).get(id)?.answer).toBe("coming");
        expect(isFull((await events(ana!))[0]!)).toBe(true);
        expect(await calm(() => reply(ana!.port, event!, "not_coming"))).toBe("done");
        expect(isFull((await events(ana!))[0]!)).toBe(false);
        // Onto the waiting list and off it, also with no yes before.
        for (const answer of ["waiting", "not_coming"] as const) {
          expect(await calm(() => reply(ana!.port, event!, answer))).toBe("done");
          expect((await calm(() => readReplies(ana!.port))).get(id)?.answer).toBe(answer);
        }
        await expect(calm(() => reply(bo!.port, event!, "waiting"))).rejects.toBeInstanceOf(Refused);
        await expect(calm(() => reply(bo!.port, event!, "coming"))).rejects.toBeInstanceOf(Refused);
        await at.later(Date.parse(String(event!["starts_at"])) - 30 * MINUTE);
        // Away for longer than a sign-in lasts.
        for (const who of [ana!, bo!]) await at.again(who);
        expect(await calm(() => callLink(ana!.port, id))).toBe("https://call.example.com/paid");
        expect(await calm(() => callLink(bo!.port, id))).toBeNull();
      });
      it("the library opens what it shows, and shows nothing to whose level has none", async () => {
        const { shelves, items } = await calm(() => readLibrary(ana!.port));
        expect(shelves.map((s) => [s.title, s.items.map((i) => i["title"])])).toEqual([["Shelf", ["Thing 0", "Thing 1", "Thing 2"]]]);
        expect(items.every(opens)).toBe(true);
        expect(await calm(() => readLibrary(bo!.port))).toEqual({ shelves: [], items: [] });
      });
      it("the list holds who chose it, with what they say; one's own card is one's own", async () => {
        expect((await calm(() => nextMembers(bo!.port, NOBODY_YET))).tiles.map((m) => [m.name, m.place, m.askMe])).toEqual([["ana Card", "Kiel", "ink"]]);
        expect(await calm(() => readMyCard(bo!.port))).toMatchObject({ name: "bo Card", listed: false });
      });
      it("a ban empties every page at the next look, and what was being written is still there", async () => {
        const feed = await whole(ana!);
        expect(feed.rows.length).toBeGreaterThan(0);
        await at.decide(ana!, "banned");
        expect((await calm(() => lookAgain(ana!.port, feed))).feed.rows).toEqual([]);
        for (const id of [String(paid!["id"])]) expect(await calm(() => ana!.port.one("one_post", id))).toBeNull();
        expect(await calm(() => callLink(ana!.port, String(evening!["id"])))).toBeNull();
        expect((await calm(() => readLibrary(ana!.port))).items).toEqual([]);
        expect((await calm(() => readEvents(ana!.port))).rows).toEqual([]);
        const last = letter(ana!, "One last word.");
        expect(await calm(() => send(ana!.port, last))).toMatchObject({ ok: false, trouble: { kind: "shut" } });
        expect(readDraft(last.key).body).toBe("One last word.");
        expect(await posts("One last word.")).toBe(0);
      });
    });
});
