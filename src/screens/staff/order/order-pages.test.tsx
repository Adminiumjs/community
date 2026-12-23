// @vitest-environment happy-dom
/** Deciding, on the pages of the team: each as the person who does it. */
import { afterEach, describe, expect, it } from "vitest";

import { sampleMember, sampleTeam, World } from "../../../data/sample/memory.ts";
import { sendFromOutside } from "../../../data/order/reporting.ts";
import { clean, control, dialog, field, has, openTeam, press, textOf, type } from "../../../testing/render.tsx";

afterEach(clean);
const firstReport = async (world: World) => String((await sampleTeam({ world, as: "mara" }).rows("reports")).find((r) => r["state"] === "open" && r["source"] === "member")!["id"]);
const why = (within: ParentNode) => within.querySelector("textarea");
const RULE = "1. Talk about the drawing, not about the person.";

describe("the list", () => {
  it("opens for the owner and the team, on the sample and on an empty install", async () => {
    for (const as of ["mara", "ben"]) for (const world of [new World(), new World({ empty: true })]) {
      const { page } = await openTeam("reports", { as, world });
      expect(page.querySelectorAll("h1")).toHaveLength(1);
      expect(textOf(page)).toMatch(/An answer by Oskar|No open reports\./);
    }
  });
  it("an order by the police is the owner's alone", async () => {
    expect(has((await openTeam("reports", { as: "mara" })).page, "An order by the police")).toBe(true);
    expect(has((await openTeam("reports", { as: "ben" })).page, "An order by the police")).toBe(false);
  });
});

describe("a report", () => {
  it("shows what was said around it, who said so to the team only, and what came before; nothing is chosen for anybody", async () => {
    const world = new World();
    const { page } = await openTeam("report", { as: "ben", world, rest: await firstReport(world) });
    for (const words of ["An answer by Oskar", "I wrote that, and I'm not teaching anybody.", "Lucía Ferrer", "The names are for the team only.", "Paused for 7 days", "usual here"]) expect(textOf(page)).toContain(words);
    expect([...page.querySelectorAll<HTMLInputElement>("input[type=radio]")].filter((r) => r.checked).map((r) => textOf(r.closest("label")))).toEqual(["Against our rules"]);
    expect((control(page, "Decide") as HTMLButtonElement).disabled).toBe(true);
  });
  it("shows the mail before it goes, removes the answer, and lets it come back", async () => {
    const world = new World();
    const { page } = await openTeam("report", { as: "mara", world, rest: await firstReport(world) });
    await press(field(page, RULE));
    await press(field(page, /^Remove it/));
    await type(why(page), "It is about Leo, not about stairs.");
    await press(control(page, "Preview the mail"));
    expect(textOf(dialog())).toContain("This is what Oskar gets");
    expect(textOf(dialog())).toContain("It is about Leo, not about stairs.");
    await press(control(dialog(), "Decide and send"));
    expect(textOf(page)).toContain("Mara decided this");
    expect(textOf(page)).toContain("Removed. Nobody can open it.");
    await press(control(page, "Decide again"));
    // Nothing was broken: no rule has to be named.
    await press(field(page, /^Put it back/));
    await type(why(page), "Read again: it is harmless.");
    await press(control(page, "Decide"));
    expect(textOf(page)).not.toContain("Removed. Nobody can open it.");
    expect(world.list("comments").find((c) => String(c["body"]).startsWith("Then stop talking"))!["state"]).toBe("shown");
  });
  it("from outside: whoever looks picks the post, and it stays with the report", async () => {
    const world = new World();
    await sendFromOutside(sampleMember({ world, as: null }), { link: "somewhere in The Pier", reason: "illegal", note: "Markers for sale", name: "", email: "rosa@example.com", language: "en-US" });
    const id = String((await sampleTeam({ world, as: "mara" }).rows("reports")).find((r) => r["source"] === "outside" && r["state"] === "open")!["id"]);
    const { page, port } = await openTeam("report", { as: "ben", world, rest: id });
    expect(textOf(page)).toContain("We couldn't match this to a post.");
    expect(textOf(page)).toContain("Somebody without an account");
    await press(control(page, "Pick the post"));
    await press(control(dialog(), /^An? (post|answer) by Hanna|^An? (post|answer) by Greta/));
    expect(textOf(page)).toMatch(/An? (post|answer) by (Hanna|Greta)/);
    expect((await port.rows("reports")).find((r) => r["id"] === id)!["target"]).toMatch(/post|comment/);
    expect(has(page, "It is another post")).toBe(true);
  });
  it("a member's report names its post, and nobody changes that", async () => {
    const world = new World();
    const { page } = await openTeam("report", { as: "mara", world, rest: await firstReport(world) });
    expect(has(page, "It is another post")).toBe(false);
  });
  it("says so where there is none", async () => {
    const { page } = await openTeam("report", { as: "ben", rest: "999999" });
    expect(textOf(page)).toContain("This report isn't here");
  });
});

