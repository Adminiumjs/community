// @vitest-environment happy-dom
import type { PublicMembership } from "@adminiumjs/public-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MemberApp } from "../../../app/MemberApp.tsx";
import { Refused } from "../../../data/core/port.ts";
import { mayRunOn } from "../../../data/join/membership.ts";
import { withMoney } from "../../../data/join/money-testing.ts";
import { World } from "../../../data/sample/memory.ts";
import { languageStore } from "../../../i18n/locale.ts";
import { app, EMPTY, refresh } from "../../../state/app.ts";
import type { MemberView } from "../../../surface-nav.ts";
import { clean, control, dialog, draw, field, has, press, textOf, type } from "../../../testing/render.tsx";

const main = () => document.querySelector("main")!;
const says = (words: string) => expect(textOf(main())).toContain(words);
async function open(view: MemberView, as: string | null, { rest = null, w = new World(), mine }: { rest?: string | null; w?: World; /** What Adminium says of the membership otherwise. */ mine?: Partial<PublicMembership> } = {}) {
  const port = withMoney({ world: w, as });
  if (mine !== undefined) {
    const real = port.memberships.mine;
    port.memberships.mine = async () => ({ member: true, memberships: (await real()).memberships.map((m) => ({ ...m, ...mine })) });
  }
  app.set({ ...EMPTY, port, view, rest });
  await refresh();
  await draw(<MemberApp />);
  return { port, w };
}
beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/");
});
afterEach(clean);

