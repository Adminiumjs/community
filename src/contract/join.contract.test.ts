/**
 * JOINING, PAYING, CHANGING ONE'S MIND AND LEAVING, as the people themselves on a real Adminium, through the same functions
 * the pages call. What it holds: one order for however many presses and tabs, one charge, the sum a page names before a
 * withdrawal is the sum that goes back, and a door opens only for whom it should.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { readNotices, readThread, readThreads, writeToTeam } from "../data/join/account.ts";
import { sendCancel, sendWithdrawal } from "../data/join/forms.ts";
import { join, readRequest, type JoinForm } from "../data/join/joining.ts";
import { leaveForGood } from "../data/core/leave.ts";
import { feeApart, firstCharge, hadTrial, mailed, readContractMails, readHeld, stands, type ContractMail } from "../data/join/membership.ts";
import { noOrder, readNextOpen, readShop, readTeam } from "../data/join/offer.ts";
import { order, type Order } from "../data/join/paying.ts";
import { declare, giveBack } from "../data/join/withdraw.ts";
import { KEY } from "../manifest/build.ts";
import { ENGINES, ok, until } from "../testing/contract-harness.ts";
import { communityOn, DAY, why, type Person, type Row } from "../testing/community.ts";

const FORM: JoinForm = { name: "", answers: {}, rulesVersion: 1, code: null, levelId: null, weekly: null };

/** Members may take a break of a month or two, twice a year. */
const BREAKS = { pause_on: true, pauses_a_year: 2, pause_min_periods: 1, pause_max_periods: 2 };

