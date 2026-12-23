/**
 * RUNNING THE COMMUNITY on a real Adminium, through the same functions the team's pages call, beginning with nothing in it.
 * What it holds: the pages alone lead to a community a first member can join; what the page says about who sees a space is what
 * the doors do, before and after each change; nobody who bought a level is changed in silence; and the team does no more than it may.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { firstRun } from "../data/core/first-run.ts";
import { join } from "../data/join/joining.ts";
import { readShop } from "../data/join/offer.ts";
import { reasonOf } from "../data/join/paying.ts";
import { changeOf, firstNoticeDay, forkLevel, levelDraftOf, makeLevel, mayDoNow, movePrices, NEW_LEVEL, priceStep, readLevels, saveLevel, sendNotice, takeOff } from "../data/run/levels.ts";
import { markRead, moveToLevels, publishRules, readJoining, readRules, saveQuestionRow, saveSettings } from "../data/run/settings.ts";
import { draftOf, makeSpace, NEW_SPACE, putOnList, readSpaces, saveSpace, setOpen, takeOffList, type SpaceDraft } from "../data/run/spaces.ts";
import { endInvitation, makeInvitation, readStart, saveCard, saveQuestion, saveWelcome, saveWho } from "../data/run/start.ts";
import { findPeople } from "../data/run/crowd.ts";
import { countHears } from "../data/run/hears.ts";
import { answer, nothingWaits, readOut, readOwners, readPost, readToday, settleOut } from "../data/run/today.ts";
import { mayAnswer, mayPost, sees } from "../data/run/who.ts";
import type { TeamPort } from "../staff/port.ts";
import { KEY } from "../manifest/build.ts";
import { ENGINES, ok, until } from "../testing/contract-harness.ts";
import { communityOn, DAY, refusal, why, type Person, type Staff } from "../testing/community.ts";

const FIRST = { hello: "Hello", helloAbout: "Say who you are.", talk: "Talk", talkAbout: "", news: "Announcements", newsAbout: "", members: "Members" };
const WORDS = { newsName: "Announcements", talkName: "Talk" };
type Key = "visitor" | "waiting" | "refused" | "free" | "paying" | "dearer" | "listed" | "helper" | "paused" | "ended" | "banned";

describe.skipIf(why !== null)(`running the community${why === null ? "" : `, skipped: ${why}`}`, () => {
  for (const [engine, available] of ENGINES)
    describe.skipIf(!available)(`on ${engine}`, () => {
      const at = communityOn(engine, "run");
      let port: TeamPort;
      let ben: Staff;
      const who = {} as Record<Key, Person>;
      const spaceNow = async (name: string) => (await readSpaces(port)).spaces.find((s) => s.name === name)!;
      const levelNow = async (name: string) => (await readLevels(port)).levels.find((l) => l.name === name && l.onShop)!;
      const change = async (name: string, more: Partial<SpaceDraft>) => { const s = await spaceNow(name); await saveSpace(port, s, { ...draftOf(s), ...more }); };
      const settings = async () => (await port.rows("settings"))[0]!;
      const consent = async (priceConsent: "on" | "off") => {
        const { settings: own } = ok(await at.owner.caller.get<{ data: { tables: { settings: { id: string; version: number; appKey: string } }[] } }>("/api/v1/payments/memberships")).data.tables.find((t) => t.settings.appKey === KEY)!;
        ok(await at.owner.caller.patch("/api/v1/payments/memberships/settings", { id: own.id, version: own.version, change: { priceConsent } }));
      };
      /** What the page says of each person, against what the doors show them. */
      const agree = async () => {
        const { spaces, crowd: { known: people } } = await readSpaces(port);
        const says: Record<string, string[]> = {};
        const doors: Record<string, string[]> = {};
        for (const [key, person] of Object.entries(who)) {
          const one = people.find((p) => p.id === person.id);
          says[key] = spaces.filter((s) => one !== undefined && sees(one, s.rules)).map((s) => s.name).sort();
          doors[key] = (await at.list(person, "inside")).map((r) => String(r["name"])).sort();
        }
        expect(doors).toEqual(says);
        return says;
      };
      /** The same for what each may write there: tried, and not only read. */
      const writesAgree = async (name: string) => {
        const { spaces, crowd: { known: people } } = await readSpaces(port);
        const space = spaces.find((s) => s.name === name)!;
        const post = await port.create("posts", { space_id: space.id, by_team: true, team_id: (await port.rows("team"))[0]!["id"], title: "To answer", kind: "post" });
        const says: Record<string, boolean[]> = {};
        const doors: Record<string, boolean[]> = {};
        for (const [key, person] of Object.entries(who)) {
          const one = people.find((p) => p.id === person.id);
          says[key] = [one !== undefined && mayPost(one, space.rules), one !== undefined && mayAnswer(one, space.rules)];
          const wrote = await at.write(person, "write_post", { space_id: space.id, kind: "post", title: `By ${key}`, body: "Words" });
          const answered = await at.write(person, "write_answer", { space_id: space.id, post_id: post["id"], body: `By ${key}` });
          doors[key] = [wrote.status === 201, answered.status === 201];
        }
        expect(doors, name).toEqual(says);
        return says;
      };

      beforeAll(async () => {
        port = at.owner.port;
        // The harness fills in what a test usually needs. Here the community begins as it comes: with nothing.
        // House rules that were in force are never deleted: put away, nobody reads them.
        for (const row of await port.rows("house_rules")) await port.update("house_rules", String(row["id"]), { state: "replaced" });
        for (const row of await port.rows("settings")) ok(await at.owner.caller.send("DELETE", `${at.url("settings")}/${String(row["id"])}`));
      }, 300_000);

      describe("from nothing", () => {
        it("the owner's first visit makes four spaces, and the start list says what is missing", async () => {
          expect(await port.rows("settings")).toEqual([]);
          await firstRun(port, FIRST);
          await firstRun(port, FIRST);
          expect((await readSpaces(port)).spaces.map((s) => s.name)).toEqual(["Hello", "Talk", "Announcements", "Members"]);
          const start = await readStart(port);
          expect(start.done).toEqual({ reach: true, who: false, welcome: false, question: false, law: false, invite: false });
          expect(start.reach).toEqual({ open: true, address: expect.stringMatching(/^https?:/), mails: true });
          expect(await readOwners(port)).toMatchObject({ nobody: true, left: 5 });
          expect(nothingWaits(await readToday(port))).toBe(true);
        });
        it("a name, a word, a question and a link: and a first member comes in, reads and answers", async () => {
          await saveWho(port, await readStart(port), { community: "The Tuesday Choir", name: "Rosa", about: "I conduct." });
          await saveWelcome(port, await readStart(port), { title: "Welcome", body: "Good that you are here." }, WORDS);
          await saveQuestion(port, await readStart(port), { title: "Which song do you know by heart?", body: "" }, WORDS);
          const code = String((await makeInvitation(port, { label: "The first ones", levelId: null, most: "", endsOn: "" }))["code"]);
          expect(code.length).toBeGreaterThan(5);
          const start = await readStart(port);
          expect(start.done).toMatchObject({ who: true, welcome: true, question: true, invite: false });
          expect(start.card).toMatchObject({ name: "Rosa", userId: at.owner.port.me().id });
          // Only with a link, as somebody would begin who wants to know who comes.
          await saveSettings(port, await settings(), { joining: "invitation" });

          who.free = await at.account("free");
          const form = { name: "Tomas", answers: {}, rulesVersion: 0, levelId: null, weekly: null };
          expect(await join(who.free.port, who.free.id, { ...form, code: "NOTACODE" }, "invitation", 500)).toBe("code");
          expect(await join(who.free.port, who.free.id, { ...form, code }, "invitation", 500)).toBe("in");
          const feed = await at.list(who.free, "feed");
          expect(feed.map((p) => p["title"]).sort()).toEqual(["Welcome", "Which song do you know by heart?"]);
          const question = feed.find((p) => p["title"] !== "Welcome")!;
          expect((await at.write(who.free, "write_answer", { space_id: question["space_id"], post_id: question["id"], body: "All of them." })).status).toBe(201);

          const after = await until(async () => { const s = await readStart(port); return s.invitation!.used > 0 ? s : undefined; }, "the link to count", 30_000, 300);
          expect(after.people).toMatchObject([{ name: "Tomas", wrote: "answer" }]);
          expect(after.done.invite).toBe(true);
          // Switched off, the link lets nobody in.
          await endInvitation(port, after.invitation!.id);
          const late = await at.account("late");
          expect(await join(late.port, late.id, { ...form, name: "Late", code }, "invitation", 500)).toBe("code");
        });
        it("a level with a price: a draft first, on the offer page when it says so, with the copy a buyer keeps", async () => {
          await saveSettings(port, await settings(), { joining: "open", country: "DE", legal_name: "Rosa Example", address: "1 Example Street", email: "hello@example.com" });
          const talk = await makeSpace(port, { ...NEW_SPACE, name: "Rehearsal room" }, true, 4);
          await makeLevel(port, await readLevels(port), { ...NEW_LEVEL, name: "Friends", about: "All recordings", price: "5,50", spaces: [talk] });
          const visitor = who.visitor = await at.visitor("visitor", true);
          expect((await readShop(visitor.port)).levels).toEqual([]);
          const draft = (await readLevels(port)).levels[0]!;
          expect(draft).toMatchObject({ name: "Friends", price: 5.5, onShop: false, active: true, spaces: [talk], offerId: expect.any(String) });
          await saveLevel(port, await readLevels(port), draft, { ...levelDraftOf(draft), onShop: true });
          expect((await readShop(visitor.port)).levels).toMatchObject([{ name: "Friends", price: 5.5 }]);
          await makeLevel(port, await readLevels(port), { ...NEW_LEVEL, name: "Patrons", price: "49", onShop: true });
        });
      });

      describe("who can see this", () => {
        it("says for everybody what the doors do", async () => {
          const [friends, patrons] = [await levelNow("Friends"), await levelNow("Patrons")].map((l) => ({ id: l.id }));
          await change("Rehearsal room", { access: "levels", levels: [friends!.id] });
          await makeSpace(port, { ...NEW_SPACE, name: "Board", access: "levels", levels: [patrons!.id] }, true, 5);
          const list = await makeSpace(port, { ...NEW_SPACE, name: "Tour crew", access: "invited" }, true, 6);
          await makeSpace(port, { ...NEW_SPACE, name: "Not yet" }, false, 7);
          for (const key of ["paying", "paused", "ended", "banned"] as const) who[key] = await at.member(key, friends);
          who.dearer = await at.member("dearer", patrons);
          who.listed = await at.member("listed");
          who.helper = await at.member("helper");
          await putOnList(port, list, who.listed.id, "member");
          await putOnList(port, list, who.helper.id, "helper");
          await at.decide(who.paused, "paused", { days: 7 });
          await at.decide(who.banned, "banned", { money: "keep" });
          const own = (await at.rows("memberships")).find((m) => String(m["person_id"]) === who.ended.id)!;
          await port.act((await port.money(String(own["id"])))!.id, { action: "cancel-now", refund: null } as never);
          // Two at the door: nobody pays before the yes, so nothing is on sale while they are asked.
          const onSale = (await readLevels(port)).levels.filter((l) => l.onShop);
          for (const l of onSale) await port.update("levels", l.id, { on_shop: false });
          await saveSettings(port, await settings(), { joining: "approval" });
          for (const key of ["waiting", "refused"] as const) { who[key] = await at.account(key); await at.asks(who[key], { rules_version: 0 }); }
          await at.set("admissions", (await at.admissionOf(who.refused))["id"], { state: "refused" });
          await saveSettings(port, await settings(), { joining: "open" });
          for (const l of onSale) await port.update("levels", l.id, { on_shop: true });

          const says = await agree();
          const all = ["Announcements", "Hello", "Members", "Talk"];
          expect(says).toEqual({
            visitor: [], waiting: [], refused: [], banned: [], free: all, ended: all, dearer: ["Announcements", "Board", "Hello", "Members", "Talk"],
            paying: ["Announcements", "Hello", "Members", "Rehearsal room", "Talk"], paused: ["Announcements", "Hello", "Members", "Rehearsal room", "Talk"],
            listed: [...all, "Tour crew"], helper: [...all, "Tour crew"],
          });
        });
        it("and how many hear of something new in each", async () => {
          const { spaces, crowd } = await readSpaces(port);
          const wants = new Set((await at.rows("admissions")).filter((a) => a["announce_mails"] === true || a["announce_mails"] === 1).map((a) => String(a["person_id"])));
          await saveSettings(port, await settings(), { mails_on: true });
          for (const s of spaces) expect(await countHears(port, s.id), s.name).toBe(crowd.known.filter((p) => sees(p, s.rules) && wants.has(p.id)).length);
          expect(crowd.n).toBe(crowd.known.length);
          const found = await findPeople(port, crowd.known.find((p) => p.id === who.helper.id)!.name!.slice(0, 4).toUpperCase());
          expect(found.people.map((p) => p.id)).toContain(who.helper.id);
        });
        it("whoever is not in and has a level is on Today, until that is ended, or left as it is with a reason", async () => {
          const settling = async () => { const { settle } = await readToday(port); if (!settle.ok) throw new Error("not read"); return settle.value; };
          const find = async (p: Person) => (await settling()).out.find((o) => o.personId === p.id);
          expect(await find(who.banned)).toMatchObject({ by: "banned", renews: true, level: "Friends", next: 5.5 });
          expect((await settling()).out.some((o) => o.personId === who.paying.id || o.personId === who.paused.id)).toBe(false);
          // Whoever never asked to come in is sold nothing. Somebody who pays, and is banned then, is the case.
          const never = await at.account("never", true);
          expect(reasonOf(await at.buys(never, { id: (await levelNow("Friends")).id }).catch((error: unknown) => error))).toBe("not-admitted");
          const early = await at.member("early", { id: (await levelNow("Friends")).id });
          await at.decide(early, "banned", { money: "keep" });
          const one = await until(() => find(early), "them to be listed", 60_000, 500);
          expect(one).toMatchObject({ renews: true, level: "Friends" });
          expect(one.by).toBe("banned");
          await settleOut(port, one, await readOut(port, one.membershipId), "stop", "");
          await until(async () => ((await find(early))?.renews === false ? true : undefined), "the renewal to stop", 60_000, 500);
          await settleOut(port, one, null, "leave", "Agreed on the phone.");
          expect(await find(early)).toBeUndefined();
          expect((await at.rows("memberships")).find((m) => String(m["id"]) === one.membershipId)).toMatchObject({ let_run: "ending", let_run_reason: "Agreed on the phone.", let_run_at: expect.anything() });
          // Somebody of the team starts it again: then it is a matter for the owner again.
          await port.act((await port.money(one.membershipId))!.id, { action: "undo-cancel" });
          await until(async () => ((await find(early))?.renews === true ? true : undefined), "them to be listed again", 60_000, 500);
          await settleOut(port, one, await readOut(port, one.membershipId), "refund", "");
          await until(async () => ((await find(early)) === undefined ? true : undefined), "the end", 60_000, 500);
        });
        it("and for what they may write", async () => {
          expect(await writesAgree("Rehearsal room")).toMatchObject({ paying: [true, true], paused: [false, false], dearer: [false, false], free: [false, false] });
          expect(await writesAgree("Announcements")).toMatchObject({ paying: [false, true], paused: [false, false] });
          expect(await writesAgree("Tour crew")).toMatchObject({ helper: [true, true], listed: [true, true], paying: [false, false] });
        });
        it("narrower: whoever is left out sees neither the space nor what is in it", async () => {
          expect((await at.list(who.free, "feed")).some((p) => p["title"] === "Which song do you know by heart?")).toBe(true);
          await change("Hello", { access: "levels", levels: [(await levelNow("Friends")).id, (await levelNow("Patrons")).id] });
          await change("Talk", { access: "levels", levels: [(await levelNow("Friends")).id, (await levelNow("Patrons")).id] });
          const says = await agree();
          expect(says.free).toEqual(["Announcements", "Members"]);
          expect(says.paying).toContain("Hello");
          expect((await at.list(who.free, "feed")).some((p) => p["title"] === "Which song do you know by heart?")).toBe(false);
        });
        it("wider: they find it again, with what was written before", async () => {
          await change("Hello", { access: "all", levels: [] });
          await change("Talk", { access: "all", levels: [] });
          expect((await agree()).free).toEqual(["Announcements", "Hello", "Members", "Talk"]);
          expect((await at.list(who.free, "feed")).some((p) => p["title"] === "Which song do you know by heart?")).toBe(true);
        });
        it("off the list, on it again, closed and opened, read only", async () => {
          const crew = await spaceNow("Tour crew");
          await takeOffList(port, crew.list.find((l) => l.person.id === who.listed.id)!.rowId);
          expect((await agree()).listed).not.toContain("Tour crew");
          await putOnList(port, crew.id, who.listed.id, "member");
          await setOpen(port, crew.id, false);
          expect((await agree()).helper).not.toContain("Tour crew");
          await setOpen(port, crew.id, true);
          await change("Tour crew", { posts: false, answers: false });
          expect((await agree()).listed).toContain("Tour crew");
          expect(await writesAgree("Tour crew")).toMatchObject({ helper: [false, false], listed: [false, false] });
        });
        it("free joining off: the spaces for everybody go to the levels, and the members' own stays", async () => {
          const now = await readJoining(port);
          const levels = [(await levelNow("Friends")).id, (await levelNow("Patrons")).id];
          await moveToLevels(port, now, now.spacesForAll.map((s) => s.id), levels);
          const says = await agree();
          expect(says.free).toEqual(["Members"]);
          expect(says.paying).toEqual(["Announcements", "Hello", "Members", "Rehearsal room", "Talk"]);
        });
      });

      describe("levels and prices", () => {
        const paid = async () => { const own = (await at.rows("memberships")).find((m) => String(m["person_id"]) === who.paying.id)!; return (await port.money(String(own["id"])))!; };
        it("a dearer price is for new people; whoever is there is asked, and pays the old one until they say yes", async () => {
          await consent("on");
          const before = await levelNow("Friends");
          expect(changeOf(before, { ...levelDraftOf(before), price: "7" })).toMatchObject({ kind: "words", price: { from: 5.5, to: 7 } });
          await saveLevel(port, await readLevels(port), before, { ...levelDraftOf(before), price: "7" });
          const after = await levelNow("Friends");
          expect(after.offerId).not.toBe(before.offerId);
          expect((await readShop(who.visitor.port)).levels.find((l) => l.name === "Friends")!.price).toBe(7);
          expect(after.members.find((m) => m.personId === who.paying.id)!.bought).toBe(5.5);
          expect((await paid()).priceOffer).toBeNull();
          const step = await priceStep(port, after, await settings());
          expect(step.step).toBe("ask");
          expect((await movePrices(port, step.ids)).asked).toBe(step.ids.length);
          expect((await paid()).priceOffer).toEqual({ amount: 7, accepted: false });
          expect(await priceStep(port, after, await settings())).toMatchObject({ step: "none", open: step.ids.length });
        });
        it("in Germany, without asking for a yes, no dearer price is moved", async () => {
          await consent("off");
          const l = await levelNow("Friends");
          await saveLevel(port, await readLevels(port), l, { ...levelDraftOf(l), price: "8" });
          expect((await priceStep(port, await levelNow("Friends"), await settings())).step).toBe("switch");
          await consent("on");
        });
        it("less for new people only: a second level beside it, and whoever has the first keeps every space", async () => {
          const old = await levelNow("Friends");
          const room = (await spaceNow("Rehearsal room")).id;
          const d = { ...levelDraftOf(old), spaces: old.spaces.filter((s) => s !== room) };
          expect(changeOf(old, d)).toMatchObject({ kind: "rules", loses: [room] });
          await forkLevel(port, await readLevels(port), old, d);
          const says = await agree();
          expect(says.paying).toContain("Rehearsal room");
          expect((await readShop(who.visitor.port)).levels.filter((l) => l.name === "Friends")).toHaveLength(1);
          expect((await levelNow("Friends")).id).not.toBe(old.id);
        });
        it("less for everybody: told at least thirty days before, and made on its day", async () => {
          const old = (await readLevels(port)).levels.find((l) => l.members.some((m) => m.personId === who.paying.id))!;
          const room = (await spaceNow("Rehearsal room")).id;
          const from = firstNoticeDay(port);
          await sendNotice(port, { title: "The room closes", body: "Friends no longer opens the rehearsal room.", from, worse: true, levels: [old.id] });
          await until(async () => (await at.told(who.paying, "change")) === 1 || undefined, "the letter about the change", 120_000, 500);
          expect(await at.told(who.dearer, "change")).toBe(0);
          expect(await at.told(who.free, "change")).toBe(0);
          expect(mayDoNow(await readLevels(port), old.id)).toBe(false);
          expect((await at.list(who.paying, "inside")).some((s) => s["name"] === "Rehearsal room")).toBe(true);
          await at.later(at.now() + 31 * DAY);
          ok(await at.owner.caller.put("/api/v1/payments/rehearsal", { on: true }));
          // Signed in again a month later, the page is a new one.
          port = await at.portOf(at.owner.caller);
          const now = await readLevels(port);
          expect(mayDoNow(now, old.id)).toBe(true);
          const line = now.levels.find((l) => l.id === old.id)!;
          await saveLevel(port, now, line, { ...levelDraftOf(line), spaces: line.spaces.filter((s) => s !== room) });
          expect((await readLevels(port)).notices.some((n) => n.due)).toBe(false);
          await at.again(who.paying);
          const sees = (await at.list(who.paying, "inside")).map((s) => s["name"]);
          expect(sees).toContain("Hello");
          expect(sees).not.toContain("Rehearsal room");
        });
        it("off the offer page: nobody new buys it, and whoever has it keeps it", async () => {
          const l = await levelNow("Patrons");
          await takeOff(port, l.id);
          expect((await readShop(who.visitor.port)).levels.map((x) => x.name)).toEqual(["Friends"]);
          await at.again(who.dearer);
          expect((await at.list(who.dearer, "inside")).some((s) => s["name"] === "Board")).toBe(true);
          expect((await readLevels(port)).levels.find((x) => x.id === l.id)).toMatchObject({ onShop: false, active: true, members: [{ personId: who.dearer.id }] });
        });
      });

      describe("the settings and today", () => {
        it("house rules take the place of the old ones, and everybody who is in is told", async () => {
          await publishRules(port, await readRules(port), "Be kind.", "Written down for the first time.");
          await publishRules(port, await readRules(port), "Be kind. No advertising.", "No advertising.");
          const rules = await readRules(port);
          expect(rules.current).toMatchObject({ version: 3, body: "Be kind. No advertising." });
          expect((await port.rows("house_rules")).map((r) => r["state"]).sort()).toEqual(["current", "replaced", "replaced"]);
          await until(async () => (await at.told(who.free, "house_rules")) >= 1 || undefined, "the letter about the rules", 120_000, 500);
        });
        it("a question at the door and a word that was read once are kept", async () => {
          await saveQuestionRow(port, { id: null, question: "What do you sing?", required: false, active: true });
          expect((await readJoining(port)).questions).toMatchObject([{ question: "What do you sing?", required: false, active: true }]);
          await markRead(port, await settings(), "teaching");
          expect((await settings())["warned_teaching_at"]).not.toBeNull();
        });
        it("today shows what a member wrote, and an answer of the team takes it off", async () => {
          await change("Talk", { access: "all", levels: [] });
          await at.again(who.free);
          const wrote = await at.write(who.free, "write_post", { space_id: (await spaceNow("Talk")).id, kind: "question", title: "Who has the notes?", body: "For Tuesday." });
          expect(wrote.status, JSON.stringify(wrote.body)).toBe(201);
          const id = String((wrote.body.data as Record<string, unknown>)["id"]);
          const waiting = async () => { const t = await readToday(port); if (!t.waiting.ok) throw new Error("not read"); return t.waiting.value.list; };
          const post = (await waiting()).find((w) => w.id === id)!;
          expect(post).toMatchObject({ title: "Who has the notes?", space: "Talk" });
          await answer(port, post, "I have them.", (await readStart(port)).card!.id);
          expect((await waiting()).some((w) => w.id === id)).toBe(false);
          expect((await readPost(port, id))!.answers).toMatchObject([{ team: true, by: "Rosa", body: "I have them." }]);
          // Members count it. They read it itself once Adminium lists answers for them.
          expect(Number((await at.list(who.free, "feed")).find((p) => String(p["id"]) === id)!["comments"])).toBe(1);
        });
      });

      describe("somebody of the team, with their own sign-in", () => {
        beforeAll(async () => { ben = await at.hire("ben"); await saveCard(port, null, { name: "Ben", about: "" }, ben.id); }, 300_000);

        it("runs the spaces, the lists and the links, and reads every page", async () => {
          const id = await makeSpace(ben.port, { ...NEW_SPACE, name: "Ben's corner", access: "invited" }, true, 8);
          await putOnList(ben.port, id, who.free.id, "helper");
          expect((await at.list(who.free, "inside")).some((s) => s["name"] === "Ben's corner")).toBe(true);
          await endInvitation(ben.port, String((await makeInvitation(ben.port, { label: "By Ben", levelId: null, most: "3", endsOn: "" }))["id"]));
          const [today, levels, spaces] = [await readToday(ben.port), await readLevels(ben.port), await readSpaces(ben.port)];
          expect((["decide", "settle", "waiting", "asking", "messages", "quiet", "week"] as const).map((k) => [k, today[k]] as const).filter(([, p]) => !p.ok).map(([k]) => k)).toEqual([]);
          expect(levels.levels.length).toBeGreaterThan(1);
          expect(await ben.port.reach()).toBeNull();
          expect(await readOwners(ben.port)).toBeNull();
          // Who sees what is the same answer for both of them.
          const seen = (n: Awaited<ReturnType<typeof readSpaces>>) => n.spaces.map((s) => [s.name, n.crowd.known.filter((p) => sees(p, s.rules)).map((p) => p.id).sort()]);
          expect(seen(spaces)).toEqual(seen(await readSpaces(port)));
        });
        it("changes no setting, level, price, notice or house rule, and names nobody to the team", async () => {
          const l = await levelNow("Friends");
          const space = await spaceNow("Talk");
          const row = await settings();
          const tries: Record<string, () => Promise<unknown>> = {
            settings: () => saveSettings(ben.port, row, { name: "Ben's" }),
            level: () => ben.port.update("levels", l.id, { price: "1.00" }),
            newLevel: () => ben.port.create("levels", { name: "Cheap", price: "1.00", period: "month" }),
            opens: () => ben.port.create("level_spaces", { level_id: l.id, space_id: space.id }),
            offer: () => ben.port.create("offer_copies", { level_id: l.id, name: "x", text: "x", price: "1.00", period: "month", legal_version: "1" }),
            notice: () => ben.port.create("change_notices", { title: "x", body: "x", from_on: firstNoticeDay(port) }),
            rules: () => ben.port.create("house_rules", { body: "Ben rules." }),
            card: () => ben.port.create("team", { name: "A friend", active: true }),
            letRun: async () => ben.port.update("memberships", String((await at.rows("memberships"))[0]!["id"]), { let_run: "active", let_run_reason: "x" }),
            staff: async () => { if ((await ben.port.staff()).length === 0) throw Object.assign(new Error("none"), { code: "NONE" }); },
          };
          const got: Record<string, string> = {};
          for (const [name, go] of Object.entries(tries)) got[name] = await refusal(go());
          expect(Object.entries(got).filter(([, code]) => !/FORBIDDEN|NONE|NOT_FOUND/.test(code))).toEqual([]);
          expect((await settings())["name"]).toBe("The Tuesday Choir");
          expect((await levelNow("Friends")).price).toBe(l.price);
        });
        it("and a member's sign-in opens nothing of the team's", async () => {
          for (const table of ["settings", "levels", "spaces", "space_people", "invitations", "house_rules", "change_notices"]) {
            const reply = await at.ask(who.helper, "GET", at.url(table));
            expect(reply.status, table).toBeGreaterThanOrEqual(400);
          }
        });
      });
    });
});
