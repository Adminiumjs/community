// @vitest-environment happy-dom
import type { PublicMembership } from "@adminiumjs/public-client";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Refused } from "../core/port.ts";
import { World } from "../sample/memory.ts";
import { MAILS, readAccount, readDevices, readNotices, readThread, readThreads, setMail, writeToTeam } from "./account.ts";
import { sendCancel, sendWithdrawal } from "./forms.ts";
import { hand, take } from "./handover.ts";
import { join, nameProblem, readRequest } from "./joining.ts";
import { leaveForGood } from "../core/leave.ts";
import { hadTrial, inOrder, lastDay, mailed, readHeld, receiptsOf, stands, type MailLine, type PaidPeriod } from "./membership.ts";
import { withMoney } from "./money-testing.ts";
import { columnsOf, levelOf, noOrder, readNextOpen, readQuestions, readRules, readShop, readTeam, wayOf } from "./offer.ts";
import { comingFrom, forgetGoing, order, readGoing, reasonOf, refusedOf, remember, type Order } from "./paying.ts";
import { codeOf, forgetWanted, want, wanted } from "./wanted.ts";
import { giveBack, mayWithdraw, withdrawUntil } from "./withdraw.ts";

beforeEach(() => localStorage.clear());
const settings = (w: World, values: Record<string, unknown>) => w.patch("settings", w.list("settings")[0]!, values);
const newcomer = async (joining: string, w = new World()) => {
  settings(w, { joining });
  const port = withMoney({ world: w });
  await port.enter({ email: "wanda@example.com", code: "123456" }, false);
  return { port, w, id: String((await port.page("people")).rows[0]!["id"]) };
};
const FORM = { name: " Wanda Fisk ", answers: {}, rulesVersion: 1, code: null, levelId: null, weekly: null };

describe("the shop", () => {
  it("names the levels with what each opens, and the price of today", async () => {
    const w = new World();
    const shop = await readShop(withMoney({ world: w }));
    expect(shop.levels.map((l) => [l.name, l.price, l.period, l.trialDays, l.opens.map((s) => s.name)])).toEqual([["Harbour", 19, "month", 7, ["Feedback", "Recordings"]], ["Studio", 49, "month", 0, ["Feedback", "Recordings", "Studio Rounds"]], ["Harbour", 190, "year", 0, ["Feedback", "Recordings"]]]);
    expect(shop.free.map((s) => s.name)).toEqual(["Hello", "The Pier", "Announcements"]);
    expect(shop.way).toBe("provider");
    // What a list was loaded with does not count where Adminium charges something else.
    const port = withMoney({ world: w });
    const real = await port.memberships.available();
    port.memberships.available = async () => ({ ...real, plans: real.plans.map((p) => ({ ...p, amount: "21.00", joiningFee: "5.00" })) });
    expect((await readShop(port)).levels[0]).toMatchObject({ price: 21, joiningFee: 5 });
  });
  it("sells nothing while Adminium can't say how it is paid", async () => {
    const port = withMoney({ way: "none" });
    expect((await readShop(port)).way).toBeNull();
    port.memberships.available = () => Promise.reject(new Error("away"));
    expect(await readShop(port)).toMatchObject({ way: null, ukRules: false });
    expect([wayOf({ provider: false, link: true, trial: true }), wayOf({ provider: false, link: false, trial: true })]).toEqual(["link", "trial"]);
  });
  it("puts a level by the month and by the year side by side", () => {
    const row = (id: string, name: string, period: string, n = 1) => levelOf({ id, name, period, period_count: n });
    const [a, b, c] = columnsOf([row("1", "Harbour", "month"), row("2", "Studio", "month"), row("3", "Harbour", "year")]);
    expect([a?.month?.id, a?.year?.id, b?.month?.id, b?.year, c]).toEqual(["1", "3", "2", null, undefined]);
    expect(columnsOf([row("1", "Harbour", "month", 3), row("2", "Harbour", "month")]).map((x) => [x.other?.id, x.month?.id])).toEqual([["1", undefined], [undefined, "2"]]);
  });
  it("tells a visitor of the next open evening, the team, the questions and the rules", async () => {
    const port = withMoney();
    expect((await readNextOpen(port))?.title).toBe("Open table");
    expect((await readTeam(port)).map((m) => m.name)[0]).toMatch(/^Mara/);
    expect((await readQuestions(port)).length).toBe(1);
    expect((await readRules(port))?.version).toBe(1);
  });
});