describe.skipIf(why !== null)(`joining, paying and leaving${why === null ? "" : `, skipped: ${why}`}`, () => {
  for (const [engine, available] of ENGINES)
    describe.skipIf(!available)(`on ${engine}`, () => {
      const at = communityOn(engine, "join");
      let [harbour, studio]: Row[] = [];
      let buyer: Person;
      let climber: Person;
      let settingsId: unknown;
      const joining = (how: string) => at.set("settings", settingsId, { joining: how });
      const rehearse = async () => void ok(await at.owner.caller.put("/api/v1/payments/rehearsal", { on: true }));
      /** Days later: the rehearsal is on again, and so is their sign-in. */
      const daysOn = async (days: number, ...people: Person[]) => {
        await at.later(at.now() + days * DAY);
        await rehearse();
        for (const p of people) await at.again(p);
      };
      const shop = (p: Person) => readShop(p.port);
      const wants = async (p: Person, level: Row, startNow = true): Promise<Order> => ({ level: (await shop(p)).levels.find((l) => l.id === String(level["id"]))!, startNow, legalVersion: (await p.port.legal()).version, locale: "en-US" });
      const contracts = async (p: Person) => (await at.rows("memberships")).filter((m) => String(m["person_id"]) === p.id);
      const periods = async (p: Person) => { const own = (await contracts(p)).map((m) => String(m["id"])); return (await at.rows("membership_periods")).filter((x) => own.includes(String(x["membership_id"]))); };
      const payments = async (p: Person) => { const own = (await periods(p)).map((x) => String(x["id"])); return (await at.rows("payments")).filter((x) => own.includes(String(x["period_id"]))); };
      /** What somebody does on the payment service's page. */
      const onThePage = async (url: string, action: string) => ok(await at.owner.caller.post(`/pay/api/demo/membership/${new URL(url, at.base).pathname.split("/").filter((x) => x !== "").at(-1)!}`, { action }));
      const held = async (p: Person) => (await readHeld(p.port)).find((h) => stands(h.mine))!;
      /** An e-mail about their membership, once a page may say that it went. */
      const written = (p: Person, kind: ContractMail) => until(async () => {
        await at.later(at.now() + 61_000);
        const [row] = (await contracts(p)).slice(-1);
        return mailed(await readContractMails(p.port), kind, String(row!["id"])) === "sent" ? true : undefined;
      }, `the e-mail "${kind}" to be sent`, 60_000, 1000);
      const publish = async (texts: Record<string, string>) => {
        for (const [kind, body] of Object.entries(texts)) ok(await at.owner.caller.put(`/api/v1/legal/apps/${KEY}/drafts/${kind}`, { body }));
        ok(await at.owner.caller.post(`/api/v1/legal/apps/${KEY}/publish`, {}));
      };
      const joins = async (p: Person, form: Partial<JoinForm>, how: "open" | "approval" | "invitation") => join(p.port, p.id, { ...FORM, name: `${p.key} Fisk`, ...form }, how, 1000);

      beforeAll(async () => {
        settingsId = (await at.rows("settings"))[0]!["id"];
        await publish({ privacy: "What we keep.", terms: "What you buy.", withdrawal_info: "Fourteen days." });
        // A dearer level at once is the owner's switch in Adminium.
        const { tables } = ok(await at.owner.caller.get<{ data: { tables: { settings: { id: string; version: number; appKey: string } }[] } }>("/api/v1/payments/memberships")).data;
        const { id, version } = tables.find((x) => x.settings.appKey === KEY)!.settings;
        ok(await at.owner.caller.patch("/api/v1/payments/memberships/settings", { id, version, change: { upgradesAtOnce: true } }));
        harbour = await at.level("Harbour", BREAKS);
        studio = await at.level("Studio", { price: "49.00", ...BREAKS });
        await at.space("Hello", { on_shop: true });
        const feedback = await at.space("Feedback", { on_shop: true }, harbour);
        await at.make("level_spaces", { level_id: studio["id"], space_id: feedback });
        await at.make("team", { name: "Mara", about: "Draws harbours" });
        await at.make("join_questions", { question: "What do you draw?", required: false, position: 1 });
      }, 900_000);

      it("a visitor sees the levels at their prices, and who sells them", async () => {
        // The demo payment service is there only for the owner who rehearses, so this visitor sits in their browser.
        const visitor = await at.visitor("visitor", true);
        const seen = await shop(visitor);
        expect(seen.levels.map((l) => [l.name, l.price, l.opens.map((s) => s.name)]).sort()).toEqual([["Harbour", 19, ["Feedback"]], ["Studio", 49, ["Feedback"]]]);
        expect(seen.free.map((s) => s.name)).toEqual(["Hello"]);
        expect(seen.way).toBe("provider");
        expect((await readTeam(visitor.port)).map((m) => m.name)).toEqual(["Mara"]);
        expect(await readNextOpen(visitor.port)).toBeNull();
      });

      it("where anybody may join, one request and one card come of two presses", async () => {
        buyer = await at.account("buyer", true);
        const [question] = await at.rows("join_questions");
        const answers = { [String(question!["id"])]: "Boats." };
        expect(await joins(buyer, { answers }, "open")).toBe("in");
        expect(await joins(buyer, { answers }, "open")).toBe("in");
        expect((await at.rows("admissions")).filter((a) => String(a["person_id"]) === buyer.id)).toHaveLength(1);
        expect((await buyer.port.page("my_card")).rows.map((c) => c["name"])).toEqual(["buyer Fisk"]);
        expect((await readRequest(buyer.port))!.answers).toEqual([{ question: "What do you draw?", answer: "Boats." }]);
      });

      it("two presses and a second tab make one membership and one charge", async () => {
        const second = await at.visitor("buyer", true);
        await at.again(second);
        second.id = buyer.id;
        const what = await wants(buyer, studio!);
        const [a, b, c] = await Promise.all([order(buyer.port, what), order(buyer.port, what), order(second.port, what)]);
        const pages = [a, b, c].map((x) => (x.to === "page" ? x.url : x.to));
        expect(new Set(pages).size).toBe(1);
        expect(pages[0]).toMatch(/\/pay\//);
        expect(await contracts(buyer)).toHaveLength(1);

        // Back without having paid: nothing runs, nothing is charged, and the page is the same one still.
        await onThePage(pages[0]!, "leave").catch(() => undefined);
        expect((await buyer.port.memberships.mine()).memberships.map((m) => m.status)).toEqual(["pending"]);
        expect((await payments(buyer))).toEqual([]);
        expect(await order(second.port, what)).toEqual({ to: "page", url: pages[0] });
        // Meanwhile the other level says that this one is still open.
        expect((await order(second.port, await wants(second, harbour!))).to).toBe("open");

        await onThePage(pages[0]!, "succeeds");
        const running = await until(async () => { const m = await held(second); return m?.mine.status === "active" ? m : undefined; }, "the membership to run", 60_000, 300);
        expect(running).toMatchObject({ name: "Studio", price: 49, earlyStart: true });
        expect((await order(buyer.port, what)).to).toBe("have");
        expect((await order(second.port, await wants(second, harbour!))).to).toBe("other");
        expect(await contracts(buyer)).toHaveLength(1);
        // The payment is written a moment after the level opens.
        await until(async () => ((await payments(buyer)).length > 0 ? true : undefined), "the payment", 60_000, 300);
        await at.later(at.now() + 61_000);
        expect((await payments(buyer)).map((p) => Number(p["amount"]))).toEqual([49]);
      });

      it("nobody deletes an account that pays, and Adminium is not even asked", async () => {
        expect(await leaveForGood(buyer.port, "take")).toMatchObject({ may: false, why: "runs" });
        expect((await at.row("people", buyer.id))["email"]).toBe(buyer.email);
      });

      it("the sum named before a withdrawal is the sum that goes back", async () => {
        await daysOn(6, buyer);
        const mine = await held(buyer);
        expect(mine.mine.actions).toContain("withdraw");
        const sum = giveBack(mine.mine, mine.periods, mine.earlyStart, at.now());
        expect(sum.used!.days).toBeGreaterThan(5);
        expect(sum.back).toBeLessThan(49);
        // Their word first, once, however often they press.
        await declare(buyer.port, mine);
        await declare(buyer.port, mine);
        expect(await buyer.port.all("withdrawals")).toHaveLength(1);
        expect((await held(buyer)).withdrewAt).not.toBeNull();
        await buyer.port.memberships.withdraw(mine.mine.id);
        await at.later(at.now() + 61_000);
        interface Line { kind: string; amount: string; group: string; state: string; flag: { code: string } | null }
        let seen: Line[] = [];
        const back = await until(async () => {
          seen = ok(await at.owner.caller.get<{ data: { rows: Line[] } }>("/api/v1/payments/activity")).data.rows;
          const given = seen.filter((r) => r.kind === "refund" && r.group !== "refundFailed");
          return given.length > 0 ? given : undefined;
        }, "the money to go back", 60_000, 2000).catch((cause: unknown) => { throw new Error(`${String(cause)}: ${JSON.stringify(seen)}`); });
        expect(back.map((r) => Number(r.amount))).toEqual([sum.back]);
        expect((await buyer.port.memberships.mine()).memberships.filter(stands)).toEqual([]);
        // A rehearsed refund stays in Adminium's own books, so their page names no sum as given back.
        const [after] = await readHeld(buyer.port);
        expect([after!.mine.status, after!.withdrewAt !== null, after!.periods.map((x) => x.back)]).toEqual(["ended", true, [0]]);
        // The mail hangs on what they declared, not on the contract, and goes to them either way.
        expect(mailed(await readContractMails(buyer.port), "withdrawn", after!.rowId)).not.toBeNull();
        // Pressed once more, the same answer or none, and never the money twice.
        await buyer.port.memberships.withdraw(mine.mine.id).catch(() => undefined);
        await at.later(at.now() + 61_000);
        const all = ok(await at.owner.caller.get<{ data: { rows: Line[] } }>("/api/v1/payments/activity")).data.rows;
        expect(all.filter((r) => r.kind === "refund").map((r) => Number(r.amount))).toEqual([sum.back]);
      });

      it("a dearer level costs what the page said, once, and a cheaper one waits for the next payment", async () => {
        climber = await at.member("climber", harbour);
        await daysOn(3, climber);
        const before = await held(climber);
        const said = await climber.port.memberships.preview(before.mine.id, String(studio!["id"]));
        expect(Number(said.amount)).toBeGreaterThan(0);
        expect(Number(said.amount)).toBeLessThan(30.01);
        await climber.port.memberships.change(before.mine.id, String(studio!["id"]), "now");
        const up = await until(async () => { const h = await held(climber); return h.name === "Studio" ? h : undefined; }, "the dearer level", 60_000, 500);
        const extra = await until(async () => { const all = await payments(climber); return all.length === 2 ? all : undefined; }, "its payment", 60_000, 500);
        expect(extra.map((p) => Number(p["amount"])).sort((a, b) => a - b)).toEqual([Number(said.amount), 19].sort((a, b) => a - b));
        expect(up.mine.renewsAt).toBe(before.mine.renewsAt);

        await climber.port.memberships.change(up.mine.id, String(harbour!["id"]), "renewal");
        expect(await held(climber)).toMatchObject({ name: "Studio", nextPrice: 19, next: { name: "Harbour" } });
        await climber.port.memberships.change(up.mine.id, String(studio!["id"]), "renewal");
        expect(await held(climber)).toMatchObject({ nextPrice: 49, next: null });
      });

      it("a cancel ends with what is paid, comes with a mail, and is taken back in one press", async () => {
        const { mine } = await held(climber);
        await climber.port.memberships.cancel(mine.id, { locale: "en-US" });
        const ending = (await held(climber)).mine;
        expect(ending.status).toBe("cancelling");
        expect(ending.endsAt!.slice(0, 10)).toBe(mine.renewsAt!.slice(0, 10));
        expect(ending.actions).toContain("undo-cancel");
        expect(await leaveForGood(climber.port, "take")).toMatchObject({ may: false, why: "ends-later" });
        await climber.port.memberships.undoCancel(mine.id);
        expect((await held(climber)).mine).toMatchObject({ status: "active", renewsAt: mine.renewsAt });
      });

      it("a break is what the page said, and can be called off", async () => {
        const { mine } = await held(climber);
        const terms = await climber.port.memberships.previewPause(mine.id, 1);
        await climber.port.memberships.pause(mine.id, { periods: terms.periods, quote: terms.quote });
        const paused = (await held(climber)).mine;
        expect(paused.pause).toMatchObject({ state: "booked", from: terms.from, until: terms.until });
        await climber.port.memberships.resume(mine.id);
        expect((await held(climber)).mine.pause).toBeNull();
      });

      it("a change to what they bought reaches those who bought it, and writing back names it", async () => {
        const notice = await at.make("change_notices", { title: "One event a month", body: "One instead of two.", worse: true, effective_on: at.iso(at.now() + 40 * DAY).slice(0, 10), leave_until: at.iso(at.now() + 70 * DAY).slice(0, 10) });
        await at.make("notice_levels", { notice_id: notice["id"], level_id: studio!["id"] });
        expect(await readNotices(climber.port)).toEqual([]);
        await at.set("change_notices", notice["id"], { state: "sent" });
        expect((await readNotices(climber.port)).map((n) => n.title)).toEqual(["One event a month"]);
        expect(await readNotices(buyer.port).catch(() => [])).toEqual([]);
        const thread = await writeToTeam(climber.port, "I want to leave", "Because of this.", String(notice["id"]));
        expect((await at.row("threads", thread))["notice_id"]).not.toBeNull();
        expect((await readThread(climber.port, thread))!.messages.map((m) => m.body)).toEqual(["Because of this."]);
        expect((await readThreads(buyer.port).catch(() => [])).map((x) => x.id)).not.toContain(thread);
      });

      it("the forms for everybody work without a sign-in, and say nothing about who is a member", async () => {
        const visitor = await at.visitor();
        const known = await sendCancel(visitor.port, { name: "climber Legal-Name", email: climber.email, kind: "ordinary", reason: "", plan: null, endsOn: null }, "en-US");
        const unknown = await sendCancel(visitor.port, { name: "Nobody", email: "nobody.at.all@community-members.dev", kind: "ordinary", reason: "", plan: null, endsOn: null }, "en-US");
        expect(Object.keys(known).sort()).toEqual(Object.keys(unknown).sort());
        expect(Math.abs(Date.parse(known.at) - at.now())).toBeLessThan(120_000);
        // A rehearsed contract is none the form ends; each address is told all the same that its cancel arrived.
        for (const to of [climber.email, "nobody.at.all@community-members.dev"]) await until(async () => ((await at.mails(to)).some((m) => /cancel/i.test(m.subject)) ? true : undefined), `the receipt for ${to}`, 60_000, 1000);
        expect((await held(climber)).mine.status).toBe("active");

        const said = { name: "climber Legal-Name", email: climber.email, contract: "Studio" };
        const press = crypto.randomUUID();
        await sendWithdrawal(visitor.port, said, "en-US", press);
        await sendWithdrawal(visitor.port, said, "en-US", press).catch(() => undefined);
        expect((await at.rows("withdrawal_notices")).filter((w) => w["email"] === climber.email)).toHaveLength(1);
      });

      it("where the team says yes first, somebody waits, and reads what became of it", async () => {
        await joining("approval");
        const asks = await at.account("asks");
        expect(await joins(asks, {}, "approval")).toBe("waiting");
        expect((await readRequest(asks.port))!).toMatchObject({ way: "approval", refusedAt: null, note: null });
        expect(await at.list(asks, "inside")).toEqual([]);
        await at.set("admissions", (await at.admissionOf(asks))["id"], { state: "refused", refusal_note: "We are full." });
        const read = (await readRequest(asks.port))!;
        expect(read.note).toBe("We are full.");
        expect(Date.parse(read.keptUntil!)).toBeGreaterThan(at.now() + 80 * DAY);
        // Taking it back deletes the account, there and then.
        expect(await leaveForGood(asks.port, "take")).toEqual({ may: true });
        expect((await at.row("people", asks.id))["email"]).toBeNull();
      });

      it("by invitation, a good code lets in and any other does not", async () => {
        await joining("invitation");
        const made = await at.make("invitations", { label: "Friends", uses_most: 1 });
        const code = String((await at.row("invitations", made["id"]))["code"]);
        const guest = await at.account("guest");
        expect(await joins(guest, { code }, "invitation")).toBe("in");
        const late = await at.account("late");
        expect(await joins(late, { code }, "invitation")).toBe("code");
        expect(await at.list(late, "inside")).toEqual([]);
        await joining("open");
      });

      it("somebody under 18 is not kept", async () => {
        const young = await at.account("young");
        await young.port.forget("take");
        expect((await at.row("people", young.id))["email"]).toBeNull();
      });

      it("free days are free once", async () => {
        const tried = await at.level("Tried", { trial_days: 7, joining_fee: "10.00" });
        const tries = await at.member("tries", tried);
        expect((await held(tries)).mine.status).toBe("trialing");
        await written(tries, "welcome");
        // The joining fee does not wait for the free days to end; the price does. The pages say both.
        const fee = await until(async () => { const all = await payments(tries); return all.length > 0 ? all : undefined; }, "the joining fee", 60_000, 1000);
        expect(fee.map((x) => Number(x["amount"]))).toEqual([10]);
        const shown = await held(tries);
        expect([shown.mine.status, shown.nextPrice, firstCharge(shown), feeApart(shown)]).toEqual(["trialing", 19, 19, 10]);
        await daysOn(7.1, tries);
        const paid = await until(async () => { const all = await payments(tries); return all.length > 1 ? all : undefined; }, "the first charge", 60_000, 1000);
        expect(paid.map((x) => Number(x["amount"])).sort((a, b) => a - b)).toEqual([10, 19]);
        await until(async () => (firstCharge(await held(tries)) === null ? true : undefined), "it to be told as paid", 60_000, 1000);
        expect(await hadTrial(tries.port)).toBe(true);
        expect(await hadTrial(climber.port)).toBe(false);
      });

      it("one that begins in fourteen days is confirmed by e-mail at once, and its first charge is named", async () => {
        const later = await at.member("later", harbour, false);
        await written(later, "welcome");
        const shown = await held(later);
        expect([shown.mine.status, firstCharge(shown)]).toEqual(["scheduled", 19]);
        // With a joining fee: both on that day, or the fee apart, and the page says which.
        const club = await at.level("Club", { joining_fee: "10.00" });
        const joiner = await at.member("joiner", club, false);
        await at.later(at.now() + 61_000);
        const both = await held(joiner);
        expect(firstCharge(both)! + (feeApart(both) ?? 0)).toBe(29);
      });

      it("nobody is sold what stays shut to them: not somebody banned, nor somebody who never said they are of age", async () => {
        const out = await at.account("out", true);
        await joins(out, {}, "open");
        const what = await wants(out, harbour!);
        await at.decide(out, "banned");
        expect((await order(out.port, what)).to).toBe("out");
        const nobody = await at.account("nobody", true);
        expect((await order(nobody.port, what)).to).toBe("out");
        expect([await contracts(out), await contracts(nobody)]).toEqual([[], []]);
      });

      it("a level that opens nothing, or without the text on withdrawing, is shown and not sold", async () => {
        const who = await at.account("texts", true);
        await joins(who, {}, "open");
        await at.level("Hollow");
        const hollow = (await shop(who)).levels.find((l) => l.name === "Hollow")!;
        expect(noOrder(await shop(who), hollow)).toBe("empty");
        const what = await wants(who, harbour!);
        expect((await order(who.port, { ...what, level: hollow })).to).toBe("empty");
        // The terms alone are not enough.
        await publish({ withdrawal_info: "" });
        const now = await shop(who);
        expect([now.levels.map((l) => l.name).includes("Harbour"), noOrder(now, what.level)]).toEqual([true, "texts"]);
        expect((await order(who.port, what)).to).toBe("texts");
        expect(await contracts(who)).toEqual([]);
      });
    });
});
