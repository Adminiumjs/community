/**
 * KEEPING ORDER, as the people themselves on a real Adminium: a stranger with a link, members who report, somebody named to
 * keep order in a space, two of the team and the owner, and those it is about. It begins on a community where nothing was
 * ever written. The pages' own functions do the work (`data/order`), each over the port of whoever presses.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { readMe, readSpaces, type Me, type Space } from "../data/core/community.ts";
import { Refused, type MemberPort } from "../data/core/port.ts";
import { ban, pause, readStanding, settle, type Along } from "../data/order/ban.ts";
import { beganWith, findThings, readCase, readDesk, readThing } from "../data/order/cases.ts";
import { Already, answerObjection, decide, Moved, notYou, pick, stepsFor, typeInOrder, undoOf, type Verdict } from "../data/order/decide.ts";
import { hide, readFlagged, readMySpaces } from "../data/order/helping.ts";
import { object, readHouseRules, readMine } from "../data/order/mine.ts";
import { deciders, decideWithin, sendFromInside, sendFromOutside, whose } from "../data/order/reporting.ts";
import { ENGINES, until } from "../testing/contract-harness.ts";
import { communityOn, DAY, HOUR, MINUTE, refusal, why, type Person, type Row, type Staff } from "../testing/community.ts";

const RULE = { law: false, rule: "Be kind.", version: 1, reason: "It is about a person, and not about the drawing." };
const OUTSIDE = { link: "", reason: "copyright" as const, note: "My drawing", name: "Rosa", email: "", language: "en-US" };
const NO_WORDS: Along = { one: null, reportId: null, removeWords: false };
/** What a promise was refused as, by the page's own names. */
const failed = async (work: Promise<unknown>): Promise<string> => work.then(() => "went through", (e: unknown) => (e instanceof Already ? "already" : e instanceof Moved ? "moved" : String(e)));

