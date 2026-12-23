/**
 * LOOKING AFTER THE MEMBERS on a real Adminium, through the same functions the team's pages call, beginning with nothing in it.
 * What it holds: these pages alone make, change and end what they own; a yes and a no are given once; a member meets at the
 * doors what the team's page said; whoever helps with the members never touches the money; and nobody is written to unasked.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { firstRun } from "../data/core/first-run.ts";
import { join } from "../data/join/joining.ts";
import { decide, decideAll, letInAfterAll, readDoor } from "../data/people/approve.ts";
import { cancelEvent, draftOf, dropDraft, givePlace, moveEvent, newEvent, publish, readEvent, readEvents, saveAfter, saveDraft, saveWords, type EventDraft } from "../data/people/events.ts";
import { forgetInvited, guess, lookAt, NOTHING_SENT, parseList, readBatches, readInvited, sendInvitations, tryOut } from "../data/people/invite.ts";
import { dropItem, dropShelf, homeOf, itemDraft, moveTo, newItem, publishItems, readLibrary, saveItem, saveShelf } from "../data/people/library.ts";
import { endNow, lift, openByHand, readByHand, readMember, saveNote, settleBan, takeOffList } from "../data/people/member.ts";
import { FILTERS, readHead, readMembers } from "../data/people/members.ts";
import { changePost, pinPost, readTeamPosts, takeBackPost, writePost, type PostDraft } from "../data/people/posts.ts";
import { countHears, readPlaces } from "../data/people/spaces.ts";
import { NoCard, readInbox, readWhole, reply, setClosed, take, writeTo } from "../data/people/threads.ts";
import { makeLevel, NEW_LEVEL, readLevels } from "../data/run/levels.ts";
import { readJoining, saveQuestionRow, saveSettings } from "../data/run/settings.ts";
import { makeSpace, NEW_SPACE } from "../data/run/spaces.ts";
import { endInvitation, readStart, saveCard, saveWho } from "../data/run/start.ts";
import type { TeamPort } from "../staff/port.ts";
import { ENGINES, ok, until } from "../testing/contract-harness.ts";
import { aPicture, communityOn, DAY, refusal, why, type Person, type Row, type Staff } from "../testing/community.ts";

const FIRST = { hello: "Hello", helloAbout: "Say who you are.", talk: "Talk", talkAbout: "", news: "Announcements", newsAbout: "", members: "Members" };
const NO = /FORBIDDEN|NOT_FOUND|RULE|TRANSITION|VALIDATION|INVALID|CONFLICT/;

describe.skipIf(why !== null)(`people${why === null ? "" : `, skipped: ${why}`}`, () => {
  for (const [engine, available] of ENGINES)
    describe.skipIf(!available)(`on ${engine}`, () => {
      const at = communityOn(engine, "people");
      let port: TeamPort;
      let ben: Staff;
      const who = {} as Record<string, Person>;
      const spaceId = async (name: string) => (await readPlaces(port)).find((p) => p.name === name)!.id;
      const settings = async () => (await port.rows("settings"))[0]!;
      const post = (space: string, more: Partial<PostDraft> = {}): PostDraft => ({ spaceId: space, question: false, title: "", body: "Words", film: "", pinned: false, pictures: [], words: [], files: [], ...more });
      const titles = async (p: Person) => (await at.list(p, "feed")).map((r) => String(r["title"])).sort();
      const form = (more: Row = {}) => ({ name: "Somebody", answers: {}, code: null, rulesVersion: 0, levelId: null, weekly: null, ...more }) as Parameters<typeof join>[2];
      const knocks = async (key: string) => { who[key] = await at.account(key); expect(await join(who[key]!.port, who[key]!.id, form({ name: `${key} Card` }), "approval", 500)).toBe("waiting"); };
      const invitedMails = async (address: string) => (await at.rows("outbox")).filter((m) => String(m["to_address"]).toLowerCase() === address && m["kind"] === "invited").length;

      beforeAll(async () => {
        port = at.owner.port;
        // The harness fills in what a test usually needs. Here the community begins as it comes: with nothing.
        for (const row of await port.rows("house_rules")) await port.update("house_rules", String(row["id"]), { state: "replaced" });
        for (const row of await port.rows("settings")) ok(await at.owner.caller.send("DELETE", `${at.url("settings")}/${String(row["id"])}`));
        await firstRun(port, FIRST);
      }, 300_000);

      describe("from nothing", () => {
        it("every page reads, and says there is nobody", async () => {
          expect((await readDoor(port, 50)).asking).toEqual([]);
          expect((await readMembers(port)).total).toBe(0);
          expect(Object.values((await readHead(port)).counts)).toEqual(FILTERS.map(() => 0));
          expect(await readInbox(port, 25)).toEqual({ open: [], others: [], total: 0 });
          expect(await readEvents(port, 20)).toEqual({ ahead: [], past: [], total: 0 });
          expect((await readLibrary(port)).shelves).toEqual([]);
          expect(await readTeamPosts(port, null, 10)).toEqual({ posts: [], total: 0 });
          expect((await readBatches(port, 10)).batches).toEqual([]);
        });
        it("whoever writes needs a name for the members first, and gets one", async () => {
          await saveWho(port, await readStart(port), { community: "The Tuesday Choir", name: "Rosa", about: "" });
          await saveSettings(port, await settings(), { joining: "approval", country: "DE", legal_name: "Rosa Example", address: "1 Example Street", email: "hello@example.com" });
          ben = await at.hire("ben");
          // No card yet: nobody of the members would know who writes.
          await expect(writePost(ben.port, post(await spaceId("Talk")), false)).rejects.toBeInstanceOf(NoCard);
          await saveCard(port, null, { name: "Ben", about: "" }, ben.id);
          await makeLevel(port, await readLevels(port), { ...NEW_LEVEL, name: "Friends", price: "10", onShop: true, spaces: [await makeSpace(port, { ...NEW_SPACE, name: "Rehearsal room" }, true, 5)] });
          await makeSpace(port, { ...NEW_SPACE, name: "Tour crew", access: "invited" }, true, 6);
          const [level] = (await readLevels(port)).levels;
          await at.set("spaces", await spaceId("Rehearsal room"), { access: "levels" });
          expect((await readByHand(port)).levels).toMatchObject([{ id: level!.id, name: "Friends", spaces: [await spaceId("Rehearsal room")] }]);
        }, 300_000);
      });

      describe("at the door", () => {
        it("shows who asks and what they wrote; a yes lets them in, and only then", async () => {
          await saveQuestionRow(port, { id: null, question: "What do you sing?", required: false, active: true, position: 1 });
          const [question] = (await readJoining(port)).questions;
          who.ada = await at.account("ada");
          expect(await join(who.ada.port, who.ada.id, form({ name: "Ada", answers: { [String(question!.id)]: "Alto" } }), "approval", 500)).toBe("waiting");
          const { asking, ruleOff } = await readDoor(ben.port, 50);
          expect(asking).toMatchObject([{ personId: who.ada.id, answers: [{ question: "What do you sing?", answer: "Alto" }], wants: null }]);
          expect(ruleOff).toBe(false);
          expect(await at.list(who.ada, "inside")).toEqual([]);
          expect(await decide(ben.port, asking[0]!.id, "active")).toEqual({ to: "done" });
          expect((await at.list(who.ada, "inside")).map((s) => s["name"])).toContain("Talk");
          expect((await at.admissionOf(who.ada))["decided_by"]).toBe(ben.id);
        });
        it("two of the team at once: one answer counts, and the second learns which", async () => {
          await knocks("bo");
          const id = String((await at.admissionOf(who.bo!))["id"]);
          const both = await Promise.all([decide(ben.port, id, "active"), decide(port, id, "refused", "Not now.")]);
          const state = String((await at.admissionOf(who.bo!))["state"]);
          expect(both.filter((b) => b.to === "done"), JSON.stringify(both)).toHaveLength(1);
          expect(both.find((b) => b.to === "already")).toMatchObject({ state });
          expect(await decide(port, id, state === "active" ? "refused" : "active")).toMatchObject({ to: "already", state });
          if (state !== "active") expect(await letInAfterAll(port, id)).toEqual({ to: "done" });
        });
        it("a no reaches the person with the team's words and nothing about who said it; the team may think again", async () => {
          await knocks("cleo");
          const id = String((await at.admissionOf(who.cleo!))["id"]);
          await decide(ben.port, id, "refused", "We are full until spring.");
          const [mine] = await at.list(who.cleo!, "my_admission");
          expect(mine).toMatchObject({ state: "refused", refusal_note: "We are full until spring." });
          expect(Object.keys(mine!)).not.toEqual(expect.arrayContaining(["decided_by"]));
          expect(Object.keys(mine!)).not.toEqual(expect.arrayContaining(["staff_note"]));
          expect((await readDoor(port, 50)).refused).toMatchObject([{ id, note: "We are full until spring.", by: "Ben" }]);
          expect((await at.write(who.cleo!, "ask", { rules_version: 0 })).status).toBeGreaterThanOrEqual(400);
          // The sentence and the day go with the no: nothing is kept that would delete a member after 90 days.
          expect(await letInAfterAll(ben.port, id)).toEqual({ to: "done" });
          expect(await at.admissionOf(who.cleo!)).toMatchObject({ state: "active", refused_at: null, refusal_note: null, decided_by: ben.id });
          expect((await at.list(who.cleo!, "inside")).map((s) => s["name"])).toContain("Talk");
          expect(await letInAfterAll(port, id)).toMatchObject({ to: "already", state: "active" });
          await knocks("cato");
          const asks = (await readDoor(port, 50)).asking.map((a) => a.id);
          expect(await decideAll(port, [...asks, asks[0]!], "active")).toEqual({ done: asks.length, already: 1 });
        });
        it("nobody pays before the yes", async () => {
          await knocks("dora");
          const [level] = (await readLevels(port)).levels;
          expect(await refusal(who.dora!.port.memberships.start({ plan: level!.id, way: "provider", locale: "en-US", legal: { version: "1", earlyStart: true } } as never))).not.toBe("nothing refused");
          expect(await at.rows("memberships")).toEqual([]);
          await decide(port, String((await at.admissionOf(who.dora!))["id"]), "active");
        });
      });

      describe("the members", () => {
        it("the list finds, filters and counts on the server", async () => {
          const all = await readMembers(ben.port);
          expect(all.total).toBe(5);
          expect(all.next).toBeNull();
          expect((await readMembers(ben.port, { limit: 2 })).next).toBe(2);
          expect((await readMembers(ben.port, { search: "ADA" })).rows.map((r) => r.id)).toEqual([who.ada!.id]);
          expect((await readMembers(ben.port, { search: who.bo!.email.slice(0, 12) })).rows.map((r) => r.id)).toEqual([who.bo!.id]);
          expect((await readMembers(ben.port, { search: "a%z\\" })).total).toBe(0);
          expect((await readHead(ben.port)).counts).toMatchObject({ all: 5, new: 5, banned: 0, late: 0 });
        });
        it("a note is the team's: the member's side has no door to it, and the copy of their data has it", async () => {
          const admission = String((await at.admissionOf(who.ada!))["id"]);
          await saveNote(ben.port, admission, "Sings alto, asked about stairs.");
          expect((await readMember(ben.port, who.ada!.id))!.note).toBe("Sings alto, asked about stairs.");
          expect(JSON.stringify(await at.list(who.ada!, "my_admission"))).not.toContain("stairs");
          await saveNote(ben.port, admission, "  ");
          expect((await readMember(port, who.ada!.id))!.note).toBeNull();
        });
        it("a level by hand opens its spaces, without a membership or a payment, and is taken away again", async () => {
          const { levels } = await readByHand(ben.port);
          expect(await at.list(who.ada!, "inside")).not.toEqual(expect.arrayContaining([expect.objectContaining({ name: "Rehearsal room" })]));
          await openByHand(ben.port, who.ada!.id, levels[0]!.spaces);
          await openByHand(ben.port, who.ada!.id, levels[0]!.spaces);
          expect((await at.list(who.ada!, "inside")).map((s) => s["name"])).toContain("Rehearsal room");
          expect(await at.rows("memberships")).toEqual([]);
          const held = (await readMember(ben.port, who.ada!.id))!.spaces.find((s) => s.name === "Rehearsal room")!;
          expect(held.listed).not.toBeNull();
          await takeOffList(ben.port, held.listed!);
          expect((await at.list(who.ada!, "inside")).map((s) => s["name"])).not.toContain("Rehearsal room");
        });
        it("money: Adminium says what may be done; the owner ends it with a refund, a helper of the team does not", async () => {
          const [level] = await at.rows("levels");
          who.fay = await at.account("fay", true);
          await join(who.fay.port, who.fay.id, form({ name: "Fay" }), "approval", 500);
          await decide(port, String((await at.admissionOf(who.fay))["id"]), "active");
          await at.buys(who.fay, level!);
          const seen = (await readMember(port, who.fay.id))!;
          expect(seen.membership).toMatchObject({ level: "Friends", status: "active" });
          expect(seen.payments).toHaveLength(1);
          if (seen.money === null || seen.money === "unknown") throw new Error("no money panel");
          expect(seen.money.actions).toContain("cancel-now");
          const bens = (await readMember(ben.port, who.fay.id))!;
          if (bens.money !== null && bens.money !== "unknown") expect(bens.money.actions).not.toContain("cancel-now");
          expect(await refusal(endNow(ben.port, seen.money.id, null))).toMatch(NO);
          // A break and the end of the renewal are for the whole team.
          await ben.port.act(seen.money.id, { action: "cancel" });
          expect((await readMember(ben.port, who.fay.id))!.membership!.status).toBe("ending");
          await ben.port.act(seen.money.id, { action: "undo-cancel" });
          expect(await refusal(endNow(port, seen.money.id, 5000))).not.toBe("nothing refused");
          await endNow(port, seen.money.id, 4);
          const after = (await readMember(port, who.fay.id))!;
          expect(["ended", "cancelled"]).toContain(after.membership!.status);
          expect((await at.list(who.fay, "inside")).map((s) => s["name"])).not.toContain("Rehearsal room");
        });
        it("a ban's money is settled by the owner and told; lifting it is a decision with a reason", async () => {
          const [level] = await at.rows("levels");
          who.gus = await at.account("gus", true);
          await join(who.gus.port, who.gus.id, form({ name: "Gus" }), "approval", 500);
          await decide(port, String((await at.admissionOf(who.gus))["id"]), "active");
          await at.buys(who.gus, level!);
          const [paid] = (await at.rows("memberships")).filter((m) => String(m["person_id"]) === who.gus!.id);
          await at.decide(who.gus, "banned", { membership_id: Number(paid!["id"]), was_member: true, money: "end_refund" });
          expect((await readMembers(ben.port)).rows[0]).toMatchObject({ id: who.gus.id, standing: { is: "banned", moneyOpen: true } });
          const one = (await readMember(port, who.gus.id))!;
          const money = one.money === "unknown" ? null : one.money;
          expect(await refusal(settleBan(ben.port, one.moneyOpen!, null, { end: false, refund: null, why: "x" }))).toMatch(NO);
          await settleBan(port, one.moneyOpen!, money, { end: true, refund: 3, why: "" });
          expect((await readMember(port, who.gus.id))!.moneyOpen).toBeNull();
          await lift(ben.port, { id: who.gus.id, admissionId: one.admission!.id }, "We talked.");
          const after = (await readMember(port, who.gus.id))!;
          expect(after.admission!.state).toBe("active");
          expect(after.decided.map((d) => d.state)).toEqual(["lifted", "banned"]);
        });
      });

      describe("messages", () => {
        it("the team writes, the member reads only their own, answers, and it opens again after it was closed", async () => {
          await at.again(who.ada!); await at.again(who.bo!);
          const { firstId, sent } = await writeTo(ben.port, [who.ada!.id, who.bo!.id], "Saturday", "Can you bring chairs?");
          expect(sent.size).toBe(2);
          // Pressed twice, nobody gets a second one.
          await writeTo(ben.port, [who.ada!.id, who.bo!.id], "Saturday", "Can you bring chairs?", sent);
          expect((await at.list(who.ada!, "threads")).map((t) => String(t["id"]))).toEqual([firstId]);
          const heard = await at.list(who.ada!, "thread_messages");
          expect(heard).toMatchObject([{ body: "Can you bring chairs?" }]);
          expect(JSON.stringify(heard)).not.toContain(ben.id);
          await setClosed(ben.port, firstId!, true);
          expect((await at.write(who.ada!, "answer_team", { thread_id: firstId, body: "Yes, four." })).status).toBe(201);
          const open = await until(async () => { const i = await readInbox(port, 25); return i.open.length > 0 ? i : undefined; }, "it to open again", 20_000, 300);
          expect(open.open).toMatchObject([{ id: firstId, last: "Yes, four." }]);
          await take(ben.port, firstId!, true);
          const whole = (await readWhole(port, firstId!))!;
          expect(whole.taken).toEqual({ id: ben.id, name: "Ben" });
          expect(whole.messages.map((m) => [m.team, m.by])).toEqual([[true, "Ben"], [false, expect.any(String)]]);
          await reply(port, whole, "Thank you!");
          expect((await readInbox(port, 25)).open).toEqual([]);
          expect((await at.list(who.ada!, "thread_messages")).map((m) => m["body"]).sort()).toEqual(["Can you bring chairs?", "Thank you!", "Yes, four."]);
        });
      });

      describe("posts", () => {
        it("in any space, with a picture, pinned, changed and taken back; the mail reaches as many as the page said", async () => {
          const talk = await spaceId("Talk");
          const n = (await countHears(ben.port, talk))!;
          expect(n).toBe((await readMembers(port)).total);
          const picture = await ben.port.upload("posts", "pictures", aPicture(), "one.png");
          const id = await writePost(ben.port, post(talk, { title: "New songs", pictures: [picture], words: ["A page of notes"], pinned: true }), true);
          expect(await titles(who.ada!)).toContain("New songs");
          const news = () => at.rows("outbox").then((all) => all.filter((m) => m["kind"] === "news"));
          await until(async () => ((await news()).length >= n ? true : undefined), "the mails about the post", 60_000, 400);
          expect((await news())).toHaveLength(n);
          const own = (await readTeamPosts(ben.port, talk, 10)).posts.find((p) => p.id === id)!;
          expect(own).toMatchObject({ mine: true, by: "Ben", pinned: true, told: true, words: ["A page of notes"] });
          await changePost(ben.port, own, { ...own, title: "New songs for May" });
          await pinPost(ben.port, id, false);
          expect(await titles(who.ada!)).toContain("New songs for May");
          // Changed, it is not told a second time.
          expect((await news())).toHaveLength(n);
          await takeBackPost(ben.port, id);
          expect(await titles(who.ada!)).not.toContain("New songs for May");
        });
        it("a colleague's words are the owner's to change, not each other's", async () => {
          const id = await writePost(port, post(await spaceId("Announcements"), { title: "From Rosa" }), false);
          expect((await readTeamPosts(ben.port, null, 10)).posts.find((p) => p.id === id)!.mine).toBe(false);
          expect(await refusal(ben.port.update("posts", id, { title: "Ben's" }))).toMatch(NO);
          expect((await readTeamPosts(port, null, 10)).posts.find((p) => p.id === id)!.mine).toBe(true);
        });
      });

      describe("events", () => {
        let one: string;
        const evening = async (more: Partial<EventDraft> = {}): Promise<EventDraft> => ({ ...newEvent(ben.port, await readPlaces(ben.port), null), title: "Open rehearsal", spaceId: await spaceId("Talk"), places: "1", ...more });
        const replyOf = async (p: Person) => (await at.rows("event_replies")).find((r) => String(r["event_id"]) === one && String(r["person_id"]) === p.id);
        it("a draft is the team's; published, one place is taken and the next person waits and gets it", async () => {
          for (const key of ["ada", "bo", "cleo"]) await at.again(who[key]!);
          one = await saveDraft(ben.port, null, await evening(), false);
          expect((await at.list(who.ada!, "events"))).toEqual([]);
          await publish(ben.port, one);
          const space = await spaceId("Talk");
          expect((await at.write(who.ada!, "event_replies", { space_id: space, event_id: one })).status).toBe(201);
          expect((await at.write(who.bo!, "event_replies", { space_id: space, event_id: one, state: "waiting" })).status).toBe(201);
          expect((await at.write(who.cleo!, "event_replies", { space_id: space, event_id: one, state: "waiting" })).status).toBe(201);
          const now = (await readEvent(ben.port, one))!;
          expect([now.free, now.coming.map((c) => c.id), now.waiting.map((c) => c.id)]).toEqual([0, [who.ada!.id], [who.bo!.id, who.cleo!.id]]);
          await saveWords(ben.port, one, { ...draftOf(now.row, port.zone()), places: "2", link: "https://meet.example.com/a" }, false);
          await givePlace(ben.port, now.waiting[0]!.replyId, true);
          await givePlace(ben.port, now.waiting[1]!.replyId, false);
          const after = (await readEvent(ben.port, one))!;
          expect([after.free, after.coming.length, after.waiting.length]).toEqual([0, 2, 0]);
          await until(async () => ((await at.rows("outbox")).some((m) => m["kind"] === "event_place" && String(m["person_id"]) === who.bo!.id) ? true : undefined), "the mail about the place", 60_000, 400);
        });
        it("moved, those who come hear of it; cancelled too; a draft is thrown away", async () => {
          const heard = async (kind: string) => (await at.rows("outbox")).filter((m) => m["kind"] === kind).map((m) => String(m["person_id"])).sort();
          const now = (await readEvent(port, one))!;
          await moveEvent(ben.port, one, { ...draftOf(now.row, port.zone()), from: "19:00", until: "20:30" }, "The hall is taken.");
          const both = [who.ada!.id, who.bo!.id].sort();
          await until(async () => ((await heard("event_moved")).length >= 2 ? true : undefined), "the mails about the move", 60_000, 400);
          expect(await heard("event_moved")).toEqual(both);
          const second = await saveDraft(port, null, await evening({ title: "Second" }), true);
          await dropDraft(ben.port, second);
          expect(await refusal(dropDraft(ben.port, one))).not.toBe("nothing refused");
          await cancelEvent(ben.port, one, "Rosa is ill.");
          await until(async () => ((await heard("event_cancelled")).length >= 2 ? true : undefined), "the mails about the end", 60_000, 400);
          expect((await replyOf(who.cleo!))!["state"]).toBe("not_coming");
          expect((await readEvents(port, 20)).ahead.map((e) => e.standing)).toEqual(["cancelled"]);
        });
      });

      describe("the library", () => {
        it("a collection, a link and a file, first as drafts; those who were there hear of the recording", async () => {
          const home = homeOf(await readPlaces(ben.port));
          const shelf = await saveShelf(ben.port, null, { title: "Sheets", about: "", spaceId: home, active: true }, 1);
          const at1 = { id: shelf, spaceId: home, last: 0 };
          const link = await saveItem(ben.port, null, at1, { ...newItem("link", null), title: "A song", link: "https://example.com/song" });
          expect(await at.list(who.ada!, "library_items")).toEqual([]);
          const pdf = await ben.port.upload("library_items", "file", new Blob(["%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"], { type: "application/pdf" }), "sheet.pdf");
          const file = await saveItem(ben.port, null, { ...at1, last: 1 }, { ...newItem("file", null), title: "The sheet", file: pdf }, true);
          await publishItems(ben.port, [link]);
          expect((await at.list(who.ada!, "library_items")).map((i) => i["title"]).sort()).toEqual(["A song", "The sheet"]);
          const now = (await readLibrary(ben.port)).shelves[0]!;
          await moveTo(ben.port, "library_items", now.items, file, -1);
          expect((await readLibrary(ben.port)).shelves[0]!.items.map((i) => i.id)).toEqual([file, link]);
          const row = now.items.find((i) => i.id === link)!.row;
          await saveItem(ben.port, row, at1, { ...itemDraft(row, port.zone()), title: "Another song" });
          await dropItem(ben.port, file);
          await dropItem(ben.port, link);
          await dropShelf(ben.port, shelf);
          expect((await readLibrary(port)).shelves).toEqual([]);
        });
        it("an event that is over keeps its words, and its recording is told to those who said yes", async () => {
          const space = await spaceId("Talk");
          const first = await saveDraft(ben.port, null, { ...newEvent(ben.port, await readPlaces(ben.port), null), title: "Listening", spaceId: space }, false);
          await publish(ben.port, first);
          expect((await at.write(who.ada!, "event_replies", { space_id: space, event_id: first })).status).toBe(201);
          await at.later(at.now() + 8 * DAY);
          port = at.owner.port = await at.portOf(at.owner.caller);
          await saveAfter(port, first, { title: "Listening", body: "We heard four songs." });
          const event = (await readEvent(port, first))!;
          expect(event.standing).toBe("over");
          const shelf = await saveShelf(port, null, { title: "Recordings", about: "", spaceId: space, active: true }, 1);
          await saveItem(port, null, { id: shelf, spaceId: space, last: 0 }, { ...newItem("film_link", event.row), filmLink: "https://vimeo.com/76979871" }, true);
          await until(async () => ((await at.rows("outbox")).some((m) => m["kind"] === "recording" && String(m["person_id"]) === who.ada!.id) ? true : undefined), "the mail about the recording", 60_000, 400);
          expect((await readEvent(port, first))!.recorded).toBe(true);
        });
      });

      describe("bringing people along", () => {
        const file = () => `Name;Mail\nIda;ida.${engine}@community-members.dev\nJon;jon.${engine}@community-members.dev\nIda again;IDA.${engine}@community-members.dev\nNo;none\nAda;${who.ada!.email}\n`;
        const looked = async () => { const sheet = parseList(file()); return tryOut(port, lookAt(sheet, guess(sheet))); };
        it("a try-out writes nothing; sent, each gets one mail and nobody is a member by it; the same list again sends none", async () => {
          const people = (await at.rows("people")).length;
          const first = await looked();
          expect(first.ready.map((r) => r.name)).toEqual(["Ida", "Jon"]);
          expect(first.faults.map((f) => f.fault.is)).toEqual(["twice", "none", "member"]);
          expect(await at.rows("invite_list")).toEqual([]);
          await sendInvitations(port, first.ready, { label: "Old choir", levelId: null, basis: "member_before" }, NOTHING_SENT(), () => undefined);
          for (const name of ["ida", "jon"]) await until(async () => ((await invitedMails(`${name}.${engine}@community-members.dev`)) > 0 ? true : undefined), `the invitation for ${name}`, 60_000, 400);
          expect(await at.rows("people")).toHaveLength(people);
          expect((await looked()).ready).toEqual([]);
          const { batches } = await readBatches(port, 10);
          expect(batches).toMatchObject([{ label: "Old choir", total: 2, ready: 0, works: true, joined: 0 }]);
          const { people: names } = await readInvited(port, batches[0]!.id, 50);
          expect(names.map((p) => p.state)).toEqual(["sent", "sent"]);
          await forgetInvited(port, names[1]!.id);
          expect((await looked()).ready.map((r) => r.name)).toEqual(["Jon"]);
        });
        it("with the invitation somebody comes in at once; ended, it lets nobody in", async () => {
          const { batches } = await readBatches(port, 10);
          const invitation = (await port.rows("invitations")).find((i) => String(i["id"]) === batches[0]!.id)!;
          const hal = await at.account("hal");
          expect(await join(hal.port, hal.id, form({ name: "Hal", code: String(invitation["code"]) }), "approval", 500)).toBe("in");
          await endInvitation(port, batches[0]!.id);
          const kim = await at.account("kim");
          expect(await join(kim.port, kim.id, form({ name: "Kim", code: String(invitation["code"]) }), "approval", 500)).not.toBe("in");
        });
        it("a member's sign-in opens nothing of all this", async () => {
          await at.again(who.ada!);
          for (const table of ["admissions", "people", "invite_list", "invitations", "threads", "thread_messages", "events", "library_items", "posts", "decisions", "memberships"]) expect((await at.ask(who.ada!, "GET", at.url(table))).status, table).toBeGreaterThanOrEqual(400);
        });
      });
    });
});