describe("joining", () => {
  it("lets somebody in at once where anybody may join, with one card however often it is pressed", async () => {
    const { port, w, id } = await newcomer("open");
    expect(await join(port, id, FORM, "open", 0)).toBe("in");
    expect(await join(port, id, FORM, "open", 0)).toBe("in");
    expect(w.list("admissions").filter((a) => w.open("admissions", a)["person_id"] === id)).toHaveLength(1);
    expect((await port.page("my_card")).rows).toHaveLength(1);
    expect((await port.page("my_card")).rows[0]!["name"]).toBe("Wanda Fisk");
  });
  it("waits for the team, with the answer and the level that was wished for", async () => {
    const { port, id } = await newcomer("approval");
    const [question] = await readQuestions(port);
    const [level] = (await readShop(port)).levels;
    expect(await join(port, id, { ...FORM, answers: { [question!.id]: " Boats. " }, levelId: level!.id }, "approval", 0)).toBe("waiting");
    expect(await readRequest(port)).toMatchObject({ way: "approval", levelId: level!.id, answers: [{ question: question!.question, answer: "Boats." }], refusedAt: null, keptUntil: null });
  });
  it("says so when a code lets nobody in", async () => {
    const { port, id } = await newcomer("invitation");
    expect(await join(port, id, { ...FORM, code: "NOPE" }, "invitation", 0)).toBe("code");
    expect(await readRequest(port)).toBeNull();
    // Where the team decides, the request goes without it.
    expect(await join(port, id, { ...FORM, code: "NOPE" }, "approval", 0)).toBe("waiting");
  });
  it("never says that an invitation Adminium took lets nobody in, only that it takes a moment", async () => {
    const { port, id, w } = await newcomer("invitation");
    const make = port.make;
    port.make = async (door, values, children) => {
      const row = await make(door, values, children);
      if (door === "ask") w.patch("admissions", w.list("admissions").at(-1)!, { state: "applied" });
      return row;
    };
    expect(await join(port, id, { ...FORM, code: "FERRYDRAWS" }, "invitation", 0)).toBe("slow");
  });
  it("lets in at once with an invitation that works", async () => {
    const { port, id } = await newcomer("invitation");
    expect(await join(port, id, { ...FORM, code: "FERRYDRAWS" }, "invitation", 0)).toBe("in");
  });
  it("lets go of a level that went off the shop meanwhile", async () => {
    const { port, id } = await newcomer("open");
    expect(await join(port, id, { ...FORM, levelId: "99999" }, "open", 0)).toBe("in");
    expect((await readRequest(port))?.levelId).toBeNull();
  });
  it("says that it takes a moment when nobody wrote it down", async () => {
    const { port, id, w } = await newcomer("approval");
    expect(await join(port, id, FORM, "open", 0)).toBe("slow");
    const row = w.list("admissions").find((a) => w.open("admissions", a)["person_id"] === id)!;
    w.patch("admissions", row, { state: "refused", refused_at: "2027-01-12T10:00:00Z", refusal_note: "Not this time." });
    expect(await readRequest(port)).toMatchObject({ note: "Not this time.", keptUntil: "2027-04-12T18:40:00.000Z" });
  });
  it("takes a name and no phone number", () => {
    expect([nameProblem("  "), nameProblem("Bo 0171 555"), nameProblem("Bo 1999")]).toEqual(["missing", "digits", null]);
  });
});

describe("what somebody came for", () => {
  it("is kept for three days, and a code is a code however it is typed", () => {
    want({ levelId: "3" }, 0);
    want({ code: codeOf("abcd-ef 12") }, 1000);
    expect(wanted(2000)).toEqual({ levelId: "3", code: "ABCDEF12" });
    expect(wanted(4 * 86_400_000)).toEqual({ levelId: null, code: null });
    forgetWanted();
    expect(wanted(2000)).toEqual({ levelId: null, code: null });
    expect(codeOf(" - ")).toBeNull();
    localStorage.setItem("community-joining", "{");
    expect(wanted()).toEqual({ levelId: null, code: null });
  });
  it("is handed over once", () => {
    hand({ what: "change", levelId: "3" });
    expect(take("cancel")).toBeNull();
    expect(take("change")).toEqual({ what: "change", levelId: "3" });
    expect(take("change")).toBeNull();
  });
});