describe("one's membership", () => {
  it("says the next payment, what it opens, and what was paid", async () => {
    await open("membership", "jonas");
    says("Next payment€19.00on Thu 28 Jan");
    says("Feedback");
    says("28 Dec 2026€19.00");
    says("Sold to you on 21 Nov 2026: €19.00 a month with tax, until you cancel.");
    says("The payment service keeps the details, Pencil Harbour never sees them.");
  });
  it("is cancelled in two presses, without a word to hold anybody back, and taken back in one", async () => {
    const { port } = await open("membership", "jonas");
    await press(control(main(), "Cancel"));
    expect(textOf(dialog())).toContain("Harbour ends on Thu 28 Jan. Until then nothing changes.");
    expect([...dialog().querySelectorAll("button")].map(textOf).filter((x) => x !== "")).toEqual(["Cancel Harbour", "Keep it"]);
    await press(control(dialog(), "Cancel Harbour"));
    says("Cancelled. Harbour ends on Thu 28 Jan.");
    await type(main().querySelector("textarea"), "More evenings.");
    await press(control(main(), "Send"));
    says("Thank you. The team reads it.");
    await press(control(main(), "Undo"));
    says("Next payment");
    expect((await port.memberships.mine()).memberships[0]!.status).toBe("active");
  });
  it("says that payments go on where a cancel ends it later than what is paid, and never that nothing is charged", async () => {
    await open("membership", "jonas", { mine: { paidThrough: "2027-01-28T11:00:00Z", cancelTakesAt: "2027-11-28T11:00:00Z" } });
    await press(control(main(), "Cancel"));
    expect(textOf(dialog())).toContain("Harbour ends on Sun 28 Nov. A payment that falls due before that day is still taken.");
    expect(textOf(dialog())).not.toContain("nothing changes");
  });
  it("says that a minimum term may hold them, where the end named is only that of the paid period", async () => {
    const level = (minimum: number) => ({ id: "1", minimum, every: 1, period: "month" }) as never;
    const mine = (more: object) => ({ status: "cancelling", startedAt: "2026-11-28T11:00:00Z", paidThrough: "2027-01-28T11:00:00Z", trialEndsAt: null, endsAt: "2027-01-28T11:00:00Z", ...more }) as never;
    expect([0, 2, 12].map((n) => mayRunOn({ mine: mine({}), level: level(n) }))).toEqual([false, false, true]);
    // The end of the term is named, or it is over: nothing is open.
    expect(mayRunOn({ mine: mine({ endsAt: "2027-11-28T11:00:00Z" }), level: level(12) })).toBe(false);
    expect(mayRunOn({ mine: mine({ status: "ended" }), level: level(12) })).toBe(false);
  });
  it("says it under the day it ends", async () => {
    const w = new World();
    const level = w.list("levels").find((l) => l["name"] === "Harbour")!;
    level["minimum_periods"] = 12;
    await open("membership", "jonas", { w, mine: { status: "cancelling", startedAt: "2026-12-28T11:00:00Z", paidThrough: "2027-01-28T11:00:00Z", endsAt: "2027-01-28T11:00:00Z", renewsAt: null, actions: ["undo-cancel"] } });
    says("Cancelled. Harbour ends on Thu 28 Jan. This level has a minimum term. If it still holds you, the membership goes on to the end of that term, and so do the payments.");
  });
  it("says so of free days too, where a minimum term holds them", async () => {
    await open("membership", "jonas", { mine: { status: "trialing", paidThrough: null, trialEndsAt: "2027-01-20T11:00:00Z", renewsAt: "2027-01-20T11:00:00Z", cancelTakesAt: "2027-11-28T11:00:00Z" } });
    await press(control(main(), "Cancel"));
    expect(textOf(dialog())).toContain("A payment that falls due before that day is still taken.");
    expect(textOf(dialog())).not.toContain("you pay nothing");
  });
  it("keeps the membership when the cancel did not go through", async () => {
    const { port } = await open("membership", "jonas");
    port.memberships.cancel = () => Promise.reject(new Refused(409, "PUBLIC_MEMBERSHIP_REFUSED", "x", { reason: "service-away" }));
    await press(control(main(), "Cancel"));
    await press(control(dialog(), "Cancel Harbour"));
    expect(textOf(dialog())).toContain("The payment service doesn't answer just now. Nothing changed.");
  });
  it("shows the sum of a withdrawal first, and gives it back", async () => {
    const { port } = await open("membership", "noor");
    says("Change your mind: 14 days, until Wed 20 Jan");
    says("You would get €37.93 back today.");
    says("Next payment: €49.00 on Sat 6 Feb");
    await press(control(main(), "Withdraw"));
    says("You paid €49.00 on Wed 6 Jan and used 7 of 31 days.");
    says("This stays yours, for free: Hello, The Pier, and Announcements.");
    await press(control(main(), "Withdraw now"));
    says("You have withdrawn from Studio");
    expect((await port.memberships.mine()).memberships[0]!.status).toBe("ended");
    // Declared first, and no e-mail told of that was not written.
    expect((await port.all("withdrawals")).length).toBe(1);
    expect(textOf(main())).not.toMatch(/mail/i);
    await press(control(main().querySelector(".row.wrap")!, "Your membership"));
    says("You withdrew from Studio on Tue 12 Jan.");
    says("€37.93 went back the way it came.");
    says("€37.93 given back");
  });
  it("keeps a withdrawal on record when the payment service is away, with its sum, and ends it by itself the same day", async () => {
    const { port } = await open("membership", "noor");
    const real = port.memberships.withdraw;
    port.memberships.withdraw = () => Promise.reject(new Refused(409, "PUBLIC_MEMBERSHIP_REFUSED", "x", { reason: "service-away" }));
    await press(control(main(), "Withdraw"));
    await press(control(main(), "Withdraw now"));
    says("Your withdrawal is on record");
    says("€37.93 goes back the way it came.");
    says("you need not press again");
    expect(has(main(), "Withdraw now")).toBe(false);
    // Still said when they come back, and nothing asks them to press.
    await refresh();
    await draw(<MemberApp />);
    says("You withdrew from Studio on Tue 12 Jan");
    says("€37.93 goes back the way it came.");
    expect(has(main(), "Withdraw")).toBe(false);
    expect(has(main(), "Try again")).toBe(false);
    port.memberships.withdraw = real;
    await refresh();
    await draw(<MemberApp />);
    says("You withdrew from Studio on Tue 12 Jan.");
    expect((await port.memberships.mine()).memberships[0]!.status).toBe("ended");
    expect((await port.all("withdrawals")).length).toBe(1);
  });
  it("keeps the sum of the day they withdrew: on a later day it asks for no smaller one", async () => {
    const { port, w } = await open("membership", "noor");
    port.memberships.withdraw = () => Promise.reject(new Refused(409, "PUBLIC_MEMBERSHIP_REFUSED", "x", { reason: "service-away" }));
    await press(control(main(), "Withdraw"));
    await press(control(main(), "Withdraw now"));
    let asked = 0;
    port.memberships.withdraw = () => { asked += 1; return Promise.reject(new Error("less than they were told")); };
    w.now += 4 * 86_400_000;
    await refresh();
    await draw(<MemberApp />);
    says("€37.93 goes back the way it came.");
    says("The team sees it and ends it for you.");
    expect(asked).toBe(0);
  });
  it("an old tab says that it has ended when they withdrew in another one", async () => {
    const { port } = await open("membership", "noor");
    await press(control(main(), "Withdraw"));
    const id = (await port.memberships.mine()).memberships[0]!.id;
    await port.make("withdrawals", { membership_id: String((await port.all("memberships"))[0]!["id"]) });
    await port.memberships.withdraw(id);
    await press(control(main(), "Withdraw now"));
    says("You have withdrawn from Studio");
    says("€37.93 goes back the way it came.");
    expect(textOf(main())).not.toContain("didn't answer");
  });
  it("changes to a dearer level at once, for the sum Adminium says", async () => {
    await open("membership", "jonas");
    await press(control(main(), "Change level"));
    await press(field(main(), /^Studio, €49/));
    await press(control(main(), "Go on"));
    says("Change to Studio");
    says("Today€14.51");
    says("Then €49.00 on Thu 28 Jan, and each month until you cancel.");
    await press(control(main(), "Order and pay"));
    says("Studio");
    says("Change to Studio");
  });
  it("changes to a cheaper one with the next payment, and back again", async () => {
    await open("membership", "noor");
    await press(control(main(), "Change level"));
    await press(field(main(), /^Harbour, €19/));
    await press(control(main(), "Go on"));
    says("From Sat 6 Feb€19.00");
    await press(control(main(), "Change to Harbour"));
    says("From Sat 6 Feb you are on Harbour, €19.00 a month.");
    await press(control(main(), "Stay on Studio"));
    expect(textOf(main())).not.toContain("you are on Harbour");
  });
  it("takes a break by whole months, and comes back", async () => {
    await open("membership", "jonas");
    await press(control(main(), "Take a break"));
    says("FromThu 28 Jan 2027");
    says("Closed for you in that time: Feedback and Recordings.");
    await press(control(main(), "Take the break"));
    says("A break from Thu 28 Jan until Sun 28 Feb");
    await press(control(main(), "No break after all"));
    says("Next payment");
  });
  it("says by when a payment that failed has to be made", async () => {
    const { port } = await open("membership", "henrik");
    says("€19.00 didn't go through on Sun 10 Jan.");
    says("Harbour stays open until Sun 17 Jan.");
    const manage = vi.spyOn(port.memberships, "manage");
    await press(control(main(), "Pay €19.00"));
    expect(manage).toHaveBeenCalledOnce();
  });
  it("tells of free days, a year, and a contract that begins later", async () => {
    await open("membership", "elif");
    says("Since today");
    says("Free until Tue 19 Jan");
    says("Cancel before Tue 19 Jan and you pay nothing.");
    await open("membership", "greta");
    says("It runs on from Sun 28 Nov 2027");
    expect(textOf(main())).not.toMatch(/another year/);
    await open("membership", "jonas", { mine: { status: "scheduled", startsAt: "2027-01-27T00:00:00Z", paidThrough: null, renewsAt: "2027-01-27T00:00:00Z" } });
    says("Harbour starts on Wed 27 Jan");
  });
  it("keeps the price until somebody agrees to a new one", async () => {
    const { port } = await open("membership", "jonas", { mine: { priceOffer: { amount: "21.00", previous: "19.00", from: "2027-02-28T11:00:00Z" }, actions: ["cancel", "accept-price"] } as unknown as Partial<PublicMembership> });
    says("You keep €19.00 until you agree.");
    says("Nothing changes if you do nothing.");
    const agreed = vi.spyOn(port.memberships, "acceptPrice");
    await press(control(main(), "Agree to €21.00"));
    expect(agreed).toHaveBeenCalledOnce();
  });
  it("shows the new price during a break, a late payment and free days as well", async () => {
    const priceOffer = { amount: "21.00", previous: "19.00", currency: "EUR", from: "2027-02-28T11:00:00Z" };
    const actions = ["resume", "accept-price"] as PublicMembership["actions"];
    await open("membership", "jonas", { mine: { priceOffer, actions, status: "paused", pause: { state: "running", from: "2027-01-10T11:00:00Z", until: "2027-02-28T11:00:00Z", fee: null, movesTerm: false } } });
    says("On a break until Sun 28 Feb");
    expect(has(main(), "Agree to €21.00")).toBe(true);
    await open("membership", "henrik", { mine: { priceOffer, actions } });
    says("didn't go through");
    expect(has(main(), "Agree to €21.00")).toBe(true);
    await open("membership", "elif", { mine: { priceOffer, actions } });
    says("Free until Tue 19 Jan");
    says("Next payment: €19.00 on Tue 19 Jan");
    expect(has(main(), "Agree to €21.00")).toBe(true);
  });
  it("names no closed spaces where a break closes none", async () => {
    const w = new World();
    w.rows.set("level_spaces", []);
    await open("membership", "jonas", { w, mine: { status: "paused", pause: { state: "running", from: "2027-01-10T11:00:00Z", until: "2027-02-28T11:00:00Z", fee: null, movesTerm: false }, actions: ["resume"] } });
    says("Then €19.00 on Sun 28 Feb.");
    expect(textOf(main())).not.toContain("closed:");
  });
  it("lets somebody who was banned see what was and what comes back, and start nothing again", async () => {
    const all = ["undo-cancel", "change", "pause", "manage", "pay", "accept-price"] as PublicMembership["actions"];
    await open("membership", "viktor", { mine: { actions: all } });
    says("It opens nothing for you any more.");
    says("Harbour ends on");
    for (const way of ["Undo", "Change level", "Take a break", "Send"]) expect(has(main(), way), way).toBe(false);
    for (const words of ["What it opens", "What was missing?", "Next payment"]) expect(textOf(main())).not.toContain(words);
    await press(control(main(), "Decisions about you"));
    expect(app.get().view).toBe("decisions");
  });
  it("still lets them end it and withdraw", async () => {
    const { port } = await open("membership", "viktor", { mine: { status: "active", endsAt: null, renewsAt: "2027-01-28T11:00:00Z", startedAt: "2027-01-10T11:00:00Z", actions: ["cancel", "withdraw"] } });
    says("Harbour still runs");
    const cancel = vi.spyOn(port.memberships, "cancel").mockResolvedValue({} as never);
    await press(control(main(), "Cancel Harbour"));
    expect(textOf(dialog())).not.toContain("you stay here for free");
    await press(control(dialog(), "Cancel Harbour"));
    expect(cancel).toHaveBeenCalledOnce();
    await press(control(main(), "Withdraw"));
    says("Withdraw from Harbour");
    expect(textOf(main())).not.toContain("This stays yours");
  });
  it("offers no undo where the payment is over for good", async () => {
    await open("membership", "jonas", { mine: { status: "cancelling", endsAt: "2027-01-28T11:00:00Z", renewsAt: null, service: "paypal", actions: [] } });
    says("PayPal has ended the payment, so this can't be undone.");
    expect(has(main(), "Undo")).toBe(false);
  });
  it("is closed when it lapsed, and paused when the service is still to be paid", async () => {
    await open("membership", "jonas", { mine: { status: "lapsed", actions: ["pay"], way: "link" } });
    says("Harbour is closed until this is paid.");
    says("By a link we mail you before each payment.");
    await open("membership", "jonas", { mine: { status: "paused", pause: { state: "running", from: "2027-01-10T11:00:00Z", until: "2027-02-28T11:00:00Z", fee: null, movesTerm: false }, actions: ["resume", "cancel"] } });
    says("On a break until Sun 28 Feb");
    expect(has(main(), "Come back now")).toBe(true);
    await open("membership", "jonas", { mine: { pause: { state: "unpaid", from: "2027-01-28T11:00:00Z", until: "2027-02-28T11:00:00Z", fee: "5.00", movesTerm: false }, actions: ["pay-pause", "resume"] } });
    says("The break costs €5.00.");
    expect(has(main(), "Pay €5.00")).toBe(true);
  });
  it("shows somebody without a level what is theirs, and what ended", async () => {
    await open("membership", "lucia");
    says("You're here for free");
    expect(has(main(), "Look at Harbour")).toBe(true);
    await open("membership", "jonas", { mine: { status: "ended", endsAt: "2027-01-05T11:00:00Z", renewsAt: null, actions: [] } });
    says("Harbour ended on Tue 5 Jan.");
    await press(control(main(), "Take Harbour again"));
    expect(app.get().view).toBe("pay");
  });
  it("still lets somebody withdraw within the fourteen days from what ended meanwhile, in the community or shut out of it", async () => {
    const mine = { status: "ended", endsAt: "2027-01-10T11:00:00Z", startedAt: "2027-01-06T11:00:00Z", renewsAt: null, actions: ["withdraw"] } as const;
    for (const state of ["active", "banned"]) {
      const w = new World();
      w.list("admissions").find((a) => a["@label"] === "admission:jonas")!["state"] = state;
      await open("membership", "jonas", { w, mine: { ...mine, actions: [...mine.actions] } });
      await press(control(main(), "Withdraw"));
      says("You get back");
      expect(has(main(), "Withdraw now")).toBe(true);
      expect(has(main(), "Keep Harbour")).toBe(false);
    }
  });
});

