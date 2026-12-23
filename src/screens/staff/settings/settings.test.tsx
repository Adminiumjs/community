// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

import { sampleMember, World } from "../../../data/sample/memory.ts";
import { PARTS } from "../../../data/run/settings.ts";
import { clean, control, dialog, field, openTeam, press, textOf, type } from "../../../testing/render.tsx";

afterEach(clean);

describe("the settings", () => {
  for (const part of PARTS)
    it(`${part}: opens on the sample and on an empty install`, async () => {
      for (const world of [new World(), new World({ empty: true })]) {
        const { page } = await openTeam("settings", { as: "mara", world, rest: part });
        expect(page.querySelectorAll("h1")).toHaveLength(1);
        expect(textOf(page), part).toContain("Settings");
        expect(textOf(page)).not.toContain("can't be reached");
      }
    });
  it("says on the list what is missing", async () => {
    const { page } = await openTeam("settings", { as: "mara", world: new World({ empty: true }) });
    for (const words of ["No name yet", "No house rules yet", "Who runs this is missing", "No card yet"]) expect(textOf(page)).toContain(words);
  });
  it("the owner says which member somebody of the team is, by their address", async () => {
    const { page, port } = await openTeam("settings", { as: "mara", rest: "team" });
    const card = async () => (await port.rows("team")).find((c) => c["name"] === "Ben Okafor" || String(c["name"]).startsWith("Ben"))!;
    const jonas = (await port.rows("people", { most: 1 }))[0]!;
    await press(control(page, `Change: ${String((await card())["name"])}`));
    await type(field(dialog(), "Their e-mail as a member"), "nobody@example.org");
    await press(control(dialog(), "Save"));
    expect(textOf(dialog())).toContain("No member has this address.");
    expect((await card())["person_id"] ?? null).toBeNull();
    await type(field(dialog(), "Their e-mail as a member"), String(jonas["email"]).toUpperCase());
    await press(control(dialog(), "Save"));
    expect((await card())["person_id"]).toBe(jonas["id"]);
  });
  it("saves only what was changed, and refuses what cannot be", async () => {
    const { page, port } = await openTeam("settings", { as: "mara", rest: "talking" });
    await type(field(page, "Decide a report within (days)"), "0");
    await press(control(page, "Save"));
    expect(textOf(page)).toContain("A whole number from 1 to 30.");
    await type(field(page, "Decide a report within (days)"), "3");
    await press(control(page, "Save"));
    expect((await port.rows("settings"))[0]).toMatchObject({ report_days: 3, edit_hours: 24 });
  });
  it("without free joining, says who can still read what, and closes it to them", async () => {
    const world = new World();
    const { page } = await openTeam("settings", { as: "mara", world, rest: "joining" });
    const sees = async () => (await sampleMember({ world, as: "lucia" }).all("inside")).map((s) => s["name"]);
    expect(await sees()).toContain("Hello");
    await press(field(page, /^People may join for free/));
    await press(control(page, "Save"));
    expect(textOf(dialog())).toContain("18 people without a level can still read and write in them.");
    await press(control(dialog(), "Move 3"));
    expect(await sees()).not.toContain("Hello");
    expect((await sampleMember({ world, as: "ines" }).all("inside")).map((s) => s["name"])).toContain("Hello");
  });
  it("puts house rules in force once it said who is told", async () => {
    const { page, port } = await openTeam("settings", { as: "mara", rest: "rules" });
    await type(page.querySelector("textarea"), "Be kind.");
    await press(control(page, "Put them in force"));
    expect(textOf(page)).toContain("Say what changes.");
    await type(field(page, "What changed"), "Shorter.");
    await press(control(page, "Put them in force"));
    expect(textOf(dialog())).toMatch(/\d+ people get an e-mail with what changed\./);
    await press(control(dialog(), "Put them in force"));
    expect((await port.rows("house_rules")).filter((r) => r["state"] === "current").map((r) => r["body"])).toEqual(["Be kind."]);
  });
  it("makes, switches off and switches on a link, and asks a question", async () => {
    const { page, port } = await openTeam("settings", { as: "mara", world: new World({ empty: true }), rest: "joining" });
    await press(control(page, "Make a new link"));
    await type(field(dialog(), "What is it for?"), "The choir");
    await press(control(dialog(), "Make the link"));
    await press(control(page, "Switch it off"));
    await press(control(dialog(), "Switch it off"));
    expect((await port.rows("invitations"))[0]!["state"]).toBe("over");
    await press(control(page, "Switch it on again"));
    expect((await port.rows("invitations"))[0]!["state"]).toBe("active");
    await press(control(page, "Add a question"));
    await type(field(dialog(), "Your question"), "What do you sing?");
    await press(control(dialog(), "Save"));
    expect((await port.rows("join_questions")).map((q) => q["question"])).toEqual(["What do you sing?"]);
  });
  it("takes no accent that cannot be read", async () => {
    const { page } = await openTeam("settings", { as: "mara", rest: "looks" });
    await type(field(page, "Accent colour"), "#ffee00");
    expect(textOf(page)).toContain("would be hard to read");
    expect((control(page, "Save") as HTMLButtonElement).disabled).toBe(true);
  });
});