describe("ordering", () => {
  const about = async (as = "lucia", options = {}, w = new World()) => {
    const port = withMoney({ as, world: w, ...options });
    const { levels } = await readShop(port);
    const what: Order = { level: levels[1]!, startNow: true, legalVersion: "1", locale: "de-DE" };
    const rows = () => w.list("memberships").filter((m) => w.open("memberships", m)["person_id"] === w.idOf(`person:${as}`));
    return { port, w, what, levels, rows };
  };
  it("sends one order for two presses, and finds the same one again", async () => {
    const { port, what, rows } = await about("lucia", { stops: true });
    const start = vi.spyOn(port.memberships, "start");
    const [a, b] = await Promise.all([order(port, what), order(port, what)]);
    expect(a).toEqual({ to: "page", url: "sample:left" });
    expect(b).toBe(a);
    expect(start).toHaveBeenCalledOnce();
    expect(start.mock.calls[0]![0]).toMatchObject({ way: "provider", locale: "de-DE", legal: { version: "1", earlyStart: true } });
    await order(port, what);
    expect(rows()).toHaveLength(1);
    expect(readGoing(port.now())).toMatchObject({ levelId: what.level.id });
  });
  it("orders nothing when the price moved while the page was open", async () => {
    const { port, what, rows } = await about();
    expect(await order(port, { ...what, level: { ...what.level, price: 45 } })).toEqual({ to: "changed", was: { price: 45, trialDays: 0 }, now: { price: 49, trialDays: 0 } });
    expect(rows()).toHaveLength(0);
  });
  it("never sells a second level beside one that runs", async () => {
    const { port, what, levels } = await about("jonas");
    expect((await order(port, what)).to).toBe("other");
    expect((await order(port, { ...what, level: levels[0]! })).to).toBe("have");
  });
  it("speaks of a payment page that is still open, and goes on when told to", async () => {
    const { port, what, levels } = await about("lucia", { stops: true });
    await order(port, { ...what, level: levels[0]! });
    expect((await order(port, what)).to).toBe("open");
    expect((await order(port, { ...what, anyway: true })).to).toBe("page");
  });
  it("sells nothing without terms, without a service, or off the shelf", async () => {
    const { port, what } = await about();
    // A page that was loaded with other terms, or none, reads them first.
    expect((await order(port, { ...what, legalVersion: null })).to).toBe("terms");
    const { version, texts } = await port.legal();
    for (const kind of ["terms", "withdrawal_info"] as const) {
      const less = await about();
      less.port.legal = async () => ({ version, texts: { ...texts, [kind]: undefined } });
      expect((await order(less.port, less.what)).to).toBe("texts");
      const shop = await readShop(less.port);
      expect(shop.levels.map((l) => noOrder(shop, l))).toEqual(["texts", "texts", "texts"]);
    }
    const w = new World();
    w.rows.set("level_spaces", []);
    expect((await order((await about("lucia", {}, w)).port, what)).to).toBe("empty");
    expect((await order(port, { ...what, level: { ...what.level, id: "9999" } })).to).toBe("gone");
    const none = await about("lucia", { way: "none" });
    expect((await order(none.port, none.what)).to).toBe("away");
  });
  it("sells nothing to somebody who is not in, or never said that they are of age", async () => {
    const { port, what, w } = await about("viktor");
    expect((await order(port, what)).to).toBe("out");
    const lucia = await about("lucia", {}, w);
    w.patch("people", w.list("people").find((p) => p["@label"] === "person:lucia")!, { adult: false });
    expect((await order(lucia.port, what)).to).toBe("adult");
    expect(lucia.rows()).toHaveLength(0);
  });
  it("tells what Adminium said no to", async () => {
    const { port, what } = await about();
    const says = async (status: number, code: string, params: Record<string, unknown> = {}) => {
      port.memberships.start = () => Promise.reject(Object.assign(new Error("no"), { status, code, params, retryAfterSeconds: null }));
      return order(port, what).then((o) => o.to, (e: unknown) => e);
    };
    expect(await says(409, "PUBLIC_MEMBERSHIP_REFUSED", { reason: "service-away" })).toBe("away");
    expect(await says(409, "LEGAL_VERSION_OLD")).toBe("terms");
    expect(await says(429, "RATE_LIMITED")).toBe("tooMany");
    expect(await says(404, "NOT_FOUND")).toBe("gone");
    expect(await says(500, "INTERNAL")).toBeInstanceOf(Refused);
    port.memberships.start = () => Promise.reject(new Error("no line"));
    await expect(order(port, what)).rejects.toThrow("no line");
    // The other tab was faster.
    let asked = 0;
    const mine = port.memberships.mine;
    const theirs = { id: "7", plan: what.level.id, status: "active", startedAt: "2027-01-12T10:00:00Z" } as PublicMembership;
    port.memberships.mine = async () => (asked++ === 0 ? mine() : { member: true, memberships: [theirs] });
    expect(await says(409, "PUBLIC_MEMBERSHIP_REFUSED", { reason: "already-a-member" })).toBe("have");
    // Or it has only just asked, and its payment page is being made: the same page a moment later, never "you have this".
    port.memberships.mine = async () => ({ member: true, memberships: [{ ...theirs, status: "pending" }] });
    let starts = 0;
    port.memberships.start = () => (starts++ === 0 ? Promise.reject(new Refused(409, "PUBLIC_MEMBERSHIP_REFUSED", "x", { reason: "already-a-member" })) : Promise.resolve({ id: "7", next: "page" as const, url: "https://pay.example/7", startsAt: null }));
    expect([await order(port, what), starts]).toEqual([{ to: "page", url: "https://pay.example/7" }, 2]);
  });
  it("knows the reason of a refusal, and leaves other errors as they are", () => {
    expect(reasonOf({ status: 409, code: "X", params: { reason: "not-now" } })).toBe("not-now");
    expect(reasonOf(new Error("x"))).toBeNull();
    const e = new Error("x");
    expect(refusedOf(e)).toBe(e);
  });
  it("remembers for a day where they came from", () => {
    comingFrom("12", 0);
    remember({ id: "7", levelId: "3", at: 5 });
    expect(readGoing(10)).toEqual({ id: "7", levelId: "3", at: 5, space: "12" });
    expect(readGoing(2 * 86_400_000)).toBeNull();
    comingFrom(null, 0);
    expect(readGoing(0)).toBeNull();
    remember({ id: "7", levelId: "3", at: 5 });
    forgetGoing();
    expect(readGoing(5)).toBeNull();
  });
});