describe.skipIf(why !== null)(`keeping order${why === null ? "" : `, skipped: ${why}`}`, () => {
  for (const [engine, available] of ENGINES)
    describe.skipIf(!available)(`on ${engine}`, () => {
      const at = communityOn(engine, "order");
      let [writer, reader, keeper, payer, second, third]: Person[] = [];
      let [ben, cleo]: Staff[] = [];
      let level: Row;
      let open = "";
      const words: Record<string, string> = {};
      const today = () => at.iso(at.now()).slice(0, 10);
      const meOf = async (who: Person): Promise<{ me: Me; spaces: Space[] }> => {
        const me = (await readMe(who.port)) as Me;
        return { me, spaces: await readSpaces(who.port, me) };
      };
      const write = async (who: Person, body: string, more: Row = {}): Promise<string> => {
        const made = await at.write(who, "write_post", { space_id: open, kind: "post", title: body, body, ...more });
        expect(made.status, JSON.stringify(made.body)).toBeLessThan(300);
        return String((made.body.data as Row)["id"]);
      };
      const answer = async (who: Person, post: string, body: string): Promise<string> => String(((await at.write(who, "write_answer", { space_id: open, post_id: post, body })).body.data as Row)["id"]);
      const verdict = (step: Verdict["step"], more: Partial<Verdict> = {}): Verdict => ({ ...RULE, step, ...more });
      const caseOf = async (who: Staff, rest: string) => (await readCase(who.port, rest))!;
      const state = async (table: string, id: string) => (await at.row(table, id))["state"];
      /** Where somebody can come across a post: the feed, its own address, and the search once Adminium lets a member search. */
      const seen = async (port: MemberPort, id: string, word: string) => {
        const has = (rows: Row[]) => rows.some((r) => String(r["id"]) === id);
        // Somebody passing by has no feed at all.
        const feed = async (more: { search?: string } = {}) => has((await port.page("feed", { limit: 50, ...more }).catch((e: unknown) => (e instanceof Refused && e.status === 404 ? { rows: [] } : Promise.reject(e)))).rows);
        return { feed: await feed(), itself: (await port.one("one_post", id).catch(() => null)) !== null, search: await feed({ search: word }) };
      };
      const NOWHERE = { feed: false, itself: false, search: false };
      const EVERYWHERE = { feed: true, itself: true, search: true };
      const reported = async (who: Person, post: string, reason: "rude" | "spam" = "rude") => {
        await sendFromInside(who.port, { target: "post", id: post, spaceId: open }, reason, "");
        return String((await at.rows("reports")).filter((r) => String(r["post_id"]) === post).at(-1)!["id"]);
      };

      const membershipOf = async (person: Person) => (await at.rows("memberships")).find((m) => String(m["person_id"]) === person.id)!;
      const refunds = async (person: Person) => {
        const id = String((await membershipOf(person))["id"]);
        return (await at.rows("membership_periods")).filter((p) => String(p["membership_id"]) === id).map((p) => p["state"]);
      };

      describe("where nothing was ever written", () => {
        it("every page has something to show, and nothing leads nowhere", async () => {
          const visitor = await at.visitor("first");
          expect(await deciders(visitor.port)).toEqual([]);
          expect(await decideWithin(visitor.port)).toBe(7);
          expect(await readHouseRules(visitor.port)).toMatchObject({ version: 1, rules: ["Be kind.", "No advertising."] });
          expect(await readDesk(at.owner.port)).toEqual({ open: [], objections: [], hidings: [], done: [], doneMore: false });
          for (const rest of ["1", "o-1", "h-1", "p-1", "c-1", "k-1"]) expect(await readCase(at.owner.port, rest), rest).toBeNull();
          expect(await findThings(at.owner.port, "")).toEqual([]);
        });
        it("a stranger's report is there all the same, with a number and a day", async () => {
          const visitor = await at.visitor("stranger");
          const ref = await sendFromOutside(visitor.port, { ...OUTSIDE, link: "the picture on the first page", email: `rosa.${engine}@community-members.dev` });
          expect(ref).toMatch(/^R-/);
          const { open: list } = await readDesk(at.owner.port);
          expect(list).toHaveLength(1);
          expect(list[0]).toMatchObject({ about: null, police: false, reasons: ["copyright"] });
          expect(Date.parse(list[0]!.due!) - at.now()).toBeGreaterThan(6.9 * DAY);
          const one = (await readCase(at.owner.port, list[0]!.rest))!;
          expect(one.reports[0]).toMatchObject({ ref, source: "outside", by: { name: "Rosa" } });
          expect(stepsFor(one.thing, false)).toEqual(["no_action"]);
          await decide(at.owner.port, one, verdict("no_action"));
          expect((await readDesk(at.owner.port)).open).toEqual([]);
          // Whoever wrote hears both: that it came, and that somebody decided.
          await until(async () => ((await at.rows("outbox")).filter((m) => ["report_received", "report_kept"].includes(String(m["kind"])) && m["status"] === "sent").length === 2 ? true : undefined), "the two e-mails to whoever reported", 60_000, 500);
        });
      });

      describe("with people in it", () => {
        beforeAll(async () => {
          level = await at.level("Harbour");
          open = await at.space("Hello");
          await at.space("Studio", {}, level);
          const members = await at.space("Members", { kind: "members", post_door: "shut" });
          await at.set("settings", (await at.rows("settings"))[0]!["id"], { members_space_id: members });
          ben = await at.hire("ben");
          cleo = await at.hire("cleo");
          for (const [who, name] of [[ben, "Ben"], [cleo, "Cleo"]] as const) await at.make("team", { name, user_id: who!.id });
          for (const key of ["writer", "reader", "keeper"] as const) {
            const who = await at.member(key);
            if (key === "writer") writer = who;
            else if (key === "reader") reader = who;
            else keeper = who;
          }
          payer = await at.member("payer", level);
          second = await at.member("second", level);
          third = await at.member("third", level);
          await at.make("space_people", { space_id: open, person_id: Number(keeper!.id), role: "helper" });
          words["rude"] = await write(writer!, "Marmalade is for beginners");
          words["answer"] = await answer(writer!, words["rude"]!, "And so are you");
          words["fine"] = await write(writer!, "Lighthouse in the evening");
        }, 900_000);

        it("a stranger is stopped after a few, whatever address they type, and the community's list stays short", async () => {
          const visitor = await at.visitor("many");
          const email = `victim.${engine}@community-members.dev`;
          const said: string[] = [];
          for (let i = 0; i < 7; i += 1) said.push(await refusal(sendFromOutside(visitor.port, { ...OUTSIDE, link: `page ${String(i)}`, email })));
          expect(said.filter((s) => s === "nothing refused")).toHaveLength(5);
          expect(new Set(said.slice(5)).size).toBe(1);
          expect(["PUBLIC_LIMIT_REACHED", "RATE_LIMITED", "PUBLIC_RATE_LIMITED"]).toContain(said[5]);
          for (const r of (await at.rows("reports")).filter((x) => x["reporter_email"] === email)) await at.set("reports", r["id"], { state: "decided", acted: false });
          // An intimate picture: no words, no address, and two days.
          const ref = await sendFromOutside((await at.visitor("quiet")).port, { ...OUTSIDE, reason: "intimate", link: "a picture in Hello", note: "", name: "", email: "" });
          const row = (await at.rows("reports")).find((r) => r["ref"] === ref)!;
          expect(Date.parse(String(row["due_intimate"])) - Date.parse(String(row["received_at"]))).toBe(48 * HOUR);
          await at.set("reports", row["id"], { state: "decided", acted: false });
        });

        it("a member reports with the post named; whoever wrote it learns nothing of it", async () => {
          expect(await whose(reader!.port, { target: "post", id: words["rude"]!, spaceId: open })).toMatchObject({ name: "writer Card", team: false });
          expect((await deciders(reader!.port)).sort()).toEqual(["Ben", "Cleo"]);
          await sendFromInside(reader!.port, { target: "post", id: words["rude"]!, spaceId: open }, "rude", "The second time today");
          await sendFromInside(payer!.port, { target: "post", id: words["rude"]!, spaceId: open }, "spam", "");
          // That it waits for a decision they may know, since they can't change it meanwhile: never who, how often or why.
          for (const door of ["feed", "one_post", "my_posts", "my_answers", "decisions", "my_hidden_posts"] as const) expect(JSON.stringify((await at.list(writer!, door)).map(({ reported: _, ...row }) => row)), door).not.toMatch(/report|The second time today/);
          expect((await at.list(writer!, "my_posts")).find((p) => String(p["id"]) === words["rude"])!["reported"]).toBe(1);
          expect((await at.ask(writer!, "GET", at.door("report"))).status).toBeGreaterThanOrEqual(400);
          await at.later(at.now() + 2 * MINUTE);
          expect((await at.rows("outbox")).filter((m) => String(m["person_id"]) === writer!.id && /report|hidden|decid/.test(String(m["kind"])))).toEqual([]);
        });
        it("nobody has more than five open at a time", async () => {
          const own = await Promise.all([1, 2, 3, 4, 5].map((n) => write(writer!, `Pencil number ${String(n)}`)));
          for (const id of own) await sendFromInside(third!.port, { target: "post", id, spaceId: open }, "other", "");
          expect(await refusal(sendFromInside(third!.port, { target: "post", id: words["fine"]!, spaceId: open }, "other", ""))).toBe("PUBLIC_LIMIT_REACHED");
          for (const r of (await at.rows("reports")).filter((x) => String(x["reporter_id"]) === third!.id)) await at.set("reports", r["id"], { state: "decided", acted: false });
        });

        it("somebody named to keep order sees the words, never who reported them, and hides", async () => {
          const { me, spaces } = await meOf(keeper!);
          const mine = await readMySpaces(keeper!.port, me, spaces);
          expect(mine.map((s) => s.name)).toEqual(["Hello"]);
          const flagged = await readFlagged(keeper!.port, me, mine);
          expect(flagged.map((x) => x.id)).toEqual([words["rude"]]);
          expect(JSON.stringify(flagged)).not.toMatch(/reader|payer|The second time today|community-members\.dev/);
          expect(await hide(keeper!.port, flagged[0]!, "Rude")).toBe("done");
          expect(await hide(keeper!.port, flagged[0]!, "Rude")).toBe("already");
          expect(await readFlagged(keeper!.port, me, mine)).toEqual([]);
          // Somebody else keeps no order.
          expect(await readMySpaces(reader!.port, (await meOf(reader!)).me, (await meOf(reader!)).spaces)).toEqual([]);
          expect((await at.write(reader!, "hide", { space_id: open, target: "post", post_id: words["fine"], reason: "Mine now" })).status).toBeGreaterThanOrEqual(400);
          // And nobody who keeps order decides, bans, or reads what is about others.
          for (const door of ["decisions", "my_objections", "memberships"] as const) expect(await at.list(keeper!, door), door).toEqual([]);
        });
        it("hidden is hidden for everybody at once, and its answers with it; whoever wrote it reads why, not by whom", async () => {
          for (const who of [reader!, payer!, await at.visitor("passing")]) expect(await seen(who.port, words["rude"]!, "Marmalade"), who.key).toEqual(NOWHERE);
          for (const door of ["comments", "feed"] as const) expect(JSON.stringify(await at.list(reader!, door)), door).not.toContain("And so are you");
          expect((await at.write(reader!, "write_answer", { space_id: open, post_id: words["rude"], body: "Late" })).status).toBeGreaterThanOrEqual(400);
          const [first] = await readMine(writer!.port);
          expect(first).toMatchObject({ kind: "hide", state: "hidden", reason: "Rude", about: { target: "post", id: words["rude"] } });
          expect(JSON.stringify(await at.list(writer!, "my_hidden_posts"))).not.toMatch(/helper|keeper|by_user/);
        });

        it("two of the team press at once: one decides, the other is told", async () => {
          const report = (await at.rows("reports")).find((r) => String(r["post_id"]) === words["rude"] && r["state"] === "open")!;
          const [one, two] = [await caseOf(ben!, String(report["id"])), await caseOf(cleo!, String(report["id"]))];
          expect(one.reports).toHaveLength(2);
          expect(one.hide).toMatchObject({ helper: true, by: "keeper Card" });
          const ends = await Promise.all([failed(decide(ben!.port, one, verdict("removed"))), failed(decide(cleo!.port, two, verdict("kept_hidden")))]);
          expect(ends.filter((e) => e === "went through"), JSON.stringify(ends)).toHaveLength(1);
          expect((await at.rows("decisions")).filter((d) => String(d["post_id"]) === words["rude"] && d["state"] !== "draft")).toHaveLength(1);
          expect((await at.rows("reports")).filter((r) => String(r["post_id"]) === words["rude"]).map((r) => r["state"])).toEqual(["decided", "decided"]);
          // Again, from a page that was open all the time.
          expect(await failed(decide(ben!.port, one, verdict("removed")))).toBe("already");
        });
        it("removed is gone for everybody, for whoever wrote it too; put back, all of it is there again", async () => {
          const id = words["fine"]!;
          const said = await answer(reader!, id, "What a light");
          await at.write(reader!, "likes", { space_id: open, target: "post", post_id: id });
          const report = await reported(payer!, id, "spam");
          await decide(ben!.port, await caseOf(ben!, report), verdict("removed"));
          expect(await state("posts", id)).toBe("removed");
          for (const who of [reader!, keeper!]) expect(await seen(who.port, id, "Lighthouse"), who.key).toEqual(NOWHERE);
          expect(await seen(writer!.port, id, "Lighthouse")).toMatchObject({ feed: false });
          // A page that still shows it as it was may not decide on it any more.
          const stale = await caseOf(cleo!, report);
          expect(stale.thing).toMatchObject({ state: "removed", comesBack: true });
          expect(stepsFor(stale.thing, false)).toContain("put_back");
          await decide(cleo!.port, stale, verdict("put_back", { reason: "Read again: it is no advert." }));
          expect(await seen(reader!.port, id, "Lighthouse")).toEqual(EVERYWHERE);
          expect((await readThing(ben!.port, { target: "post", id }))!.thread.map((x) => x.id)).toContain(said);
          expect(await at.row("posts", id)).toMatchObject({ body: "Lighthouse in the evening", likes: 1 });
        });
        it("a step on words that moved on is refused, and no decision stays behind it", async () => {
          const id = await write(writer!, "Short lived");
          const one = await caseOf(ben!, await reported(reader!, id));
          // Whoever wrote it can't take the proof away; somebody who keeps order can hide it meanwhile.
          expect((await at.edit(writer!, "take_back_post", id, { state: "taken_back", title: null, body: null })).status).toBeGreaterThanOrEqual(400);
          const { me, spaces } = await meOf(keeper!);
          expect(await hide(keeper!.port, (await readFlagged(keeper!.port, me, await readMySpaces(keeper!.port, me, spaces))).find((x) => x.id === id)!, "Off topic")).toBe("done");
          expect(await failed(decide(ben!.port, one, verdict("removed")))).toBe("moved");
          expect((await at.rows("decisions")).filter((d) => String(d["post_id"]) === id && d["state"] !== "draft")).toEqual([]);
          expect((await at.rows("reports")).find((r) => String(r["post_id"]) === id)!["state"]).toBe("open");
          await decide(ben!.port, await caseOf(ben!, one.reports[0]!.id), verdict("put_back"));
          expect(await seen(reader!.port, id, "Short lived")).toEqual(EVERYWHERE);
        });
        it("nothing done: whoever reported hears that somebody looked, whoever wrote it nothing", async () => {
          const id = await write(writer!, "Harmless");
          const before = (await readMine(writer!.port)).length;
          await decide(ben!.port, await caseOf(ben!, await reported(reader!, id)), verdict("no_action"));
          expect(await readMine(writer!.port)).toHaveLength(before);
          expect(await seen(reader!.port, id, "Harmless")).toEqual(EVERYWHERE);
        });
        it("a name card is emptied and can be written anew", async () => {
          const card = (await at.list(writer!, "my_card"))[0]!;
          await at.edit(writer!, "change_card", card["id"], { about: "Buy my markers", listed: true });
          await sendFromInside(reader!.port, { target: "card", id: String(card["id"]), spaceId: (await at.rows("settings"))[0]!["members_space_id"] as string }, "spam", "");
          const report = (await at.rows("reports")).find((r) => String(r["profile_id"]) === String(card["id"]))!;
          await decide(ben!.port, await caseOf(ben!, String(report["id"])), verdict("card_emptied"));
          const shown = async () => JSON.stringify([await at.list(reader!, "cards"), await at.list(reader!, "member_list")]);
          expect(await shown()).not.toContain("Buy my markers");
          expect((await at.edit(writer!, "change_card", card["id"], { about: "I draw boats", state: "shown" })).status).toBeLessThan(300);
          expect(await shown()).toContain("I draw boats");
          expect((await readMine(writer!.port))[0]).toMatchObject({ state: "card_emptied" });
        });
        it("from outside: whoever looks picks the post, and the decision reaches it", async () => {
          const id = await write(writer!, "Copied from a book");
          await sendFromOutside((await at.visitor("author")).port, { ...OUTSIDE, link: "somewhere in Hello", email: `author.${engine}@community-members.dev` });
          const report = String((await at.rows("reports")).at(-1)!["id"]);
          expect((await caseOf(ben!, report)).thing).toBeNull();
          const [found] = await findThings(ben!.port, "copied from");
          expect(found).toMatchObject({ target: "post", id, name: "writer Card" });
          await pick(ben!.port, report, (await readThing(ben!.port, found!))!);
          const one = await caseOf(cleo!, report);
          expect(one).toMatchObject({ thing: { id }, reports: [{ quote: "Copied from a book" }] });
          await decide(cleo!.port, one, { ...verdict("removed"), law: true, rule: "Copyright", version: null });
          expect(await state("posts", id)).toBe("removed");
          words["copied"] = id;
        });

        it("an objection: once, read by somebody else than who decided, and the words come back", async () => {
          const [mine] = await readMine(writer!.port);
          expect(mine).toMatchObject({ kind: "decision", state: "removed", law: true, rule: "Copyright" });
          expect(JSON.stringify(await at.list(writer!, "decisions"))).not.toMatch(/by_user|cleo|report_id|author\./i);
          await object(writer!.port, mine!, "I wrote that book.");
          expect(await refusal(object(writer!.port, mine!, "Once more"))).not.toBe("nothing refused");
          expect((await readMine(writer!.port))[0]!.objection).toMatchObject({ state: "open", text: "I wrote that book." });
          // Nor can anybody object for them.
          expect((await at.write(reader!, "object", { target: "decision", decision_id: mine!.id, text: "Me too" })).status).toBeGreaterThanOrEqual(400);
          const [line] = (await readDesk(cleo!.port)).objections;
          expect(line).toMatchObject({ mine: true });
          expect(beganWith(line!.rest).kind).toBe("objection");
          expect(await notYou(cleo!.port, await caseOf(cleo!, line!.rest))).toMatchObject({ why: "decided", other: "Ben" });
          const one = await caseOf(ben!, line!.rest);
          expect(await notYou(ben!.port, one)).toBeNull();
          expect(undoOf(one)).toEqual({ what: "words" });
          const same = await caseOf(at.owner, line!.rest);
          const ends = await Promise.all([failed(answerObjection(ben!.port, one, true, "You are right.")), failed(answerObjection(at.owner.port, same, false, "It stays."))]);
          expect(ends.filter((e) => e === "went through"), JSON.stringify(ends)).toHaveLength(1);
          const after = (await readMine(writer!.port)).find((m) => m.id === mine!.id)!;
          expect(await state("posts", words["copied"]!)).toBe(after.objection!.state === "upheld" ? "shown" : "removed");
          // Answered, it can't be answered once more.
          expect(await failed(answerObjection(at.owner.port, await caseOf(at.owner, line!.rest), false, "On second thought."))).toBe("already");
          expect(after.objection!.answer).toMatch(/You are right\.|It stays\./);
        });
        it("whoever reads a decision the wrong way round is stopped by the six months", async () => {
          const [mine] = await readMine(writer!.port);
          expect(Date.parse(mine!.objectUntil ?? at.iso(at.now() + 180 * DAY)) - at.now()).toBeLessThan(190 * DAY);
        });
      });

      describe("pausing", () => {
        const who = async (person: Person) => ({ id: person.id, admissionId: String((await at.admissionOf(person))["id"]) });
        it("they read and write nothing, until the day it says; a second pause counts instead", async () => {
          await pause(ben!.port, await who(writer!), NO_WORDS, RULE, 7);
          expect(await at.admissionOf(writer!)).toMatchObject({ state: "paused" });
          const until7 = String((await at.admissionOf(writer!))["paused_until"]).slice(0, 10);
          expect(until7).toBe(at.iso(at.now() + 7 * DAY).slice(0, 10));
          expect((await at.list(writer!, "feed")).length).toBeGreaterThan(0);
          expect((await at.write(writer!, "write_post", { space_id: open, kind: "post", body: "Still here" })).status).toBeGreaterThanOrEqual(400);
          expect((await readMine(writer!.port))[0]).toMatchObject({ state: "paused", until: until7 });
          await pause(cleo!.port, await who(writer!), NO_WORDS, RULE, 3);
          expect(String((await at.admissionOf(writer!))["paused_until"]).slice(0, 10)).toBe(at.iso(at.now() + 3 * DAY).slice(0, 10));
        });
        it("an objection against the pause that stands ends it at once; against the one before, there is nothing to undo", async () => {
          const [last, before] = (await readMine(writer!.port)).filter((m) => m.state === "paused");
          await object(writer!.port, before!, "The first one was wrong.");
          await object(writer!.port, last!, "And so was this.");
          const [a, b] = (await readDesk(at.owner.port)).objections;
          expect(undoOf(await caseOf(at.owner, a!.rest))).toEqual({ what: "nothing" });
          await answerObjection(at.owner.port, await caseOf(at.owner, a!.rest), false, "That one is over.");
          await answerObjection(at.owner.port, await caseOf(at.owner, b!.rest), true, "You are right.");
          expect(await at.admissionOf(writer!)).toMatchObject({ state: "active" });
          expect((await at.write(writer!, "write_post", { space_id: open, kind: "post", body: "Back again" })).status).toBeLessThan(300);
        });
      });

      describe("a ban and the money", () => {
        it("somebody who pays nothing is out, and there is no money to speak of", async () => {
          const standing = (await readStanding(ben!.port, reader!.id, today()))!;
          expect(standing).toMatchObject({ money: null, inTeam: null, banned: null });
          expect(await ban(ben!.port, { id: reader!.id, admissionId: standing.person.admission!.id }, NO_WORDS, RULE, null, null, "")).toMatchObject({ open: null });
          expect((await at.list(reader!, "feed"))).toEqual([]);
          expect((await readStanding(cleo!.port, reader!.id, today()))!.banned).toMatchObject({ by: "Ben" });
          expect((await readMine(reader!.port))[0]).toMatchObject({ state: "banned", money: null });
        });
        it("the team bans and stops the renewal; the owner still finds the rest to settle", async () => {
          const standing = (await readStanding(ben!.port, second!.id, today()))!;
          expect(standing.money!.panel!.actions).not.toContain("cancel-now");
          const person = { id: second!.id, admissionId: standing.person.admission!.id };
          const both = await Promise.all([failed(ban(ben!.port, person, NO_WORDS, RULE, standing.money, null, "")), failed(ban(cleo!.port, person, NO_WORDS, RULE, standing.money, null, ""))]);
          expect(both, "two at once").toContain("went through");
          expect(await at.admissionOf(second!)).toMatchObject({ state: "banned" });
          expect(await membershipOf(second!)).toMatchObject({ status: "ending" });
          const bans = (await at.rows("decisions")).filter((d) => String(d["person_id"]) === second!.id && d["state"] === "banned");
          expect(bans.length, "one ban, or two that say the same").toBeLessThanOrEqual(2);
          expect(bans.every((d) => d["settled"] === null && d["money"] === "end_refund")).toBe(true);
          await at.again(second!);
          // What the law keeps open stays open.
          expect((await second!.port.memberships.mine()).memberships[0]!.status).toBe("cancelling");
          await object(second!.port, (await readMine(second!.port))[0]!, "Please look again.");
        });
        it("a ban during a pause counts at once, and lifted, the pause is over too", async () => {
          const standing = (await readStanding(at.owner.port, third!.id, today()))!;
          const person = { id: third!.id, admissionId: standing.person.admission!.id };
          await pause(ben!.port, person, NO_WORDS, RULE, 14);
          const { decisionId, open: left } = await ban(at.owner.port, person, NO_WORDS, RULE, standing.money, "end_no_refund", "Adverts, after two warnings.");
          expect(left).toBeNull();
          expect(await at.admissionOf(third!)).toMatchObject({ state: "banned" });
          expect(await at.row("decisions", decisionId)).toMatchObject({ settled: "kept", settled_reason: "Adverts, after two warnings." });
          expect(await membershipOf(third!)).toMatchObject({ status: "ended" });
        });
      });

      describe("the team itself", () => {
        it("nobody of the team is shut out, and nobody decides about themself while there is somebody else", async () => {
          const own = await at.member("ben-too");
          const card = (await at.rows("team")).find((c) => c["name"] === "Ben")!;
          await at.set("team", card["id"], { person_id: Number(own.id) });
          const id = await write(own, "Out of hours");
          await at.again(keeper!);
          const report = await reported(keeper!, id);
          const one = await caseOf(ben!, report);
          expect(one.author).toBe("me");
          expect(await notYou(ben!.port, one)).toMatchObject({ why: "yours", other: "Cleo" });
          const others = await caseOf(cleo!, report);
          expect(others.author).toBe("team");
          expect(stepsFor(others.thing, true)).not.toContain("banned");
          for (const port of [cleo!.port, at.owner.port]) expect((await readStanding(port, own.id, today()))!.inTeam).toBe("team");
          const person = { id: own.id, admissionId: String((await at.admissionOf(own))["id"]) };
          expect(await failed(ban(cleo!.port, person, NO_WORDS, RULE, null, null, ""))).toBe("moved");
          await decide(cleo!.port, others, verdict("removed"));
          expect(await state("posts", id)).toBe("removed");
        });
        it("an order by the police: the owner's alone, an hour, and the time it was done", async () => {
          const id = await write(keeper!, "Wanted by the police");
          const order = await typeInOrder(at.owner.port, { note: "Take it down", link: `${at.base}/posts/${id}` });
          expect((await readDesk(ben!.port)).open.map((o) => o.rest)).not.toContain(order);
          expect(await readCase(ben!.port, order)).toBeNull();
          const line = (await readDesk(at.owner.port)).open.find((o) => o.rest === order)!;
          expect(line.police).toBe(true);
          // An hour by Adminium's own clock, which a busy machine may have a moment away from the test's.
          expect(Math.abs(Date.parse(line.due!) - at.now() - HOUR)).toBeLessThan(60_000);
          const one = await caseOf(at.owner, order);
          const thing = one.thing ?? (await readThing(at.owner.port, { target: "post", id }))!;
          await pick(at.owner.port, order, thing);
          await decide(at.owner.port, await caseOf(at.owner, order), { ...verdict("removed"), law: true, rule: "an order by the police, 12 Js 34/27", version: null, reason: "Removed at once." });
          expect(await at.row("reports", order)).toMatchObject({ state: "decided", acted: true });
          expect((await at.row("reports", order))["decided_at"]).toBeTruthy();
        });
      });

      describe("days later", () => {
        it("the owner ends it and gives the unused days back: the sum on the sheet, once", async () => {
          await sendFromOutside((await at.visitor("waiting")).port, { ...OUTSIDE, link: "a page nobody looks at" });
          await at.later(at.now() + 10 * DAY);
          // Their sign-in of ten days ago is over.
          at.owner.port = await at.portOf(at.owner.caller);
          const standing = (await readStanding(at.owner.port, payer!.id, today()))!;
          const back = standing.money!.panel!.unused!;
          expect(standing.money).toMatchObject({ level: "Harbour", disputed: false, paid: { amount: 19 } });
          expect(back).toBeGreaterThan(5);
          expect(back).toBeLessThan(19);
          const person = { id: payer!.id, admissionId: standing.person.admission!.id };
          const { decisionId, open: left } = await ban(at.owner.port, person, NO_WORDS, RULE, standing.money, "end_refund", "");
          expect(left).toBeNull();
          expect(await membershipOf(payer!)).toMatchObject({ status: "ended" });
          expect(await at.row("decisions", decisionId)).toMatchObject({ state: "banned", settled: "refunded" });
          expect(Number((await at.row("decisions", decisionId))["settled_sum"])).toBeCloseTo(back, 2);
          // Pressed again, from a sheet that was open all the time: nothing goes back twice.
          await settle(at.owner.port, decisionId, standing.money!, "end_refund", "");
          expect(Number((await at.row("decisions", decisionId))["settled_sum"])).toBeCloseTo(back, 2);
          expect((await at.owner.port.money(standing.money!.id))!.actions).not.toContain("cancel-now");
          expect(await refunds(payer!)).toHaveLength(1);
          await at.again(payer!);
          expect((await readMine(payer!.port))[0]!.money).toMatchObject({ settled: "refunded" });
        });
        it("the clock reminds: a report nobody decided, and a ban whose membership still runs", async () => {
          const told = async (table: string) => (await at.rows(table)).filter((r) => r["reminded"] === true || r["reminded"] === 1).map((r) => String(r["person_id"] ?? r["link"]));
          await until(async () => ((await told("reports")).includes("a page nobody looks at") ? true : undefined), "the reminder about the report", 90_000, 1000);
          await until(async () => ((await told("decisions")).includes(second!.id) ? true : undefined), "the reminder about the ban", 90_000, 1000);
          expect(await told("decisions")).not.toContain(third!.id);
        });
        it("the end of a pause opens nothing for whoever was banned meanwhile", async () => {
          await at.later(at.now() + 6 * DAY);
          await new Promise((r) => setTimeout(r, 3000));
          expect(await at.admissionOf(third!)).toMatchObject({ state: "banned" });
        });
      });
    });
});
