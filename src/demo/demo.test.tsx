// @vitest-environment happy-dom
/** The demo: its stories from both sides, what one does and the others see, the website's card, and a new start. */
import { demoJsonIssues } from "@adminiumjs/app-kit/demo";
import { demoTypesMatch } from "@adminiumjs/app-kit/testing";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { languageStore } from "../i18n/locale.ts";
import { team } from "../staff/state.ts";
import { clean, control, dialog, draw, field, press, settle, textOf, type } from "../testing/render.tsx";
import { DemoRoot, keepLinksHere } from "./boot.tsx";
import { answer, shownPersona, shownScreen } from "./bridge.ts";
import { CARD_MESSAGES, DEMO_CARD, DEMO_DIR, PERSONAS } from "./card.ts";
import { keepUp } from "./clock.ts";
import { nameOf, stage, startOver, theWorld } from "./stage.ts";
import { STORIES } from "./stories.ts";
import { demoWord, LISTS, type DemoWord } from "./words.ts";

const TODAY = "2027-06-16";
const out = vi.fn(() => Promise.reject(new Error("the demo asked another machine")));
beforeAll(keepLinksHere);
beforeEach(async () => {
  vi.stubGlobal("fetch", out);
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T09:20:00Z`) });
  localStorage.clear();
  languageStore.set({ language: "en-US" });
  await startOver(TODAY);
  await draw(<DemoRoot />);
});
afterEach(async () => {
  await clean();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  expect(out).not.toHaveBeenCalled();
});

const page = () => document.querySelector<HTMLElement>(".demo")!;
const inMain = () => document.querySelector<HTMLElement>("#main")!;
const main = () => textOf(inMain());
const bar = () => textOf(document.querySelector(".dm-bar"));
const wordOf = (s: (typeof STORIES)[number], part: string) => `demo.${s.id}.${part}` as DemoWord;
/** From the start to one side of a story: the button "Stories", then whose eyes. Two presses. */
async function open(id: string, n: 0 | 1): Promise<void> {
  const story = STORIES.find((s) => s.id === id)!;
  const name = nameOf(story.sides[n]);
  await press(control(page(), "Stories"));
  await press(control(dialog(), `${demoWord("en-US", wordOf(story, "title"))}: ${name === null ? "As a visitor" : `As ${name.split(" ")[0]!}`}`));
}

/** What stands on the page of each side. */
const SEEN: Record<string, [RegExp, RegExp]> = {
  join: [/Pick a level.*Harbour.*€19\.00/, /Members.*Elif Kaya/],
  talk: [/Noor Haddad.*answers?/i, /Noor Haddad.*answers?/i],
  event: [/Drawing water, live.*21 of 40 coming.*I'm coming/, /Drawing water, live/],
  letin: [/Still being read/, /Want to join.*Malte Jensen.*Let in/],
  write: [/Write to members/, /Since|Nothing new/],
  cancel: [/Free until.*Cancel/, /Elif Kaya.*Harbour/],
  withdraw: [/Studio.*Withdraw/, /Noor Haddad.*€49\.00/],
  late: [/didn't go through.*Pay €19\.00/, /Henrik Solberg/],
  report: [/An answer by Oskar.*Decide by/, /You can read,? but not write/],
  helper: [/Reported in your spaces.*Oskar Lindt.*Hide with a reason/, /Reports.*An answer by Oskar/],
  objection: [/Your objection is with the team/, /Objection by Oskar/],
  message: [/My name card/, /Messages.*Henrik Solberg.*My name card/],
};
describe("the stories", () => {
  it.each(STORIES.map((s) => s.id))("%s: both sides, in two presses each", async (id) => {
    for (const n of [0, 1] as const) {
      await open(id, n);
      expect(main(), `${id} ${String(n)}`).toMatch(SEEN[id]![n]);
      const side = STORIES.find((s) => s.id === id)!.sides[n];
      expect(bar()).toContain(nameOf(side) ?? "Visitor");
      expect(textOf(document.querySelector(".dm-strip"))).toContain(demoWord("en-US", wordOf(STORIES.find((s) => s.id === id)!, n === 0 ? "a" : "b")));
    }
  });
  it("are told in every language", () => {
    expect(Object.keys(SEEN)).toEqual(STORIES.map((s) => s.id));
    for (const [tag, words] of Object.entries(LISTS)) expect(Object.keys(words).sort(), tag).toEqual(Object.keys(LISTS["en-US"]!).sort());
    for (const tag of Object.keys(LISTS)) for (const s of STORIES) for (const part of ["title", "a", "b"]) expect(LISTS[tag]![wordOf(s, part)], `${tag} ${s.id}`).toBeTruthy();
  });
});

const sheet = () => textOf(document.querySelector('[role="dialog"]'));
/** The box or the point with these words. */
const pick = (words: RegExp): HTMLElement => {
  const hit = [...document.querySelectorAll<HTMLInputElement>("#main input, [role=dialog] input")].find((i) => (i.type === "checkbox" || i.type === "radio") && words.test(textOf(i.labels?.[0])));
  if (hit === undefined) throw new Error(`nothing to pick like ${String(words)}`);
  return hit;
};
const box = (within: ParentNode) => within.querySelector("textarea");
describe("what one does, the others see", () => {
  const signsUp = async () => {
    await open("join", 0);
    await press(control(inMain(), "Take Harbour"));
    expect(textOf(document.querySelector(".dm-code"))).toContain("any six digits");
    await type(field(inMain(), /e-mail address/), "robin@example.com");
    await press(control(inMain(), "Send me the link"));
    await type(field(inMain(), /six digits/), "123456");
    await press(control(inMain(), "Only this time"));
    expect(document.querySelector(".dm-code")).toBeNull();
    await type(field(inMain(), "Your name"), "Robin Test");
    await press(pick(/18 or older/));
    await press(pick(/keep to them/));
    await press(control(inMain(), "Join"));
    await press(control(inMain(), "Go on to the level"));
    await press(pick(/^Start now/));
    await press(control(inMain(), "Order and pay"));
  };
  it("a visitor joins and pays, and stands in Mara's list", async () => {
    await signsUp();
    expect(sheet()).toMatch(/The payment page.*nothing is charged.*Harbour.*€0\.00.*After 7 free days.*€19\.00/);
    await press(control(dialog(), "Confirm, only here"));
    expect(main()).toMatch(/Harbour.*Free until Wed 23 Jun/);
    expect(bar()).toMatch(/Robin Test\s*New here/);
    await press(control(page(), "See it as Mara"));
    expect(main()).toMatch(/Robin Test\s*Harbour/);
    // They can be gone back to.
    await press(document.querySelector<HTMLElement>(".dm-who")!);
    await press(control(dialog(), /Robin Test/));
    expect(bar()).toContain("Robin Test");
  });
  it("whoever leaves the payment page has not paid", async () => {
    await signsUp();
    await press(control(dialog(), "Leave without paying"));
    expect(main()).not.toMatch(/Free until/);
    expect(theWorld().list("memberships").at(-1)).toMatchObject({ status: "pending" });
  });
  it("Elif cancels and pays nothing, and Ben sees until when", async () => {
    await open("cancel", 0);
    await press(control(inMain(), "Cancel"));
    expect(sheet()).toContain("you pay nothing");
    await press(control(dialog(), "Cancel Harbour"));
    expect(main()).toContain("Harbour ends on Wed 23 Jun");
    await open("cancel", 1);
    expect(main()).toMatch(/Elif Kaya.*23 Jun/);
  });
  it("Noor withdraws and reads the sum first; Mara sees it is over", async () => {
    await open("withdraw", 0);
    await press(control(inMain(), "Withdraw"));
    expect(main()).toMatch(/You get back\s*€\d\d\.\d\d.*You paid €49\.00/);
    await press(control(inMain(), "Withdraw now"));
    expect(theWorld().list("memberships").find((m) => m["person_id"] === "→person:noor")).toMatchObject({ status: "ended" });
    await open("withdraw", 1);
    expect(main()).not.toMatch(/Renews/);
  });
  it("Henrik pays what was late, and nothing is open any more", async () => {
    await open("late", 0);
    await press(control(inMain(), "Pay €19.00"));
    expect(sheet()).toMatch(/Harbour.*€19\.00/);
    await press(control(dialog(), "Pay, only here"));
    expect(main()).not.toContain("didn't go through");
    await press(control(inMain(), /^Change it/));
    expect(sheet()).toContain("The community never sees it");
    await press(control(dialog(), "Back to the community"));
  });
  it("Tess comes to the evening, and the link opens nothing outside", async () => {
    await open("event", 0);
    await press(control(inMain(), "I'm coming"));
    expect(main()).toContain("22 of 40 coming");
    await press(control(page(), /^Skip to/));
    await press(control(inMain(), "Open the call"));
    expect(textOf(document.querySelector(".toast"))).toContain("The demo stays on this page");
    await open("event", 1);
    expect(main()).toMatch(/22/);
  });
  it("Ben lets Malte in, and Malte is in", async () => {
    await open("letin", 1);
    await press(control(inMain(), "Let in"));
    expect(main()).toContain("Chiara Conti");
    await open("letin", 0);
    expect(main()).not.toContain("Still being read");
  });
  it("Ben writes, and Jonas reads it first", async () => {
    await open("write", 0);
    await type(box(inMain()), "Bring tea on Friday.");
    await press(control(inMain(), "Post it"));
    await open("write", 1);
    expect(main()).toContain("Bring tea on Friday.");
  });
  it("Jonas answers, and Noor reads it", async () => {
    await open("talk", 0);
    await type(inMain().querySelector(".tk-foot textarea"), "A teapot, again.");
    await press(control(inMain().querySelector(".tk-foot")!, "Answer"));
    await open("talk", 1);
    expect(main()).toContain("A teapot, again.");
  });
  it("Ben decides, and Oskar reads why", async () => {
    await open("report", 0);
    await press(pick(/^1\. Talk/));
    await press(pick(/^Warn/));
    await press(pick(/^It stays where/));
    await type(box(inMain()), "Please stay with the stairs.");
    await press(control(inMain(), "Decide"));

    await open("report", 1);
    expect(main()).toContain("Please stay with the stairs.");
  });
  it("Tomasz hides an answer with a reason, and Ben sees it", async () => {
    await open("helper", 0);
    await press(control(inMain(), "Hide with a reason"));
    await press(pick(/Insult/));
    await press(control(dialog(), "Hide it"));
    expect(theWorld().list("comments").find((c) => c["@label"] === "answer:c212")).toMatchObject({ state: "hidden" });
    await open("helper", 1);
    expect(main()).toMatch(/Reports/);
  });
  it("Mara takes the pause back, and Oskar can write again", async () => {
    await open("objection", 1);
    await type(box(inMain()), "You are right, both of you were short.");
    await press(control(inMain(), "Oskar is right: take it back"));
    if (sheet() !== "") await press(control(dialog(), /take it back|Yes/i));
    await open("objection", 0);
    expect(main()).not.toContain("but not write");
  });
  it("Ben answers, and Henrik reads the answer", async () => {
    await open("message", 1);
    await type(box(inMain()), "Friday is fine.");
    await press(control(inMain(), "Send"));
    await open("message", 0);
    expect(main()).toContain("Friday is fine.");
  });
});

describe("the days", () => {
  it("go on: periods that ended are followed by the next, and what was cancelled ends", () => {
    const w = theWorld();
    const of = (id: string) => w.list("memberships").find((m) => m["person_id"] === `→person:${id}`)!;
    w.now += 40 * 86_400_000;
    w.tick();
    keepUp(w);
    for (const m of w.list("memberships")) if (m["status"] === "active") expect(String(m["paid_through"]) > w.today(), m["@label"]).toBe(true);
    expect(of("elif")).toMatchObject({ status: "active" });
    expect(of("viktor")).toMatchObject({ status: "ended" });
  });
});

describe("the bar", () => {
  it("says whose view it is, and changes it", async () => {
    expect(bar()).toMatch(/Jonas Reuter\s*Member/);
    for (const [name, said] of [["Mara Lindqvist", /Mara Lindqvist\s*Owner/], ["Ben Okafor", /Ben Okafor\s*Team/], ["Tomasz Wilk", /Tomasz Wilk\s*Member, helps/], ["Visitor", /Visitor\s*Not signed in/]] as const) {
      await press(document.querySelector<HTMLElement>(".dm-who")!);
      await press(control(dialog(), new RegExp(`${name}`)));
      expect(bar()).toMatch(said);
    }
  });
  it("follows the page's own signing in and out", async () => {
    await act(async () => { const { signOut } = await import("../state/app.ts"); await signOut(false); });
    await settle();
    expect(bar()).toMatch(/Visitor/);
  });
  it("a new start brings the first community back and keeps nothing that was typed", async () => {
    const before = JSON.stringify([...theWorld().rows].map(([ref, rows]) => [ref, rows.length]));
    await open("talk", 0);
    await type(inMain().querySelector(".tk-foot textarea"), "Half a thought");
    await settle();
    await open("letin", 1);
    await press(control(inMain(), "Let in"));
    await press(control(page(), "Start again"));
    expect(JSON.stringify({ ...localStorage })).not.toContain("Half a thought");
    expect(JSON.stringify([...theWorld().rows].map(([ref, rows]) => [ref, rows.length]))).toBe(before);
    expect(theWorld().list("admissions").find((a) => a["@label"] === "admission:malte")).toMatchObject({ state: "applied" });
    expect(bar()).toMatch(/Jonas Reuter/);
    expect(theWorld().today()).toBe(TODAY);
  });
});

describe("the website's card", () => {
  const document_ = () => {
    const labels = (key: string) => Object.fromEntries(Object.entries(CARD_MESSAGES).map(([tag, words]) => [tag, words[key]]));
    const { screens, personas, clock } = DEMO_CARD;
    return {
      v: 1, appKey: DEMO_CARD.appKey, base: `/demo/${DEMO_DIR}/app/`, frames: DEMO_CARD.frames,
      screens: screens.map(({ labelKey, shortcuts, ...s }) => ({ ...s, labels: labels(labelKey), ...(shortcuts === undefined ? {} : { shortcuts: shortcuts.map((c) => ({ id: c.id, icon: c.icon, labels: labels(c.labelKey) })) }) })),
      personas: personas.map((p) => ({ id: p.id, icon: p.icon, labels: labels(p.labelKey) })), clock: { advance: [], reset: { labels: labels(clock.reset.labelKey) } },
    };
  };
  it("is one the website can show", () => {
    expect(demoJsonIssues(document_(), { appKey: "community", dir: DEMO_DIR })).toEqual([]);
    expect(demoTypesMatch(pathToFileURL(resolve("src/demo-types.ts")))).toBe(true);
  });
  it("opens each of its screens and stories, and says what is on show", async () => {
    for (const screen of DEMO_CARD.screens) {
      await act(() => answer({ type: "adminium:demo:go", dv: 1, screen: screen.id }));
      await settle();
      expect([shownScreen(), shownPersona()]).toEqual([screen.id, screen.persona]);
      for (const shortcut of screen.shortcuts ?? []) {
        await act(() => answer({ type: "adminium:demo:do", dv: 1, shortcut: shortcut.id }));
        expect(stage.get().story).toBe(shortcut.id.split("-")[0]);
        const [id, side] = shortcut.id.split("-");
        const at = STORIES.find((s) => s.id === id)!.sides[side === "2" ? 1 : 0];
        expect(bar()).toContain(nameOf(at) ?? "Visitor");
      }
    }
    for (const persona of Object.keys(PERSONAS)) {
      await act(() => answer({ type: "adminium:demo:set", dv: 1, persona }));
      expect(shownPersona()).toBe(persona);
    }
    await act(() => answer({ type: "adminium:demo:set", dv: 1, theme: "dark" }));
    expect(team.get().theme).toBe("dark");
    await act(() => answer({ type: "adminium:demo:reset", dv: 1 }));
    expect([shownScreen(), stage.get().story]).toEqual(["home", null]);
  });
});
