// @vitest-environment happy-dom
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
interface Asked { as?: string; rest?: string | null; w?: World; stops?: boolean; way?: "provider" | "none"; locale?: string; terms?: string | null }
async function open(view: MemberView, { rest = null, w = new World(), locale, terms = "1", ...money }: Asked = {}) {
  const port = withMoney({ world: w, ...money });
  port.legal = async () => ({ version: terms, texts: { terms: { body: "# Terms\n\nPaid in advance.\n\n1. One\n2. Two", language: "en-US" } } });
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

describe("joining", () => {
  const signIn = async () => {
    await type(field(main(), "Your e-mail address"), "wanda@example.com");
    await press(control(main(), "Send me the link"));
    says("Look in your mail and open the link there.");
    await type(field(main(), /six digits/), "123456");
    await press(control(main(), "Go on"));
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
    const { port, w } = await open("join", { w: settings({ joining: "invitation" }) });
    await type(field(main(), "Invitation code"), "WRONG");
    await signIn();
    const make = port.make;
    port.make = async (door, values, children) => {
      if (values["invitation_code"] === "WRONG") throw new Refused(400, "PUBLIC_WRITE_REFUSED", "no", { column: "invitation_code", reason: "unknown" });
      const row = await make(door, values, children);
      if (door === "ask") w.patch("admissions", w.list("admissions").at(-1)!, { state: "active" });
      return row;
    };
    await type(field(main(), "Your name"), "Wanda Fisk");
    for (const box of [...main().querySelectorAll<HTMLInputElement>("input[type=checkbox]")]) await press(box);
    await press(control(main(), "Join"));
    says("This code doesn't work.");
    await type(field(main(), "Invitation code"), "right");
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
  it("with a code that lets nobody in reads that the team can still do it", async () => {
    const w = settings({ joining: "invitation" });
    const row = w.list("admissions").find((a) => w.open("admissions", a)["person_id"] === w.idOf("person:malte"))!;
    w.patch("admissions", row, { asked_way: "invitation" });
    await open("home", { as: "malte", w });
    says("This invitation doesn't let you in");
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
  it("goes from the order to a level that is open, and takes the way back", async () => {
    const w = new World();
    const { port } = await open("pay", { as: "lucia", w, rest: harbour(w) });
    await press(main().querySelector<HTMLInputElement>("input[type=checkbox]")!);
    await press(control(main(), "Order and pay"));
    expect(app.get().view).toBe("membership");
    says("Harbour is open.");
    says("Free until Tue 19 Jan.");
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
    await open("pay", { as: "lucia", rest: studio(w), terms: null });
    await press(control(main(), "Order and pay"));
    says("Paying doesn't work just now");
    await open("pay", { as: "lucia", rest: studio(w), way: "none" });
    says("Paying doesn't work just now");
    await open("pay", { as: "lucia", rest: "9999" });
    says("This level is not on sale");
    await open("pay", { as: "jonas", rest: studio(w) });
    says("You have another level already");
    await open("pay", { as: "jonas", rest: harbour(w) });
    says("You have Harbour already");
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
  it("opens the terms where they are, and says when a text is missing", async () => {
    const w = new World();
    await open("pay", { as: "lucia", w, rest: studio(w) });
    says("Paid in advance.");
    says("The community has not written this text yet.");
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