describe("a membership", () => {
  it("comes with its level, what was paid and the offer as it was sold", async () => {
    const [h] = await readHeld(withMoney({ as: "jonas" }));
    expect(h).toMatchObject({ name: "Harbour", price: 19, nextPrice: 19, period: "month", next: null, earlyStart: true });
    expect(receiptsOf(h!).map((p) => [p.from, p.amount])).toEqual([["2026-12-28", 19], ["2026-11-28", 19]]);
    expect(h!.sold).toMatchObject({ name: "Harbour", price: 19 });
    expect(await readHeld(withMoney({ as: "lucia" }))).toEqual([]);
  });
  it("knows the price of a level booked for the next payment", async () => {
    const port = withMoney({ as: "noor" });
    const { levels } = await readShop(port);
    const [m] = (await port.memberships.mine()).memberships;
    await port.memberships.change(m!.id, levels[0]!.id, "renewal");
    expect((await readHeld(port))[0]).toMatchObject({ nextPrice: 19, price: 49, next: { name: "Harbour" } });
  });
  it("says the last day it is open", () => {
    expect(lastDay("2027-01-28T23:00:00Z", "Europe/Berlin")).toBe("2027-01-28");
    expect(lastDay("2027-01-28T11:00:00Z", "Europe/Berlin")).toBe("2027-01-28");
  });
  it("puts what runs before what ended", () => {
    const m = (id: string, status: string, startedAt: string) => ({ id, status, startedAt }) as PublicMembership;
    const all = [m("1", "ended", "2026-01-01"), m("2", "pending", "2026-06-01"), m("3", "active", "2026-02-01"), m("4", "ended", "2026-03-01")];
    expect(inOrder(all).map((x) => x.id)).toEqual(["3", "2", "4", "1"]);
    expect(all.filter(stands).map((x) => x.id)).toEqual(["3"]);
  });
  it("knows whether the free days were had", async () => {
    expect([await hadTrial(withMoney({ as: "elif" })), await hadTrial(withMoney({ as: "jonas" })), await hadTrial(withMoney())]).toEqual([true, false, false]);
  });
});

