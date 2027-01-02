// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MemberApp } from "../../../app/MemberApp.tsx";
import { World } from "../../../data/sample/memory.ts";
import { withMoney } from "../../../data/join/money-testing.ts";
import { readGoing } from "../../../data/join/paying.ts";
import { want } from "../../../data/join/wanted.ts";
import { Refused } from "../../../data/core/port.ts";
import { app, EMPTY, refresh } from "../../../state/app.ts";
import type { MemberView } from "../../../surface-nav.ts";
import { clean, control, dialog, draw, field, has, press, settle, textOf, type } from "../../../testing/render.tsx";

const main = () => document.querySelector("main")!;
const says = (words: string) => expect(textOf(main())).toContain(words);
/** Both texts nobody sells without; `noWithdrawal` leaves one of them out. */
const TERMS = { body: "# Terms\n\nPaid in advance.\n\n1. One\n2. Two", language: "en-US" };
interface Asked { noWithdrawal?: boolean; as?: string; rest?: string | null; w?: World; stops?: boolean; way?: "provider" | "none"; locale?: string; terms?: string | null }
async function open(view: MemberView, { rest = null, w = new World(), locale, terms = "1", noWithdrawal = false, ...money }: Asked = {}) {
  const port = withMoney({ world: w, ...money });
  port.legal = async () => ({ version: terms, texts: { terms: TERMS, ...(noWithdrawal ? {} : { withdrawal_info: { ...TERMS, language: "fr" } }) } });
  app.set({ ...EMPTY, port, view, rest });
  await refresh();
  await draw(<MemberApp />, locale);
  return { port, w };
}
const settings = (values: Record<string, unknown>) => {
  const w = new World();
  w.patch("settings", w.list("settings")[0]!, values);
  return w;
};
beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/");
});
afterEach(async () => {
  await clean();
  vi.useRealTimers();
});

describe("what it is, and what it costs", () => {
  it("shows a visitor the levels with price, term and what each opens", async () => {
    const { w } = await open("home");
    says("A big table for people who draw");
    says("€19.00 a month");
    says("First 7 days free, then €19.00 a month until you cancel.");
    says("Cancel any month. 14 days to change your mind.");
    says("Prices include tax.");
    says("Open table, Tue 19 Jan, 19:00 in Berlin.");
    await press(control(main(), "Take Studio"));
    expect(app.get().view).toBe("join");
    expect(JSON.parse(localStorage.getItem("community-joining")!)).toMatchObject({ levelId: w.idOf("level:studio") });
  });
  it("offers no way in that is not there", async () => {
    await open("home", { w: settings({ joining: "invitation" }) });
    says("You need an invitation");
    expect(has(main(), /^Take /)).toBe(false);
    await open("home", { w: settings({ joining: "approval" }) });
    expect(has(main(), "Ask to join: Harbour")).toBe(true);
    says("Mara or Ben reads every request before you pay anything.");
  });
  it("says so while nothing can be bought", async () => {
    await open("levels", { way: "none" });
    says("Paying doesn't work at the moment.");
    expect(has(main(), /^Take /)).toBe(false);
    expect(has(main(), "Join for free")).toBe(true);
  });
  it("sells nothing without the terms and the text on withdrawing, and says so before anybody joins for it", async () => {
    await open("home", { noWithdrawal: true });
    says("You can join for free today.");
    says("Nothing is sold before they are.");
    expect(has(main(), /^Take /)).toBe(false);
    // Where nobody comes in for free either, there is nothing to join for.
    await open("home", { noWithdrawal: true, w: settings({ joining: "open", free_joining: false }) });
    says("You can't join just now");
  });
  it("offers no level that opens nothing, and says no tax where there is none", async () => {
    const w = settings({ vat_rate: 0 });
    w.rows.set("level_spaces", w.list("level_spaces").filter((r) => w.open("level_spaces", r)["level_id"] !== w.idOf("level:studio")));
    await open("levels", { w });
    expect(textOf([...main().querySelectorAll("article")].at(-1))).toContain("It opens no space yet, so it isn't sold.");
    expect([has(main(), "Take Harbour"), has(main(), "Take Studio")]).toEqual([true, false]);
    says("No tax is added: the price you see is what you pay.");
    expect(textOf(main())).not.toContain("include tax");
  });
  it("leads a member to paying, and somebody with a level to changing it", async () => {
    await open("levels", { as: "lucia" });
    await press(control(main(), "Take Harbour"));
    expect(app.get().view).toBe("pay");
    await open("levels", { as: "jonas" });
    says("You have this");
    await press(control(main(), "Change to Studio"));
    expect(app.get().view).toBe("membership");
    says("Change to Studio");
  });
});

