/**
 * WHAT A PAGE PROMISES, KEPT: the contract confirmed on paper, a withdrawal and a cancellation told as they are, each price the
 * one that person agreed to, and nobody sold what stays shut to them.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { ban } from "../data/order/ban.ts";
import { mailed, readContractMails, readHeld } from "../data/join/membership.ts";
import { readShop } from "../data/join/offer.ts";
import { order, reasonOf } from "../data/join/paying.ts";
import { declare, giveBack, mayWithdraw, withdrawNow } from "../data/join/withdraw.ts";
import { endWithdrawn, readOwed } from "../data/run/withdrew.ts";
import { readOut, readToday, settleOut } from "../data/run/today.ts";
import { KEY } from "../manifest/build.ts";
import { ENGINES, ok, until } from "../testing/contract-harness.ts";
import { communityOn, DAY, HOUR, MINUTE, refusal, why, type Mail, type Person, type Row } from "../testing/community.ts";

describe.skipIf(why !== null)(`promises kept${why === null ? "" : `, skipped: ${why}`}`, () => {
  for (const [engine, available] of ENGINES)
    describe.skipIf(!available)(`on ${engine}`, () => {
      const at = communityOn(engine, "review");
      let harbour: Row;
      let open = "";
      const mine = async (who: Person) => (await who.port.memberships.mine()).memberships[0]!;
      const contract = async (who: Person) => (await at.rows("memberships")).find((m) => String(m["person_id"]) === who.id)!;
      const queued = async (who: Person, kind: string) => (await at.rows("outbox")).filter((m) => m["kind"] === kind && String(m["person_id"]) === who.id);
      /** The letter somebody got about something. While payments are rehearsed all go to the owner, so it is told by what is new, and where others may get the same kind just then, by its words. */
      const letter = async (who: Person, kind: string, subject: RegExp, act: () => Promise<unknown>, about = /./): Promise<Mail> => {
        const before = (await at.letters(subject)).length;
        await act();
        const seen: string[] = [];
        return until(async () => {
          await at.later(at.now() + MINUTE);
          const row = (await queued(who, kind)).at(-1);
          seen.push(JSON.stringify([row?.["status"], row?.["skip_reason"], row?.["error"]]));
          return row?.["status"] === "sent" ? (await at.letters(subject)).slice(before).find((m) => about.test(m.text.replace(/\s+/g, " "))) : undefined;
        }, `the e-mail "${kind}"`, 60_000, 1000).catch((error: unknown) => {
          throw new Error(`${String(error)} ${seen.at(-1) ?? ""}`);
        });
      };
      /** Words and their sums, without the line breaks of a mail. */
      const flat = (mail: Mail) => mail.text.replace(/\s+/g, " ");

      beforeAll(async () => {
        open = await at.space("Open");
        harbour = await at.level("Harbour");
        await at.space("Inside", {}, harbour);
      }, 900_000);

      it("a contract is confirmed the moment it is made: from today, with the price agreed and what to know about withdrawing", async () => {
        const who = await at.member("nia", undefined, true, true);
        const mail = await letter(who, "welcome", /Harbour/, () => at.buys(who, harbour));
        expect(flat(mail)).toContain("open to you from today");
        expect(flat(mail)).toContain("Price: €19.00 · Monthly");
        expect(flat(mail)).toContain("You asked to start at once");
        expect(flat(mail)).toContain("What it gives: What Harbour opens");
        expect(flat(mail)).toMatch(/14 days/);
        expect(flat(mail)).not.toMatch(/\{\{|\{[A-Z]+\}|It starts on|It is free until/);
      });
      it("one that starts in fourteen days says so, and that nothing is charged until then", async () => {
        const who = await at.member("sam", undefined, true, true);
        const mail = await letter(who, "welcome", /Harbour/, () => at.buys(who, harbour, false));
        expect(flat(mail)).toMatch(/It starts on [^{.]*\d{4}\. €19\.00 is charged for the first time on that day\. Until then you can withdraw and pay nothing/);
        expect(flat(mail)).not.toMatch(/open to you from today|You asked to start at once/);
        const ending = await letter(who, "ending", /cancelled/, async () => who.port.memberships.cancel((await mine(who)).id, { locale: "en-US" }));
        expect(flat(ending)).toContain("It had not begun, so it does not start. It ends with that, and nothing is charged after it.");
        expect(flat(ending)).not.toMatch(/paid up to/);
      });
      it("free days: the day of the first charge stands in the confirmation, and the day they end in the cancellation", async () => {
        const free = await at.level("Free days", { trial_days: 7, joining_fee: "10.00" });
        const who = await at.member("tri", undefined, true, true);
        const mail = await letter(who, "welcome", /Free days/, () => at.buys(who, free));
        expect(flat(mail)).toMatch(/It is free until [^{.]*\d{4}\. €19\.00 is charged for the first time then/);
        expect(flat(mail)).toContain("the free days cost nothing");
        expect(flat(mail)).toContain("Joining fee, once: €10.00");
        const ending = await letter(who, "ending", /cancelled/, async () => who.port.memberships.cancel((await mine(who)).id, { locale: "en-US" }));
        expect(flat(ending)).toMatch(/Your free days run until [^{.]*\d{4}\. It ends with that, and nothing is charged after it/);
      });
      it("a cancel names the day it ends; only where a minimum term runs past what is paid, that payments go on until then", async () => {
        const cancels = async (who: Parameters<typeof mine>[0]) => letter(who, "ending", /cancelled/, async () => who.port.memberships.cancel((await mine(who)).id, { locale: "en-US" }));
        const plain = await at.member("pla", undefined, true, true);
        await at.buys(plain, harbour);
        const ends = await cancels(plain);
        expect(flat(ends)).toMatch(/Harbour is paid up to [^.]+\. It ends with that, and nothing is charged after it\./);
        expect(flat(ends)).not.toMatch(/still taken|minimum term/);
        // To a day they name, as the cancel page and a letter do: months are charged until then, and no sentence says otherwise.
        const named = await at.member("nam", undefined, true, true);
        await at.buys(named, harbour);
        const day = new Date(at.now() + 75 * 86_400_000).toISOString().slice(0, 10);
        const wish = await letter(named, "ending", /cancelled/, async () =>
          ok(await at.owner.caller.post("/api/v1/payments/memberships/action", { id: (await mine(named)).id, action: "record-cancel", receivedAt: new Date(at.now()).toISOString(), kind: "ordinary", reason: null, endsOn: day, locale: "en-US" })));
        expect(flat(wish)).toMatch(/Harbour ends on [^{.]*\d{4}\. A payment that falls due before that day is still taken, and nothing after it\./);
        expect(flat(wish)).not.toMatch(/It ends with that|nothing is charged after it|minimum term/);
        const term = await at.level("Full year", { minimum_periods: 12 });
        const bound = await at.member("bou", undefined, true, true);
        await at.buys(bound, term);
        // Before the press, Adminium says the end of the term; after it, a payment service may name that of the paid period only.
        expect(Date.parse((await mine(bound)).cancelTakesAt!) - at.now()).toBeGreaterThan(300 * 86_400_000);
        const runs = await cancels(bound);
        expect(flat(runs)).toMatch(/This level has a minimum term\. If it still holds you, the membership goes on to the end of that term, and so do the payments\./);
        expect(flat(runs)).not.toMatch(/It ends with that/);
        // The same where it has not begun yet: the fourteen days run, and the term is agreed. That end is Adminium's own, and is named.
        const later = await at.member("lat", undefined, true, true);
        await at.buys(later, term, false);
        const bind = await cancels(later);
        expect(flat(bind)).toMatch(/Full year ends on [^{.]*\d{4}\. A payment that falls due before that day is still taken, and nothing after it\./);
        expect(flat(bind)).not.toMatch(/had not begun/);
      });
      it("whoever withdraws while signed in has it on paper: what, when, and the sum that comes back", async () => {
        const who = await at.member("wil", harbour);
        const id = (await mine(who)).id;
        const row = await contract(who);
        // Nobody declares for somebody else, and nobody twice.
        const other = await at.account("oda");
        expect((await at.write(other, "withdrawals", { membership_id: row["id"] })).status).toBeGreaterThanOrEqual(400);
        const told = giveBack((await mine(who)), (await readHeld(who.port))[0]!.periods, true, at.now()).back;
        const mail = await letter(who, "withdrawn", /You withdrew from Harbour/, async () => {
          await who.port.make("withdrawals", { membership_id: String(row["id"]) });
          expect(await refusal(who.port.make("withdrawals", { membership_id: String(row["id"]) }))).not.toBe("nothing refused");
        });
        // The word is enough: the mail does not wait for the payment service.
        const now = await contract(who);
        expect(now["status"]).not.toBe("ended");
        expect(now["withdrew_at"]).not.toBeNull();
        expect(Number(now["owed_back"])).toBe(told);
        expect(flat(mail)).toContain(`€${told.toFixed(2)} goes back the way it came`);
        expect(flat(mail)).toMatch(/Harbour, declared on [^{]*2027, \d/);
        await who.port.memberships.withdraw(id);
        expect(Number((await contract(who))["owed_back"])).toBe(told);
        // Only then may a page say so.
        expect(mailed(await readContractMails(who.port), "withdrawn", String(row["id"]))).toBe("sent");
      });
      it("a withdrawal the payment service could not end: days later the team gives back what they were told, the joining fee with it", async () => {
        // The fee at the order, the first month once the free days are over: two payments, and both within the fourteen days.
        const dear = await at.level("Dear", { joining_fee: "10.00", trial_days: 7 });
        const who = await at.member("wait", dear);
        const on = async (ms: number) => {
          await at.later(at.now() + ms);
          await at.owner.caller.put("/api/v1/payments/rehearsal", { on: true });
          await at.again(who);
        };
        await on(7 * DAY + HOUR);
        await until(async () => ((await at.rows("membership_periods")).filter((p) => String(p["person_id"]) === who.id && p["state"] === "paid" && Number(p["amount"]) > 0).length === 2 ? true : undefined), "the first month to be charged", 60_000, 1000);
        await on(DAY);
        const held = await until(async () => { const h = (await readHeld(who.port))[0]; return h !== undefined && h.periods.filter((p) => p.state === "paid").length === 2 ? h : undefined; }, "both payments", 60_000, 3_000);
        const told = giveBack(held.mine, held.periods, held.earlyStart, at.now()).back;
        await declare(who.port, held);
        await on(4 * DAY);
        const today = await readToday(at.owner.port);
        expect(today.settle.ok && today.settle.value.withdrew.filter((w) => w.membershipId === held.rowId).map((w) => w.late)).toEqual([false]);
        const owed = (await readOwed(at.owner.port, held.rowId!))!;
        expect(owed.owed.sum).toBe(told);
        expect((await readHeld(who.port))[0]!.declared).toMatchObject({ sum: told, late: false });
        expect(await endWithdrawn(at.owner.port, owed)).toEqual({ left: 0 });
        interface Line { kind: string; amount: string; group: string }
        const given = async () => ok(await at.owner.caller.get<{ data: { rows: Line[] } }>("/api/v1/payments/activity")).data.rows.filter((r) => r.kind === "refund" && r.group !== "refundFailed").map((r) => Number(r.amount));
        expect((await given()).slice(0, 2).reduce((a, b) => a + b, 0)).toBeCloseTo(told, 2);
        // Pressed again, nothing is given twice.
        const before = (await given()).length;
        await endWithdrawn(at.owner.port, owed).catch(() => undefined);
        expect((await given()).length).toBe(before);
        expect((await contract(who))["status"]).toBe("ended");
      });
      it("in the free days the joining fee is what goes back, and the team is told so", async () => {
        const who = await at.member("fee", await at.level("Short fee", { trial_days: 7, joining_fee: "10.00" }));
        const held = await until(async () => { const h = (await readHeld(who.port))[0]; return h?.periods.some((p) => p.state === "paid") === true ? h : undefined; }, "the fee", 60_000, 3_000);
        await declare(who.port, held);
        expect(Number((await contract(who))["owed_back"])).toBe(10);
        expect((await readOwed(at.owner.port, held.rowId!))!.owed.sum).toBe(10);
      });
      it("a contract that ended without a withdrawal is not called one", async () => {
        const who = await at.member("end", harbour);
        await at.owner.port.act((await at.owner.port.money(String((await contract(who))["id"])))!.id, { action: "cancel-now", refund: null });
        await until(async () => ((await contract(who))["status"] === "ended" ? true : undefined), "the end", 30_000, 300);
        await at.later(at.now() + 5 * MINUTE);
        await new Promise((r) => setTimeout(r, 3000));
        expect(await queued(who, "withdrawn")).toEqual([]);
      });
      it("whoever's contract the team ended may still withdraw within the fourteen days, and gets what the page names", async () => {
        const who = await at.member("ike", harbour);
        const on = async (days: number) => {
          await at.later(at.now() + days * DAY);
          await at.owner.caller.put("/api/v1/payments/rehearsal", { on: true });
        };
        await on(3);
        await at.owner.port.act((await at.owner.port.money(String((await contract(who))["id"])))!.id, { action: "cancel-now", refund: null });
        await until(async () => ((await contract(who))["status"] === "ended" ? true : undefined), "the end", 30_000, 300);
        await on(2);
        await at.again(who);
        const held = (await readHeld(who.port))[0]!;
        expect([held.mine.status, mayWithdraw(held) !== null]).toEqual(["ended", true]);
        const told = giveBack(held.mine, held.periods, held.earlyStart, at.now()).back;
        expect(told).toBeGreaterThan(10);
        await declare(who.port, held);
        expect(await withdrawNow(who.port, held.mine.id, -1)).toMatchObject({ back: told });
        const now = (await readHeld(who.port))[0]!;
        // Its sum is Adminium's alone: ours names none, and nothing is offered twice.
        expect([now.declared?.sum, mayWithdraw(now)]).toEqual([null, null]);
      });
      it("a level that gets dearer does so for new people: the mail before the free days end names the price agreed", async () => {
        const level = await at.level("Short", { trial_days: 3, trial_notice_hours: 60 });
        const who = await at.member("ola", level);
        await at.set("levels", level["id"], { price: "29.00" });
        const mail = await letter(who, "trial_ends", /free trial|free days/i, async () => {
          await at.later(at.now() + 12.5 * HOUR);
          await at.owner.caller.put("/api/v1/payments/rehearsal", { on: true });
        }, /After that Short costs/);
        await at.again(who);
        expect((await readHeld(who.port))[0]!.nextPrice).toBe(19);
        expect(flat(mail)).toContain("After that Short costs €19.00.");
        expect(flat(mail)).not.toContain("29.00");
      });
      it("what the next charge takes follows what was agreed: theirs, a new price they were told of, or another level's", async () => {
        const [from, to] = [await at.level("From", { price: "10.00" }), await at.level("To", { price: "15.00" })];
        const who = await at.member("pim", from);
        const is = async () => {
          const m = await contract(who);
          return { own: Number(m["own_price"]), next: m["next_price"] === null ? null : Number(m["next_price"]), moves: m["price_moves"] };
        };
        expect(await is()).toEqual({ own: 10, next: 10, moves: null });
        await at.set("levels", from["id"], { price: "12.00" });
        expect(await is()).toEqual({ own: 10, next: 10, moves: null });
        // The day the new price holds from is after the next renewal: that one still takes the old price.
        const { id } = (await at.owner.port.money(String((await contract(who))["id"])))!;
        const { settings } = ok(await at.owner.caller.get<{ data: { tables: { settings: { id: string; version: number; appKey: string } }[] } }>("/api/v1/payments/memberships")).data.tables.find((t) => t.settings.appKey === KEY)!;
        ok(await at.owner.caller.patch("/api/v1/payments/memberships/settings", { id: settings.id, version: settings.version, change: { priceConsent: "off" } }));
        await at.owner.port.act(id, { action: "move-price" });
        const row = await contract(who);
        const soon = Date.parse(String(row["price_moves_at"])) - Date.parse(String(row["renews_at"])) <= DAY;
        expect(await is()).toEqual({ own: 10, next: soon ? null : 10, moves: soon ? 1 : null });
        await who.port.memberships.change((await mine(who)).id, String(to["id"]), "renewal");
        expect(await is()).toEqual({ own: 10, next: null, moves: null });
      });
      it("whoever is banned gives back their place at an event to come", async () => {
        const who = await at.member("eva");
        const starts = at.now() + 2 * HOUR;
        const event = await at.make("events", { space_id: open, title: "One seat", starts_at: at.iso(starts), ends_at: at.iso(starts + HOUR), places: 1 });
        await at.set("events", event["id"], { state: "published" });
        expect((await at.write(who, "event_replies", { space_id: open, event_id: event["id"], state: "coming" })).status).toBeLessThan(300);
        await ban(at.owner.port, { id: who.id, admissionId: String((await at.admissionOf(who))["id"]) }, { one: null, reportId: null, removeWords: false }, { law: false, rule: "No advertising.", version: 1, reason: "For this test." }, null, null, "");
        await until(async () => (Number((await at.row("events", event["id"]))["coming"]) === 0 ? true : undefined), "the place to be free", 20_000, 500);
      });
      it("a renewal that a ban stopped, and that the team starts again, is on the owner's list", async () => {
        const who = await at.member("gus", harbour);
        const row = await contract(who);
        await ban(at.owner.port, { id: who.id, admissionId: String((await at.admissionOf(who))["id"]) }, { one: null, reportId: null, removeWords: false }, { law: false, rule: "No advertising.", version: 1, reason: "For this test." }, null, null, "");
        const listed = async () => { const { settle } = await readToday(at.owner.port); if (!settle.ok) throw new Error("not read"); return settle.value.out.find((o) => o.personId === who.id); };
        const one = (await listed())!;
        await settleOut(at.owner.port, one, await readOut(at.owner.port, one.membershipId), "stop", "");
        await settleOut(at.owner.port, one, null, "leave", "It runs out.");
        expect(await listed()).toBeUndefined();
        // They cannot take it back themselves; somebody of the team can.
        expect(reasonOf(await who.port.memberships.undoCancel((await mine(who)).id).catch((error: unknown) => error))).toBe("not-admitted");
        await at.owner.port.act((await at.owner.port.money(one.membershipId))!.id, { action: "undo-cancel" });
        const again = await until(async () => { const o = await listed(); return o?.renews === true ? o : undefined; }, "them to be listed again", 60_000, 500);
        expect(again).toMatchObject({ by: "banned", membershipId: String(row["id"]) });
      });
      it("the page sells nothing to whoever is shut out, whatever it still shows", async () => {
        const who = await at.member("out", undefined, true, true);
        const level = (await readShop(who.port)).levels.find((l) => l.id === String(harbour["id"]))!;
        await at.decide(who, "banned");
        expect((await order(who.port, { level, startNow: true, legalVersion: "1", locale: "en-US" })).to).toBe("out");
        expect((await at.rows("memberships")).filter((m) => String(m["person_id"]) === who.id)).toEqual([]);
      });
      it("with a notice, a day named just after what is paid is no end of the payments", async () => {
        const noticed = await at.level("A month's notice", { notice_months: 1 });
        const who = await at.member("not", undefined, true, true);
        await at.buys(who, noticed);
        const { id } = await mine(who);
        // A day into the second month: the notice then runs out a day after what is paid, and the day named comes just after that.
        await at.later(Date.parse(String((await contract(who))["last_to"]).slice(0, 10)) + 24 * 60 * MINUTE);
        const row = await until(async () => { const c = await contract(who); return Date.parse(String(c["last_to"])) > at.now() ? c : undefined; }, "the second month to be written down", 120_000, 500);
        // Three days after what is paid, or where a short month lies between, the first day the notice allows.
        const month = new Date(at.now());
        month.setUTCMonth(month.getUTCMonth() + 1);
        const day = new Date(Math.max(Date.parse(String(row["last_to"]).slice(0, 10)) + 3 * 24 * 60 * MINUTE, month.getTime())).toISOString().slice(0, 10);
        const wish = await letter(who, "ending", /cancelled/, async () =>
          ok(await at.owner.caller.post("/api/v1/payments/memberships/action", { id, action: "record-cancel", receivedAt: new Date(at.now()).toISOString(), kind: "ordinary", reason: null, endsOn: day, locale: "en-US" })));
        expect(String((await contract(who))["ends_at"]).slice(0, 10)).toBe(day);
        expect(flat(wish)).toMatch(/A payment that falls due before that day is still taken, and nothing after it\./);
        expect(flat(wish)).not.toMatch(/It ends with that|nothing is charged after it/);
      });
      it("with the privacy text alone published there are no terms, and nothing is sold", async () => {
        ok(await at.owner.caller.put(`/api/v1/legal/apps/${KEY}/drafts/privacy`, { body: "What we keep." }));
        ok(await at.owner.caller.post(`/api/v1/legal/apps/${KEY}/publish`, {}));
        const who = await at.member("lea", undefined, true, true);
        const shelf = await who.port.legal();
        expect(Object.keys(shelf.texts)).toEqual(["privacy"]);
        const level = (await readShop(who.port)).levels.find((l) => l.id === String(harbour["id"]))!;
        expect((await order(who.port, { level, startNow: true, legalVersion: shelf.version, locale: "en-US" })).to).toBe("texts");
      });
    });
});
