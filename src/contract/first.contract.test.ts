/**
 * THE FIRST WEEKS of a community, on an Adminium where nothing is set up, through the functions the pages call: the owner opens
 * it, a first member comes, the first level is sold, there is an evening and a report, and the first month is over.
 *
 * What it holds: each thing that is not ready yet is said to be missing, and shuts what needs it; nobody pays before there are
 * terms and a space to open; and at the end everybody has what they were promised.
 */
import { describe, expect, it } from "vitest";

import { firstRun } from "../data/core/first-run.ts";
import { join } from "../data/join/joining.ts";
import { mailed, readContractMails, readHeld, stands } from "../data/join/membership.ts";
import { readRules as readHouseRules, readShop } from "../data/join/offer.ts";
import { order } from "../data/join/paying.ts";
import { sendFromInside } from "../data/order/reporting.ts";
import { readCase, readDesk } from "../data/order/cases.ts";
import { decide } from "../data/order/decide.ts";
import { newEvent, publish, readEvent, saveDraft } from "../data/people/events.ts";
import { readMembers } from "../data/people/members.ts";
import { readPlaces } from "../data/people/spaces.ts";
import { makeLevel, NEW_LEVEL, readLevels } from "../data/run/levels.ts";
import { publishRules, readRules, saveSettings } from "../data/run/settings.ts";
import { makeSpace, NEW_SPACE } from "../data/run/spaces.ts";
import { makeInvitation, readStart, saveQuestion, saveWelcome, saveWho } from "../data/run/start.ts";
import { answer, nothingWaits, readToday } from "../data/run/today.ts";
import { KEY } from "../manifest/build.ts";
import type { TeamPort } from "../staff/port.ts";
import { ENGINES, ok, until } from "../testing/contract-harness.ts";
import { communityOn, DAY, refusal, why, type Person, type Row } from "../testing/community.ts";

const FIRST = { hello: "Hello", helloAbout: "Say who you are.", talk: "Talk", talkAbout: "", news: "Announcements", newsAbout: "", members: "Members" };
const WORDS = { newsName: "Announcements", talkName: "Talk" };

