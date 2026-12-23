// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

import { TeamApp } from "../../../app/TeamApp.tsx";
import { sampleTeam, World } from "../../../data/sample/memory.ts";
import { enter } from "../../../staff/enter.ts";
import type { Readiness } from "../../../staff/port.ts";
import { team } from "../../../staff/state.ts";
import { clean, control, dialog, draw, field, has, openTeam, press, textOf, type } from "../../../testing/render.tsx";

afterEach(clean);
const column = (page: ParentNode, name: string) => page.querySelector<HTMLElement>(`article[aria-label="${name}"]`)!;

describe("levels and prices", () => {
  it("raises a price for new people, and asks those who are there", async () => {
    const world = new World();
    const { page, port } = await openTeam("levels", { as: "mara", world });
    await type(field(column(page, "Harbour"), "A month"), "21");
    await press(control(page, "Save"));
    expect(textOf(dialog())).toContain("The 33 people on Harbour keep €19.00.");
    await press(control(dialog(), "Raise it to €21.00"));
    expect(Number((await port.rows("levels")).find((l) => String(l["id"]) === world.idOf("level:harbour"))!["price"])).toBe(21);
    expect(textOf(dialog())).toContain("Who says nothing keeps the old price.");
    await press(control(dialog(), /^Ask \d+ by e-mail/));
    expect(textOf(dialog())).toContain("They keep their price until they agree.");
  });
  it("keeps what somebody bought: a new level for new people, or a notice", async () => {
    const world = new World();
    const { page, port } = await openTeam("levels", { as: "mara", world });
    const spaces = async () => (await port.rows("level_spaces")).filter((r) => String(r["level_id"]) === world.idOf("level:harbour")).length;
    const before = await spaces();
    await press(field(column(page, "Harbour"), "Feedback"));
    await press(control(page, "Save"));
    expect(textOf(dialog())).toContain("It would no longer open Feedback.");
    await press(control(dialog(), "Change it for everybody"));
    const from = field(dialog(), "From");
    await type(from, "2027-01-20");
    await press(control(dialog(), "Send 33 mails"));
    expect(textOf(dialog())).toContain("Not before");
    await type(field(dialog(), "From"), from.min);
    await press(control(dialog(), "Send 33 mails"));
    expect(await spaces()).toBe(before);
    expect((await port.rows("change_notices")).some((n) => n["body"] === "Harbour no longer opens Feedback.")).toBe(true);
    expect(textOf(page)).toContain("Harbour no longer opens Feedback.");
  });
  it("makes one, takes it off the offer page, and ends it", async () => {
    const world = new World();
    const { page, port } = await openTeam("level", { as: "mara", world, rest: "new" });
    await type(field(page, "Name"), "Friends");
    await press(control(page, "Make the level"));
    expect(textOf(page)).toContain("At least 1.00.");
    await type(field(page, "A month"), "5,50");
    // One that opens nothing is not put on sale.
    expect((field(page, /^Show on the offer page/) as HTMLInputElement).disabled).toBe(true);
    await press(field(page, "Feedback"));
    await press(field(page, /^Show on the offer page/));
    await press(control(page, "Make the level"));
    const made = async () => (await port.rows("levels")).find((l) => l["name"] === "Friends")!;
    expect(await made()).toMatchObject({ on_shop: true, active: true });
    expect(Number((await made())["price"])).toBe(5.5);
    await press(control(page, "End this level"));
    expect(textOf(dialog())).toContain("Nobody has it.");
    await press(control(dialog(), "End this level"));
    expect(await made()).toMatchObject({ on_shop: false, active: false });
    expect(textOf(page)).toContain("Put away");
  });
  it("tells a community without any what is free, and leads to a first one", async () => {
    const { page } = await openTeam("levels", { as: "mara", world: new World({ empty: true }) });
    expect(textOf(page)).toContain("Everything is free now.");
    expect(textOf(page)).toContain("Say who sells");
    await press(control(page, "Add a level"));
    expect(textOf(page.querySelector("h1"))).toBe("A new level");
    await type(field(page, "Name"), "Friends");
    await type(field(page, "A month"), "5");
    expect(textOf(page)).toContain("Say who sells first");
  });
  it("is not on sale while the terms or the withdrawal text are missing, and says free days do nothing while they are off", async () => {
    const world = new World();
    const port = sampleTeam({ as: "mara", world });
    const real = (await port.readiness())!;
    const shown = async (ready: Partial<Readiness>) => {
      port.readiness = async () => ({ ...real, ...ready });
      team.set({ port, view: "level", rest: world.idOf("level:harbour"), lost: false, settings: null, embedded: false, theme: "light", toast: null, menuOpen: false, version: 0 });
      await enter(port);
      return draw(<TeamApp />);
    };
    let page = await shown({});
    expect(textOf(page)).not.toContain("Free days do nothing yet");
    expect((field(page, /^Show on the offer page/) as HTMLInputElement).checked).toBe(true);
    page = await shown({ trials: false, legal: real.legal.map((l) => (l.kind === "withdrawal_info" ? { ...l, published: false } : l)) });
    expect(textOf(page)).toContain("Free days do nothing yet");
    expect((field(page, /^Show on the offer page/) as HTMLInputElement).checked).toBe(false);
  });
  it("is only read by the team", async () => {
    const world = new World();
    const { page } = await openTeam("levels", { as: "ben", world });
    expect(textOf(page)).toContain("The owner sets prices and texts.");
    expect(textOf(column(page, "Harbour"))).toContain("€19.00");
    expect(page.querySelectorAll("main input")).toHaveLength(0);
    expect(has((await openTeam("level", { as: "ben", world, rest: world.idOf("level:harbour") })).page, "Save")).toBe(false);
  });
});