describe("changes to what they bought", () => {
  it("name the day, and let somebody leave because of one for the worse", async () => {
    const w = new World();
    const notice = w.insert("change_notices", { title: "Harbour has one event a month", body: "From then on, one instead of two.", worse: true, effective_on: "2027-03-01", leave_until: "2027-03-31", state: "sent" });
    w.insert("notice_levels", { notice_id: w.idOf(notice["@label"]!), level_id: w.idOf("level:harbour") });
    await open("membership", "jonas", { w });
    await press(control(main(), "Read it"));
    says("Changes on Mon 1 Mar 2027.");
    says("Leave until Wed 31 Mar and get the unused days back.");
    await press(control(main().querySelector("article")!, "Write to the team"));
    expect(field(main(), "What it's about").value).toBe("I want to leave: Harbour has one event a month");
    await type(field(main(), "Your message"), "Please end it.");
    await press(control(main(), "Send"));
    expect(app.get().view).toBe("message");
    says("Please end it.");
    expect(w.list("threads").at(-1)!["notice_id"]).not.toBeNull();
  });
  it("are none, most of the time", async () => {
    await open("notices", "lucia");
    says("Nothing changes");
  });
});

describe("messages with the team", () => {
  it("say what is missing, and stop at five that wait", async () => {
    const { w } = await open("messages", "jonas");
    await press(control(main(), "Send"));
    says("Say in a few words what it is about.");
    for (let i = 0; i < 5; i += 1) w.insert("threads", { subject: `No ${String(i)}`, state: "open" }, { person_id: "→person:jonas" });
    await clean();
    await open("messages", "jonas", { w });
    says("of your messages still wait for an answer.");
  });
  it("go on, until one is closed", async () => {
    const w = new World();
    const row = w.insert("threads", { subject: "My card", state: "open" }, { person_id: "→person:jonas" });
    const id = w.idOf(row["@label"]!);
    await open("message", "jonas", { w, rest: id });
    await type(main().querySelector("textarea"), "Still there?");
    await press(control(main(), "Send"));
    says("Still there?");
    w.patch("threads", row, { state: "closed" });
    await open("message", "jonas", { w, rest: id });
    says("This is closed.");
    await open("message", "lucia", { w, rest: id });
    says("Nothing here");
  });
});