describe("what a withdrawal gives back", () => {
  const DAY = 86_400_000;
  const start = Date.parse("2027-01-06T11:00:00Z");
  const mine = { paidThrough: "2027-02-06T11:00:00Z", startedAt: "2027-01-06T11:00:00Z", startsAt: null, coolingOffUntil: null };
  const p = (amount: number, more: Partial<PaidPeriod> = {}): PaidPeriod => ({ id: "1", ref: null, level: "Studio", kind: "period", from: "2027-01-06", to: "2027-02-06", amount, due: 0, back: 0, state: "paid", ...more });
  it("counts the days used only for somebody who asked to start at once", () => {
    expect(giveBack(mine, [p(49)], true, start + 6 * DAY)).toEqual({ back: 39.51, paid: 49, used: { days: 6, of: 31 } });
    expect(giveBack(mine, [p(49)], false, start + 6 * DAY)).toEqual({ back: 49, paid: 49, used: null });
  });
  it("gives a joining fee back whole, a difference by its own days, and nothing for what was not paid", () => {
    const sum = giveBack(mine, [p(5, { kind: "fee" }), p(19), p(10, { kind: "difference", from: "2027-01-27" }), p(9, { state: "refunded" }), p(0, { kind: "trial" })], true, start + 21 * DAY);
    expect(sum).toEqual({ back: 5 + 6.12 + 10, paid: 34, used: { days: 21, of: 31 } });
    expect(giveBack(mine, [], true, start)).toEqual({ back: 0, paid: 0, used: null });
  });
  it("gives back only the renewed time where that is what is withdrawn from", () => {
    const later = { ...mine, startedAt: "2026-01-06T11:00:00Z", coolingOffUntil: "2027-01-20T11:00:00Z" };
    expect(giveBack(later, [p(49, { from: "2026-12-06", to: "2027-01-06" }), p(49)], false, start + 6 * DAY).back).toBe(39.51);
  });
  it("counts one that ended before to that day, less what was given back since, and offers it only where nobody withdrew", () => {
    const ended = { ...mine, status: "ended" as const, endsAt: "2027-01-10T11:00:00Z", paidThrough: "2027-01-10T11:00:00Z" };
    expect(giveBack(ended, [p(49)], true, start + 9 * DAY)).toEqual({ back: 42.67, paid: 49, used: { days: 4, of: 31 } });
    expect(giveBack(ended, [p(49, { back: 40 })], true, start + 9 * DAY).back).toBe(2.67);
    const held = { mine: { ...ended, actions: ["withdraw"] } as unknown as PublicMembership };
    expect(mayWithdraw({ ...held, declared: null })).toBe("2027-01-20T11:00:00.000Z");
    expect(mayWithdraw({ ...held, declared: { at: "2027-01-10T10:00:00Z", sum: 42.67, late: false } })).toBeNull();
    expect(mayWithdraw({ ...held, declared: { at: "2027-01-12T10:00:00Z", sum: null, late: false } })).not.toBeNull();
  });
  it("names the last moment for it, and none once Adminium offers it no more", () => {
    expect(withdrawUntil({ ...mine, actions: ["withdraw"] })).toBe("2027-01-20T11:00:00.000Z");
    expect(withdrawUntil({ ...mine, startsAt: "2027-01-21T00:00:00Z", actions: ["withdraw"] })).toBe("2027-01-21T00:00:00.000Z");
    expect(withdrawUntil({ ...mine, actions: [] })).toBeNull();
  });
});