describe("a community nobody can come into yet", () => {
  for (const view of ["home", "levels", "join"] as const)
    it(`${view}: says so before anybody types an address, and leaves no gap where the name would stand`, async () => {
      await open(view, { w: new World({ empty: true }) });
      says("You can't join just now");
      says("There is nothing to join yet. Come back later.");
      expect(textOf(main())).not.toMatch(/It costs nothing|What {1,2}keeps/);
      expect(main().querySelector("input")).toBeNull();
    });
  it("says of a level that it opens something, where the team names none of its spaces to visitors", async () => {
    const w = new World();
    for (const s of w.list("spaces")) w.patch("spaces", s, { on_shop: false });
    await open("levels", { w });
    says("It opens spaces that only its members see.");
    expect(has(main(), "Take Harbour")).toBe(true);
  });
});

describe("joining", () => {
  const signIn = async () => {
    await type(field(main(), "Your e-mail address"), "wanda@example.com");
    await press(control(main(), "Send me the link"));
    says("Look in your mail and open the link there.");
    await type(field(main(), /six digits/), "123456");
    expect(main().querySelector("[data-stay] .btn-p")).toBeNull();
    await press(control(main(), "Only this time"));
  };
  it("goes from an address to being in, with nothing ticked for anybody", async () => {
    const { w } = await open("join", { w: settings({ joining: "open" }) });
    await press(control(main(), "Send me the link"));
    says("Type your whole address");
    await signIn();
    says("Come in");
    expect([...main().querySelectorAll<HTMLInputElement>("input[type=checkbox]")].map((x) => x.checked)).toEqual([false, false]);
    await press(control(main(), "Join"));
    says("Type your name.");
    says("You have to be 18 or older to join.");
    says("Read the house rules and say you'll keep to them.");
    expect(w.list("admissions").some((a) => w.open("admissions", a)["person_id"] === app.get().me!.id)).toBe(false);
    await type(field(main(), "Your name"), "Wanda Fisk");
    for (const box of [...main().querySelectorAll<HTMLInputElement>("input[type=checkbox]")]) await press(box);
    await press(control(main(), "Join"));
    says("You're in, Wanda.");
    await press(control(main(), "Come in"));
    expect(app.get().me!.standing).toBe("active");
    expect(app.get().view).toBe("home");
  });
  it("goes on to the level they came for", async () => {
    const w = settings({ joining: "open" });
    want({ levelId: w.idOf("level:harbour") }, w.now);
    await open("join", { w });
    await signIn();
    await type(field(main(), "Your name"), "Wanda Fisk");
    for (const box of [...main().querySelectorAll<HTMLInputElement>("input[type=checkbox]")]) await press(box);
    await press(control(main(), "Join"));
    says("Nothing is paid yet.");
    await press(control(main(), "Go on to the level"));
    expect([app.get().view, app.get().rest]).toEqual(["pay", w.idOf("level:harbour")]);
    says("Harbour, by the month");
  });
  it("takes the code out of the link, and asks for one where it is needed", async () => {
    window.history.replaceState(null, "", "/join?code=ab-cd&x=1");
    await open("join", { w: settings({ joining: "invitation" }) });
    expect(field(main(), "Invitation code").value).toBe("ABCD");
    expect(window.location.search).toBe("?x=1");
    localStorage.clear();
    await open("join", { w: settings({ joining: "invitation" }) });
    await press(control(main(), "Send me the link"));
    says("Type the code from your invitation.");
  });
  it("lets them type the code again when it was not taken", async () => {
    await open("join", { w: settings({ joining: "invitation" }) });
    await type(field(main(), "Invitation code"), "WRONG");
    await signIn();
    await type(field(main(), "Your name"), "Wanda Fisk");
    for (const box of [...main().querySelectorAll<HTMLInputElement>("input[type=checkbox]")]) await press(box);
    await press(control(main(), "Join"));
    says("This code doesn't work.");
    await type(field(main(), "Invitation code"), "ferry-draws");
    expect(textOf(main())).not.toContain("This code doesn't work.");
    await press(control(main(), "Join"));
    says("You're in, Wanda.");
  });
  it("keeps nothing of somebody who is not 18", async () => {
    const { w } = await open("join", { w: settings({ joining: "open" }) });
    await signIn();
    await press(control(main(), "I'm not 18 yet"));
    says("Pencil Harbour is for adults");
    expect(w.list("people").some((p) => p["email"] === "wanda@example.com")).toBe(false);
  });
  it("says that it kept something when that is so", async () => {
    const { port } = await open("join", { w: settings({ joining: "open" }) });
    await signIn();
    port.forget = () => Promise.reject(new Refused(500, "INTERNAL", "no"));
    await press(control(main(), "I'm not 18 yet"));
    says("Your address could not be deleted just now.");
    port.forget = () => Promise.reject(new Refused(403, "PUBLIC_CODE_STEP_UP", "prove it"));
    await press(control(main(), "I'm not 18 yet"));
    expect(textOf(dialog())).toContain("A code of six digits is on its way to wanda@example.com.");
  });
  it("stays signed in only where somebody says so, and Enter chooses neither", async () => {
    const { port } = await open("join", { w: settings({ joining: "open" }) });
    const enter = vi.spyOn(port, "enter");
    await type(field(main(), "Your e-mail address"), "wanda@example.com");
    await press(control(main(), "Send me the link"));
    await press(control(main(), "Stay signed in on this device"));
    says("Type the six digits from the e-mail.");
    await type(field(main(), /six digits/), "123456");
    await act(async () => void main().querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(enter).not.toHaveBeenCalled();
    expect(textOf(document.activeElement)).toBe("Stay signed in on this device");
    await press(control(main(), "Stay signed in on this device"));
    expect(enter).toHaveBeenCalledWith({ email: "wanda@example.com", code: "123456" }, true);
  });
  it("gives the invitation code along for another device", async () => {
    await open("join", { w: settings({ joining: "invitation" }) });
    await type(field(main(), "Invitation code"), "ferry-draws");
    await type(field(main(), "Your e-mail address"), "wanda@example.com");
    await press(control(main(), "Send me the link"));
    says("you need your invitation code there: FERRYDRAWS");
  });
  it("names the time after too many tries", async () => {
    const { port } = await open("join", { w: settings({ joining: "open" }) });
    port.sendLink = () => Promise.reject(new Refused(429, "RATE_LIMITED", "slow", {}, 900));
    await type(field(main(), "Your e-mail address"), "wanda@example.com");
    await press(control(main(), "Send me the link"));
    says("Try again after 19:55.");
  });
});

describe("somebody who asked", () => {
  it("reads what they wrote, and can take it back", async () => {
    const { w } = await open("home", { as: "malte", w: settings({ joining: "approval" }) });
    says("Still being read");
    says("Mostly boats.");
    await press(control(main(), "Take my request back"));
    await press(control(dialog(), "Delete it all"));
    expect(app.get().me).toBeNull();
    expect(w.list("people").find((p) => p["@label"] === "person:malte")!["name"]).toBeNull();
  });
  it("who was refused reads the reason and until when it is kept", async () => {
    const w = settings({ joining: "approval" });
    const row = w.list("admissions").find((a) => w.open("admissions", a)["person_id"] === w.idOf("person:malte"))!;
    w.patch("admissions", row, { state: "refused", refusal_note: "We are full." });
    await open("home", { as: "malte", w });
    says("Not this time");
    says("We are full.");
    says("until Mon 12 Apr. Then they are deleted.");
  });
  it("with a code taken a while ago reads that the team looks at it, never that it lets nobody in", async () => {
    const w = settings({ joining: "invitation" });
    const row = w.list("admissions").find((a) => w.open("admissions", a)["person_id"] === w.idOf("person:malte"))!;
    w.patch("admissions", row, { asked_way: "invitation" });
    await open("home", { as: "malte", w });
    says("Still being read");
  });
  it("with a code taken a moment ago reads that it takes a moment", async () => {
    const w = settings({ joining: "invitation" });
    const row = w.list("admissions").find((a) => w.open("admissions", a)["person_id"] === w.idOf("person:malte"))!;
    w.patch("admissions", row, { asked_way: "invitation", created_at: new Date(w.now - 60_000).toISOString() });
    await open("home", { as: "malte", w });
    says("We'll mail you in a moment");
  });
  it("cannot pay before they are let in", async () => {
    const w = settings({ joining: "approval" });
    await open("pay", { as: "malte", w, rest: w.idOf("level:harbour") });
    says("First Mara or Ben says yes");
    expect(has(main(), "Order and pay")).toBe(false);
  });
  it("and was banned still reaches the decision, the contract and the data", async () => {
    await open("home", { as: "viktor" });
    says("Your access has ended");
    says("Harbour ends on");
    for (const way of ["Decisions about you", "Load my data", "Write to the team"]) expect(has(main(), way)).toBe(true);
  });
});

describe("check and pay", () => {
  const harbour = (w: World) => w.idOf("level:harbour");
  const studio = (w: World) => w.idOf("level:studio");
  it("says what is paid when, before and after the box is ticked", async () => {
    const w = new World();
    await open("pay", { as: "lucia", w, rest: studio(w) });
    const box = main().querySelector<HTMLInputElement>("input[type=checkbox]")!;
    expect(box.checked).toBe(false);
    says("Not ticked: then Studio starts on Wed 27 Jan.");
    says("€49.00 on Wed 27 Jan 2027");
    await press(box);
    says("€49.00 today");
    says("And each month until you cancel.");
    says("With tax. Sold by Pencil Harbour, Mara Lindqvist");
    expect(has(main(), "Order and pay")).toBe(true);
  });
  it("says that the free days begin at once either way", async () => {
    const w = new World();
    await open("pay", { as: "lucia", w, rest: harbour(w) });
    says("First 7 days free.");
    says("Then €19.00 on Tue 19 Jan 2027, and each month until you cancel.");
    says("you get everything back");
  });
  it("says when a joining fee is charged: with free days at once, before a later start perhaps", async () => {
    const w = new World();
    for (const l of w.list("levels")) w.patch("levels", l, { joining_fee: 10 });
    await open("pay", { as: "lucia", w, rest: harbour(w) });
    says("Then €19.00 on Tue 19 Jan 2027");
    says("The joining fee of €10.00 is charged today, once.");
    await press(control(main(), "Order and pay"));
    says("Then €19.00 on Tue 19 Jan 2027");
    says("The joining fee of €10.00 is charged with your order.");
    await clean();
    await open("pay", { as: "lucia", w: (() => { const fresh = new World(); for (const l of fresh.list("levels")) fresh.patch("levels", l, { joining_fee: 10 }); return fresh; })(), rest: studio(w) });
    says("€59.00 on");
    says("Some payment services charge that part today already.");
    await press(main().querySelector<HTMLInputElement>("input[type=checkbox]")!);
    says("€59.00 today");
    says("€10.00 of it is the joining fee, once.");
  });
  it("goes from the order to a level that is open, and takes the way back", async () => {
    const w = new World();
    const { port } = await open("pay", { as: "lucia", w, rest: harbour(w) });
    await press(main().querySelector<HTMLInputElement>("input[type=checkbox]")!);
    await press(control(main(), "Order and pay"));
    expect(app.get().view).toBe("membership");
    says("Harbour is open.");
    says("Free until Tue 19 Jan.");
    says("Then €19.00 on Tue 19 Jan 2027, and each month until you cancel.");
    // The sample sends no e-mail, so none is spoken of.
    expect(textOf(main())).not.toMatch(/mail/i);
    await press(control(main(), "Go to Feedback"));
    expect(app.get().view).toBe("space");
    expect(readGoing(port.now())).toBeNull();
  });
  it("orders nothing at a price that moved, and shows the new one", async () => {
    const w = new World();
    const { port } = await open("pay", { as: "lucia", w, rest: studio(w) });
    const real = await port.memberships.available();
    port.memberships.available = async () => ({ ...real, plans: real.plans.map((p) => ({ ...p, amount: "51.00" })) });
    await press(control(main(), "Order and pay"));
    says("The price changed while this page was open.");
    says("€51.00 on");
    expect((await port.memberships.mine()).memberships).toEqual([]);
  });
  it("says what stands in the way", async () => {
    const w = new World();
    const { port } = await open("pay", { as: "lucia", w, rest: studio(w) });
    port.memberships.start = () => Promise.reject(new Error("no line"));
    await press(control(main(), "Order and pay"));
    says("No answer came back. Press again: it stays one order.");
    await open("pay", { as: "lucia", rest: studio(w), noWithdrawal: true });
    says("Studio can't be bought yet");
    says("The terms and the text on withdrawing are not there to read yet.");
    expect(has(main(), "Order and pay")).toBe(false);
    await open("pay", { as: "lucia", rest: studio(w), way: "none" });
    says("Paying doesn't work just now");
    await open("pay", { as: "lucia", rest: "9999" });
    says("This level is not on sale");
    await open("pay", { as: "jonas", rest: studio(w) });
    says("You have another level already");
    await open("pay", { as: "jonas", rest: harbour(w) });
    says("You have Harbour already");
  });
  it("orders nothing for somebody shut out while the page was open, or who never said they are of age", async () => {
    const w = new World();
    const { port } = await open("pay", { as: "lucia", w, rest: studio(w) });
    const start = vi.spyOn(port.memberships, "start");
    const lucia = w.list("people").find((p) => p["@label"] === "person:lucia")!;
    w.patch("people", lucia, { adult: false });
    await press(control(main(), "Order and pay"));
    says("Say that you are, then order again.");
    await press(control(main(), "I am 18 or older"));
    expect(w.list("people").find((p) => p["@label"] === "person:lucia")!["adult"]).toBe(true);
    expect(textOf(main())).not.toContain("Say that you are");
    const row = w.list("admissions").find((a) => w.open("admissions", a)["person_id"] === w.idOf("person:lucia"))!;
    w.patch("admissions", row, { state: "banned" });
    await press(control(main(), "Order and pay"));
    says("Your access has ended");
    expect(start).not.toHaveBeenCalled();
  });
  it("asks for no early start where nothing could be owed for it", async () => {
    const w = new World();
    const { port } = await open("pay", { as: "lucia", w, rest: harbour(w) });
    says("I pay for the days after the free ones.");
    const real = await port.memberships.available();
    await clean();
    port.memberships.available = async () => ({ ...real, plans: real.plans.map((p) => ({ ...p, trialDays: 14 })) });
    await draw(<MemberApp />);
    says("Harbour opens as soon as you've ordered, with the free days first.");
    expect(main().querySelector("input[type=checkbox]")).toBeNull();
  });
  it("orders from a closed space, in a sheet, and leads back there", async () => {
    const w = new World();
    const feedback = w.list("spaces").find((x) => x["name"] === "Feedback")!;
    await open("space", { as: "lucia", w, rest: w.idOf(feedback["@label"]!) });
    await press(control(main(), "Look at Harbour"));
    expect(textOf(dialog())).toContain("Then €19.00 on Tue 19 Jan 2027");
    expect(dialog().querySelector<HTMLInputElement>("input[type=checkbox]")!.checked).toBe(false);
    await press(control(dialog(), "Order and pay"));
    expect(app.get().view).toBe("membership");
    says("Harbour is open.");
    await press(control(main(), "Go to Feedback"));
    expect([app.get().view, app.get().rest]).toEqual(["space", w.idOf(feedback["@label"]!)]);
  });
  it("opens the terms where they are, and says when one is only there in another language", async () => {
    const w = new World();
    await open("pay", { as: "lucia", w, rest: studio(w) });
    says("Paid in advance.");
    says("This text is only here in another language.");
  });
});

describe("back from the payment service", () => {
  it("without having paid, says that nothing was paid", async () => {
    const w = new World();
    const port = withMoney({ as: "lucia", world: w, stops: true });
    await port.memberships.start({ plan: w.idOf("level:studio"), way: "provider", legal: { version: "1", earlyStart: true } });
    window.history.replaceState(null, "", "/membership?left=1");
    await open("membership", { as: "lucia", w, stops: true });
    says("Nothing was paid");
    says("You are here for free, as before.");
    expect(window.location.search).toBe("");
    await press(control(main(), "Try again"));
    expect(app.get().view).toBe("pay");
  });
  it("waits for the confirmation, then opens by itself", async () => {
    const w = new World();
    const { port } = await open("pay", { as: "lucia", w, rest: w.idOf("level:studio"), stops: true });
    await press(main().querySelector<HTMLInputElement>("input[type=checkbox]")!);
    await press(control(main(), "Order and pay"));
    says("Your payment is being confirmed");
    const row = w.list("memberships").at(-1)!;
    w.patch("memberships", row, { status: "active", paid_through: "2027-02-12", renews_at: "2027-02-12T11:00:00Z" });
    await new Promise((r) => setTimeout(r, 3100));
    await settle();
    says("Studio is open.");
    expect((await port.memberships.mine()).memberships).toHaveLength(1);
  });
});
