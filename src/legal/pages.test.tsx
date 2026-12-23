// @vitest-environment happy-dom
/** The house rules, the legal texts, what was decided about somebody, and the drafts in the settings. */
import { afterEach, describe, expect, it } from "vitest";

import { World } from "../data/sample/memory.ts";
import { I18nProvider } from "../i18n/index.tsx";
import { clean, control, dialog, draw, field, has, openMember, openTeam, press, textOf, type } from "../testing/render.tsx";
import { Drafts, Points } from "./Drafts.tsx";
import { PAGES } from "./Legal.tsx";

afterEach(clean);

describe("the house rules and the legal texts", () => {
  it("open for everybody, on the sample and on an empty install", async () => {
    for (const world of [new World(), new World({ empty: true })]) {
      const { page } = await openMember("houserules", { as: null, world });
      expect(page.querySelectorAll("h1")).toHaveLength(1);
      expect(textOf(page)).toMatch(/Talk about the drawing|There are no house rules yet/);
      for (const rest of Object.keys(PAGES)) {
        const { page: legal } = await openMember("legal", { as: null, world, rest });
        expect(legal.querySelectorAll("h1"), rest).toHaveLength(1);
        expect(textOf(legal), rest).not.toContain("can't be reached");
      }
    }
  });
  it("say in which language a text is, where it isn't the reader's", async () => {
    const { page } = await openMember("legal", { as: null, rest: "terms", locale: "de-DE" });
    expect(textOf(page)).toContain("Diesen Text gibt es nur auf Englisch.");
    expect(page.querySelector(".or-text")?.getAttribute("lang")).toMatch(/^en/);
  });
});

describe("what was decided about somebody", () => {
  it("says what, which rule, why, by whom and until when, to somebody who is paused", async () => {
    const { page } = await openMember("decisions", { as: "oskar" });
    for (const words of ["You can read, but not write", "Until Sat 16 Jan", "Talk about the drawing, not about the person.", "You wrote about Felix, not about the drawing.", "A person, not a program.", "Your objection is with the team."]) expect(textOf(page)).toContain(words);
    expect(textOf(page)).not.toMatch(/Lucía|Ben|Mara/);
  });
  it("leaves somebody who is banned their contract, their data and one objection for each decision", async () => {
    const { page, world } = await openMember("decisions", { as: "viktor" });
    expect(textOf(page)).toContain("Your access has ended");
    for (const words of ["Your membership", "Your account and your data", "Write to the team"]) expect(has(page, words), words).toBe(true);
    await type(field(page, "What did we get wrong?"), "It was not an advert.");
    await press(control(page, "Send"));
    expect(world.list("objections").at(-1)).toMatchObject({ text: "It was not an advert.", state: "open" });
    expect(textOf(page)).toContain("Your objection is with the team.");
  });
  it("has nothing to say to everybody else", async () => {
    const { page } = await openMember("decisions", { as: "jonas" });
    expect(textOf(page)).toContain("Nothing was decided about you");
  });
});

describe("the drafts and the open points, in the settings", () => {
  const shown = async (settings: Record<string, unknown>, locale = "en-US") => {
    const { port } = await openTeam("today", { as: "mara" });
    return draw(<I18nProvider locale={locale}><Drafts port={port} settings={settings as never} /><Points settings={settings as never} /></I18nProvider>, locale);
  };
  it("give the owner a text to start from, with the community's own name, and say that no lawyer read it", async () => {
    const page = await shown({ country: "DE", name: "Pencil Harbour", legal_name: "Pencil Harbour GmbH" });
    await press(control(page, "Legal notice"));
    expect(dialog().querySelector("textarea")!.value).toContain("Pencil Harbour GmbH");
    expect(textOf(dialog())).toContain("No lawyer has read it.");
    expect(textOf(dialog())).toContain("German");
  });
  it("say so where there is no draft, and list the points for everywhere", async () => {
    const page = await shown({ country: "FR" });
    expect(textOf(page)).toContain("For your country you need texts of your own.");
    expect(textOf(page)).toContain("Everywhere");
    expect(page.querySelectorAll("details").length).toBeGreaterThan(5);
  });
});