describe.skipIf(why !== null)(`the first weeks${why === null ? "" : `, skipped: ${why}`}`, () => {
  for (const [engine, available] of ENGINES)
    describe.skipIf(!available)(`on ${engine}`, () => {
      const at = communityOn(engine, "first", {}, true);
      const team = (): TeamPort => at.owner.port;
      const settings = async (): Promise<Row> => (await team().rows("settings"))[0]!;
      let [tomas, iris]: Person[] = [];
      let talk = "";
      const texts = async (words: Record<string, string>) => {
        for (const [kind, body] of Object.entries(words)) ok(await at.owner.caller.put(`/api/v1/legal/apps/${KEY}/drafts/${kind}`, { body }));
        ok(await at.owner.caller.post(`/api/v1/legal/apps/${KEY}/publish`, {}));
      };
      const joins = async (p: Person, name: string, code: string | null, how: "open" | "invitation") =>
        join(p.port, p.id, { name, answers: {}, rulesVersion: (await readHouseRules(p.port))?.version ?? 0, code, levelId: null, weekly: null }, how, 500);
      const friends = async (p: Person) => (await readShop(p.port)).levels.find((l) => l.name === "Friends")!;
      const orders = async (p: Person) => order(p.port, { level: await friends(p), startNow: true, legalVersion: (await p.port.legal()).version, locale: "en-US" });

      it("the first evening: the pages work, and nobody outside can reach them yet", async () => {
        await firstRun(team(), FIRST);
        const start = await readStart(team());
        expect(start.done).toMatchObject({ who: false, welcome: false, question: false, invite: false });
        expect(start.spaces.map((s) => s.name)).toEqual(["Hello", "Talk", "Announcements"]);
        expect((await team().reach())!.open).toBe(false);
        expect((await team().readiness())!.legal.filter((l) => l.published)).toEqual([]);
        expect(nothingWaits(await readToday(team()))).toBe(true);
        expect(await refusal(at.visitor())).not.toBe("nothing refused");
      });
      it("switched on in Adminium, and the first member comes by the link, reads the welcome and answers", async () => {
        ok(await at.owner.caller.put("/api/v1/public-api", { enabled: true }));
        ok(await at.owner.caller.put("/api/v1/settings/email", { publicOrigin: at.base }));
        expect(await team().reach()).toEqual({ open: true, address: at.base, mails: true });
        await saveWho(team(), await readStart(team()), { community: "The Tuesday Choir", name: "Rosa", about: "I conduct." });
        await saveWelcome(team(), await readStart(team()), { title: "Welcome", body: "Good that you are here." }, WORDS);
        await saveQuestion(team(), await readStart(team()), { title: "Which song do you know by heart?", body: "" }, WORDS);
        await saveSettings(team(), await settings(), { joining: "invitation", country: "DE", legal_name: "Rosa Example", address: "1 Example Street", email: "hello@example.com" });
        await texts({ legal_notice: "Rosa Example, 1 Example Street.", privacy: "What we keep." });
        const code = String((await makeInvitation(team(), { label: "The first ones", levelId: null, most: "", endsOn: "" }))["code"]);

        tomas = await at.account("tomas");
        // An account alone opens nothing.
        expect(await at.list(tomas, "feed")).toEqual([]);
        expect(await joins(tomas, "Tomas", code, "invitation")).toBe("in");
        const feed = await at.list(tomas, "feed");
        expect(feed.map((p) => p["title"]).sort()).toEqual(["Welcome", "Which song do you know by heart?"]);
        const question = feed.find((p) => p["title"] !== "Welcome")!;
        talk = String(question["space_id"]);
        expect((await at.write(tomas, "write_answer", { space_id: talk, post_id: question["id"], body: "All of them." })).status).toBe(201);
        const start = await until(async () => { const s = await readStart(team()); return s.done.invite ? s : undefined; }, "the first member to count", 30_000, 300);
        expect(Object.entries(start.done).filter(([, done]) => !done)).toEqual([]);
        expect(start.people).toMatchObject([{ name: "Tomas", wrote: "answer" }]);
      });
      it("the second week: a level, and it is sold only when there are terms, a space and a way to pay", async () => {
        await at.later(at.now() + 7 * DAY);
        await saveSettings(team(), await settings(), { joining: "open" });
        await publishRules(team(), await readRules(team()), "Be kind.\nNo advertising.", "Written down for the first time.");
        await makeLevel(team(), await readLevels(team()), { ...NEW_LEVEL, name: "Friends", about: "All recordings", price: "5,50", onShop: true });

        await at.again(tomas!);
        // Nothing is switched on that takes money: the level can be read, and not bought.
        expect((await readShop(tomas!.port)).way).toBeNull();
        expect((await orders(tomas!)).to).not.toBe("page");

        ok(await at.owner.caller.post("/api/v1/payments/apps/switch", { connectionId: (await at.owner.caller.get<{ connections: { id: string; name: string }[] }>("/api/v1/connections")).body.connections.find((c) => c.name === "northwind")!.id, appKey: KEY, enabled: true }));
        const sold = ok(await at.owner.caller.get<{ data: { tables: { settings: { id: string; version: number; appKey: string } }[] } }>("/api/v1/payments/memberships")).data.tables.find((t) => t.settings.appKey === KEY)!.settings;
        ok(await at.owner.caller.patch("/api/v1/payments/memberships/settings", { id: sold.id, version: sold.version, change: { enabled: true, failedRule: "grace", graceDays: 7, ways: ["provider"] } }));

        iris = await at.account("iris", true);
        expect(await joins(iris, "Iris", null, "open")).toBe("in");
        // Paying works, and there is nothing to agree to: only what is kept of people is written down.
        expect(Object.keys((await iris.port.legal()).texts).sort()).toEqual(["legal_notice", "privacy"]);
        expect((await orders(iris)).to).toBe("texts");
        await texts({ terms: "What you buy.", withdrawal_info: "Fourteen days." });
        // And a level that opens nothing is not sold either.
        expect((await orders(iris)).to).toBe("empty");
        expect((await at.rows("memberships"))).toEqual([]);

        const level = (await readLevels(team())).levels.find((l) => l.name === "Friends")!;
        await makeSpace(team(), { ...NEW_SPACE, name: "Rehearsal room", access: "levels", levels: [level.id] }, true, 4);
        expect((await at.list(iris, "inside")).map((s) => s["name"])).not.toContain("Rehearsal room");
        const ordered = await orders(iris);
        expect(ordered).toMatchObject({ to: "page" });
        const page = new URL((ordered as { url: string }).url, at.base).pathname.split("/").filter((x) => x !== "").at(-1)!;
        ok(await at.owner.caller.post(`/pay/api/demo/membership/${page}`, { action: "succeeds" }));
        const held = await until(async () => (await readHeld(iris!.port)).find((h) => h.mine.status === "active"), "the level to run", 60_000, 300);
        expect(held).toMatchObject({ name: "Friends", price: 5.5, earlyStart: true });
        await until(async () => ((await at.list(iris!, "inside")).some((s) => s["name"] === "Rehearsal room") ? true : undefined), "the room to open", 30_000, 300);
        expect((await at.list(tomas!, "inside")).map((s) => s["name"])).not.toContain("Rehearsal room");
        await until(async () => { await at.later(at.now() + 61_000); return mailed(await readContractMails(iris!.port), "welcome", held.rowId) === "sent" ? true : undefined; }, "the contract on paper", 60_000, 1000);
      });
      it("the third week: a question, an evening and a report", async () => {
        await at.later(at.now() + 7 * DAY);
        await at.again(tomas!);
        await at.again(iris!);
        const asked = await at.write(iris!, "write_post", { space_id: talk, kind: "question", title: "Who has the notes?", body: "For Tuesday." });
        expect(asked.status, JSON.stringify(asked.body)).toBe(201);
        const post = { id: String((asked.body.data as Row)["id"]), spaceId: talk };
        // Questions stand on Today once the team can answer there.
        expect(nothingWaits(await readToday(team(), { answers: true }))).toBe(false);
        await answer(team(), post, "I have them.", (await readStart(team())).card!.id);

        const evening = await saveDraft(team(), null, { ...newEvent(team(), await readPlaces(team()), null), title: "Open rehearsal", kind: "place", place: "The old mill", spaceId: talk }, false);
        await publish(team(), evening);
        expect((await at.write(tomas!, "event_replies", { space_id: talk, event_id: evening, state: "coming" })).status).toBe(201);
        await until(async () => ((await readEvent(team(), evening))!.coming.length === 1 ? true : undefined), "the yes to count", 20_000, 300);

        const rude = await at.write(tomas!, "write_post", { space_id: talk, kind: "post", title: "Buy my records", body: "Cheap." });
        const id = String((rude.body.data as Row)["id"]);
        await sendFromInside(iris!.port, { target: "post", id, spaceId: talk }, "spam", "");
        expect(nothingWaits(await readToday(team()))).toBe(false);
        const [open] = (await readDesk(team())).open;
        await decide(team(), (await readCase(team(), open!.rest))!, { step: "removed", law: false, rule: "No advertising.", version: 1, reason: "It sells something.", days: null, answer: "" } as never);
        expect((await at.list(iris!, "feed")).map((p) => p["title"])).not.toContain("Buy my records");
        expect((await readDesk(team())).open).toEqual([]);
        expect(nothingWaits(await readToday(team()))).toBe(true);
      });
      it("the month is over: one more charge, the room stays open, and a cancellation is kept", async () => {
        await at.later(at.now() + 25 * DAY);
        ok(await at.owner.caller.put("/api/v1/payments/rehearsal", { on: true }));
        await at.again(iris!);
        const held = await until(async () => {
          const h = (await readHeld(iris!.port)).find((x) => stands(x.mine));
          return h !== undefined && h.periods.filter((p) => p.state === "paid").length === 2 ? h : undefined;
        }, "the second month to be paid", 90_000, 1000);
        expect(held.periods.map((p) => p.amount)).toEqual([5.5, 5.5]);
        await iris!.port.memberships.cancel(held.mine.id, { locale: "en-US" });
        expect((await readHeld(iris!.port))[0]!.mine.status).toBe("cancelling");
        // Paid until its end: open until then.
        expect((await at.list(iris!, "inside")).map((s) => s["name"])).toContain("Rehearsal room");
        await at.later(Date.parse(held.mine.paidThrough!) + DAY);
        await at.again(iris!);
        await until(async () => ((await at.list(iris!, "inside")).some((s) => s["name"] === "Rehearsal room") ? undefined : true), "the room to be shut", 60_000, 1000);
        expect((await at.list(iris!, "inside")).map((s) => s["name"])).toContain("Talk");
        expect((await readMembers(team())).rows.map((m) => m.name).sort()).toEqual(["Iris", "Tomas"]);
        // One contract, two charges, and nothing sent to anybody that failed.
        expect(await at.rows("memberships")).toHaveLength(1);
        expect((await at.rows("payments")).map((p) => Number(p["amount"]))).toEqual([5.5, 5.5]);
        expect((await at.rows("outbox")).filter((m) => m["status"] === "failed")).toEqual([]);
      });
    });
});