describe("one's account", () => {
  it("switches e-mails one by one, and back when it did not work", async () => {
    const { port, w } = await open("account", "jonas");
    const events = () => [...main().querySelectorAll<HTMLInputElement>("[role=switch]")][3]!;
    const was = events().checked;
    await press(events());
    expect(w.list("people").find((p) => p["@label"] === "person:jonas")!["event_mails"]).toBe(!was);
    port.change = () => Promise.reject(new Error("no line"));
    await press(events());
    expect(events().checked).toBe(!was);
    says("Mails about your contract or a decision always come.");
    expect(textOf(main())).not.toContain("The Monday mail");
  });
  it("speaks another language, on the page and in the e-mails", async () => {
    const { w } = await open("account", "jonas");
    await type([...main().querySelectorAll("select")].at(-1)!, "de-DE");
    await vi.waitFor(() => expect(w.list("people").find((p) => p["@label"] === "person:jonas")!["language"]).toBe("de-DE"));
    expect(languageStore.get().language).toBe("de-DE");
    languageStore.set({ language: "en-US" });
  });
  it("shows whom one hid, and shows them again", async () => {
    const w = new World();
    const card = w.list("profiles").find((c) => c["@label"] === "card:lucia")!;
    const { port } = await open("account", "jonas", { w });
    const { hidePerson } = await import("../../../data/talk/hidden.ts");
    await hidePerson(port, w.idOf(card["@label"]!));
    await open("account", "jonas", { w });
    says("People you hid");
    await press(control(main(), /^Show Luc.a .* again$/));
    expect(textOf(main())).not.toContain("People you hid");
  });
  it("signs out another device", async () => {
    const { port } = await open("account", "jonas");
    let devices = [{ id: "1", label: "Firefox on Windows", lastUsedAt: port.now() - 86_400_000, current: false }, { id: "2", label: null, lastUsedAt: port.now(), current: true }];
    Object.assign(port, { devices: async () => devices, endDevice: async (id: string) => void (devices = devices.filter((d) => d.id !== id)) });
    await clean();
    await draw(<MemberApp />);
    says("This device");
    await press(control(main(), "Sign out Firefox on Windows"));
    expect(textOf(main())).not.toContain("Firefox");
  });
  it("signs out everywhere", async () => {
    const { port } = await open("account", "jonas");
    const out = vi.spyOn(port, "signOut");
    await press(control(main(), "Sign out everywhere"));
    expect(out).toHaveBeenCalledWith(true);
    expect(app.get().me).toBeNull();
  });
});