describe("an objection", () => {
  const objection = async (world: World) => `o-${String((await sampleTeam({ world, as: "mara" }).rows("objections")).find((o) => o["state"] === "open")!["id"])}`;
  it("is not answered by whoever decided, while there is somebody else", async () => {
    const world = new World();
    for (const d of world.list("decisions")) d["by_user"] = "ben";
    const rest = await objection(world);
    const texts = [];
    for (const as of ["mara", "ben"]) texts.push(textOf((await openTeam("report", { as, world, rest })).page));
    expect(texts.filter((x) => x.includes("You decided this."))).toHaveLength(1);
    expect(texts.filter((x) => x.includes("Your answer. Oskar will read it."))).toHaveLength(1);
  });
  it("that is right ends the pause at once", async () => {
    const world = new World();
    const rest = await objection(world);
    for (const as of ["mara", "ben"]) {
      const { page } = await openTeam("report", { as, world, rest });
      if (!has(page, "Oskar is right: take it back")) continue;
      await type(why(page), "You are right, it was in the same tone.");
      await press(control(page, "Oskar is right: take it back"));
      expect(textOf(page)).toContain("The objection was right");
    }
    expect(world.list("admissions").find((a) => a["@label"] === "admission:oskar")!["state"]).toBe("active");
  });
});

describe("pausing and banning", () => {
  const open = async (as: string, step: "Pause" | "Ban") => {
    const world = new World();
    const { page } = await openTeam("report", { as, world, rest: await firstReport(world) });
    await press(field(page, RULE));
    await press(field(page, new RegExp(`^${step}`)));
    await type(why(page), "The third time this week.");
    await press(control(page, /^Next/));
    return { world, page };
  };
  it("says the money before the press, asks what becomes of the answer, and pays back once", async () => {
    const { world } = await open("mara", "Ban");
    expect(textOf(dialog())).toContain("Oskar is out now.");
    expect(textOf(dialog())).toMatch(/End now and pay back the unused days: €\d/);
    expect(textOf(dialog())).toContain("a day that has begun counts as used");
    const ban = control(dialog(), /^Ban and pay back/) as HTMLButtonElement;
    expect(ban.disabled).toBe(true);
    await press(field(dialog(), "Remove it"));
    await press(ban);
    expect(textOf(dialog())).toContain("went back");
    expect(world.list("admissions").find((a) => a["@label"] === "admission:oskar")!["state"]).toBe("banned");
    // Two decisions: the person is out, and the answer is gone.
    expect(world.list("decisions").slice(-2).map((d) => d["state"]).sort()).toEqual(["banned", "removed"]);
    expect(world.list("decisions").find((d) => d["state"] === "banned" && d["person_id"] === "→person:oskar")).toMatchObject({ settled: "refunded" });
  });
  it("paying nothing back needs a reason the person reads", async () => {
    await open("mara", "Ban");
    await press(field(dialog(), "It stays where it is"));
    await press(field(dialog(), /^End now, pay nothing back/));
    const press_ = () => control(dialog(), "Ban, pay nothing back") as HTMLButtonElement;
    expect(press_().disabled).toBe(true);
    await type(field(dialog(), /^Why nothing\?/), "Adverts, after two warnings.");
    expect(press_().disabled).toBe(false);
  });
  it("the team bans and stops the renewal; the owner settles the rest", async () => {
    await open("ben", "Ban");
    expect(textOf(dialog())).toContain("The owner settles the rest.");
    expect(textOf(dialog())).not.toContain("pay back");
  });
  it("a pause says until when, and that the membership runs on", async () => {
    const { world } = await open("ben", "Pause");
    await press(field(dialog(), "It stays where it is"));
    await press(control(dialog(), "3 days"));
    expect(textOf(dialog())).toContain("Oskar can read but not write until");
    await press(control(dialog(), "Pause for 3 days"));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(world.list("decisions").at(-1)).toMatchObject({ state: "paused", days: 3 });
  });
});