describe("the account", () => {
  it("switches one kind of e-mail", async () => {
    const port = withMoney({ as: "jonas" });
    const mine = await readAccount(port);
    expect(Object.keys(mine!.mails)).toEqual([...MAILS]);
    await setMail(port, mine!.id, "event_mails", !mine!.mails.event_mails);
    expect((await readAccount(port))!.mails.event_mails).toBe(!mine!.mails.event_mails);
  });
  it("goes on with the same thread when the words did not arrive the first time", async () => {
    const port = withMoney({ as: "jonas" });
    const before = (await readThreads(port)).length;
    const make = port.make;
    port.make = (door, values) => (door === "answer_team" ? Promise.reject(new Error("no line")) : make(door, values));
    await expect(writeToTeam(port, "Hello", "First try")).rejects.toThrow("no line");
    port.make = make;
    const id = await writeToTeam(port, "Hello", "Second try");
    expect(await readThreads(port)).toHaveLength(before + 1);
    expect(await readThread(port, id)).toMatchObject({ thread: { subject: "Hello", state: "open" }, messages: [{ body: "Second try", fromTeam: false }] });
    expect(await readThread(port, "0")).toBeNull();
  });
  it("lists the changes to what they bought, the newest first", async () => {
    const w = new World();
    for (const title of ["One", "Two"]) {
      w.now += 60_000;
      const notice = w.insert("change_notices", { title, body: "Less.", worse: true, effective_on: "2027-03-01", leave_until: "2027-03-31", state: "sent" });
      w.insert("notice_levels", { notice_id: w.idOf(notice["@label"]!), level_id: w.idOf("level:harbour") });
    }
    expect((await readNotices(withMoney({ as: "jonas", world: w }))).map((n) => [n.title, n.worse, n.leaveUntil])).toEqual([["Two", true, "2027-03-31"], ["One", true, "2027-03-31"]]);
    expect(await readNotices(withMoney({ as: "lucia", world: w }))).toEqual([]);
  });
  it("lists the devices, this one first", async () => {
    const port = withMoney({ as: "jonas" });
    const devices = [{ id: "1", label: "Firefox on Windows", lastUsedAt: 5, current: false }, { id: "2", label: null, lastUsedAt: 9, current: false }, { id: "3", label: null, lastUsedAt: 1, current: true }];
    expect((await readDevices(Object.assign({}, port, { devices: async () => devices }))).map((d) => d.id)).toEqual(["3", "2", "1"]);
  });
  it("leaves posts there for whoever wants that, and takes them along for whoever does not", async () => {
    const port = withMoney({ as: "lucia" });
    const forget = vi.spyOn(port, "forget");
    expect(await leaveForGood(port, "leave")).toEqual({ may: true });
    expect(forget).toHaveBeenCalledWith("leave");
    expect(await leaveForGood(withMoney({ as: "jonas" }), "take")).toMatchObject({ may: false, why: "runs" });
  });
});

describe("the forms without a sign-in", () => {
  const who = { name: " Jonas ", email: "jonas@example.com " };
  it("send a cancellation, with a reason only for a serious one", async () => {
    const port = withMoney();
    const sent = vi.spyOn(port.memberships, "cancelForm");
    expect(await sendCancel(port, { ...who, kind: "ordinary", reason: "left over", plan: null, endsOn: null }, "de-DE")).toMatchObject({ to: "j…@example.com" });
    expect(sent.mock.calls[0]![0]).toEqual({ kind: "ordinary", name: "Jonas", email: "jonas@example.com", locale: "de-DE" });
    await sendCancel(port, { ...who, kind: "extraordinary", reason: "Moved", plan: "3", endsOn: "2027-02-01" }, "de-DE");
    expect(sent.mock.calls[1]![0]).toMatchObject({ reason: "Moved", plan: "3", endsOn: "2027-02-01" });
    await expect(sendCancel(withMoney({ offline: true }), { ...who, kind: "ordinary", reason: "", plan: null, endsOn: null }, "en-US")).rejects.toThrow();
  });
  it("send a withdrawal", async () => {
    const port = withMoney();
    await sendWithdrawal(port, { ...who, contract: "Harbour" }, "en-US", "key-1");
    expect(port.world.list("withdrawal_notices").at(-1)).toMatchObject({ name: "Jonas", order_ref: "Harbour", scope: "all", client_key: "key-1" });
  });
});

describe("an e-mail a page may speak of", () => {
  const line = (status: string, more: Partial<MailLine> = {}): MailLine => ({ kind: "ending", membershipId: "7", status, at: "2027-01-10T10:00:00Z", ...more });
  it("is one about this membership that was written, and not one that never went", () => {
    expect(mailed([line("sent")], "ending", "7")).toBe("sent");
    expect(mailed([line("queued")], "ending", "7")).toBe("coming");
    expect([mailed([line("skipped"), line("failed")], "ending", "7"), mailed([line("sent")], "ending", "8"), mailed([line("sent")], "withdrawn", "7"), mailed([line("sent", { membershipId: null })], "ending", null)]).toEqual([null, null, null, null]);
  });
  it("is not the one about the first time, when it was cancelled twice", () => {
    expect(mailed([line("sent")], "ending", "7", "2027-01-12T09:00:00Z")).toBeNull();
    expect(mailed([line("sent"), line("sent", { at: "2027-01-12T09:00:02Z" })], "ending", "7", "2027-01-12T09:00:00Z")).toBe("sent");
  });
});