describe("deleting the account", () => {
  it("waits for the end of a membership, and leads to ending it", async () => {
    await open("account", "jonas");
    await press(control(main(), "Delete my account"));
    says("First end Harbour");
    says("It goes on after Thu 28 Jan unless you cancel.");
    expect(has(main(), "Send me the code by mail")).toBe(false);
    await press(control(main(), "Cancel Harbour"));
    expect(textOf(dialog())).toContain("Cancel Harbour?");
    await press(control(dialog(), "Cancel Harbour"));
    await clean();
    await open("account", "jonas", { mine: { status: "cancelling", endsAt: "2027-01-28T11:00:00Z", renewsAt: null, actions: ["undo-cancel"] } });
    await press(control(main(), "Delete my account"));
    says("You can delete your account after Thu 28 Jan");
  });
  it("wants a code, says what goes, and then it is gone", async () => {
    const { port, w } = await open("account", "lucia");
    const sent = vi.spyOn(port, "sendLink");
    await press(control(main(), "Delete my account"));
    await press(field(main(), /^Take my/));
    await press(control(main(), "Send me the code by mail"));
    expect(sent).toHaveBeenCalledOnce();
    expect(textOf(dialog())).toContain("After this your account is gone, and we can't bring it back.");
    await press(control(dialog(), "Delete my account"));
    expect(textOf(dialog())).toContain("Type the six digits from the e-mail.");
    expect(app.get().me).not.toBeNull();
    await type(field(dialog(), /six digits/), "123456");
    await press(control(dialog(), "Delete my account"));
    expect(app.get().me).toBeNull();
    expect(w.list("people").find((p) => p["@label"] === "person:lucia")!["email"]).toBeNull();
  });
  it("is stopped by a payment page that is still open", async () => {
    const { port } = await open("account", "lucia");
    port.forget = () => Promise.reject(new Refused(409, "PUBLIC_MEMBERSHIP_RUNNING", "x", { reason: "starting" }));
    await press(control(main(), "Delete my account"));
    await press(field(main(), /^Leave my/));
    await press(control(main(), "Send me the code by mail"));
    await type(field(dialog(), /six digits/), "123456");
    await press(control(dialog(), "Delete my account"));
    says("A payment page is still open");
    expect(app.get().me).not.toBeNull();
  });
  it("asks for a fresh code before it hands out the data", async () => {
    const { port } = await open("account", "jonas");
    const download = vi.fn(() => Promise.reject(new Refused(403, "PUBLIC_CODE_STEP_UP", "prove it")) as Promise<Blob>);
    port.download = download;
    await press(control(main(), "Load my data"));
    expect(textOf(dialog())).toContain("First a code from your mail");
    download.mockResolvedValue(new Blob([]));
    await type(field(dialog(), /six digits/), "123456");
    await press(control(dialog(), "Load my data"));
    expect(download).toHaveBeenCalledTimes(2);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});

describe("the forms for everybody", () => {
  it("take a cancellation with a name and an address, and say when it arrived", async () => {
    const { port } = await open("cancel", null);
    const sent = vi.spyOn(port.memberships, "cancelForm");
    await press(control(main(), "Cancel now"));
    says("Type your name.");
    expect(sent).not.toHaveBeenCalled();
    await type(field(main(), "Your name"), "Jonas Reuter");
    await type(field(main(), "Your mail address here"), "jonas@example.com");
    await press(field(main(), /^Now, for a serious reason/));
    await press(control(main(), "Cancel now"));
    says("Say what the reason is.");
    await press(field(main(), "On a day you name"));
    await type(main().querySelector("input[type=date]"), "2027-01-01");
    await press(control(main(), "Cancel now"));
    says("Name a day from today on.");
    await press(field(main(), "As soon as it can"));
    await press(control(main(), "Cancel now"));
    says("We have your cancellation");
    says("Tue 12 Jan 2027, 19:40");
    says("We wrote to j…@example.com.");
    expect(sent).toHaveBeenCalledOnce();
  });
  it("take a withdrawal, and never say that it is too late", async () => {
    const { w } = await open("withdraw", null);
    await type(field(main(), "Your name"), "Jonas Reuter");
    await type(field(main(), "Your mail address here"), "jonas@example.com");
    await press(control(main(), "Confirm the cancellation"));
    says("Say which contract it is.");
    await type(field(main(), "Which contract?"), "Harbour");
    await press(control(main(), "Confirm the cancellation"));
    says("We have your withdrawal");
    expect(w.list("withdrawal_notices")).toHaveLength(1);
  });
  it("lead somebody signed in to where the sum stands", async () => {
    await open("cancel", "jonas");
    await press(control(main(), "You're signed in: cancel under Your membership"));
    expect(app.get().view).toBe("membership");
    expect(textOf(dialog())).toContain("Cancel Harbour?");
  });
});
