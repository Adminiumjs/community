// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { sampleMember, World } from "../../../data/sample/memory.ts";
import { clean, control, dialog, field, has, openTeam, press, settle, textOf, type } from "../../../testing/render.tsx";

afterEach(clean);
const idOf = (world: World, key: string) => world.idOf(key);
const answer = (page: ParentNode) => textOf(page.querySelector(".rn-who"));

describe("who can see this", () => {
  it("says it in the table, in number and by an example", async () => {
    const world = new World();
    const { page } = await openTeam("space", { as: "mara", world, rest: idOf(world, "space:feedback") });
    expect(textOf(page.querySelector('tr[data-on="true"]'))).toMatch(/^Feedback ?Harbour and Studio, 41 people/);
    expect(answer(page)).toMatch(/^41 people\..+, for example, can't\./);
  });
  it("asks before it lets more people in, names them, and says that they read what is there", async () => {
    const world = new World();
    const { page } = await openTeam("space", { as: "mara", world, rest: idOf(world, "space:feedback") });
    await press(field(page, "Everybody who joined"));
    expect(answer(page)).toMatch(/^59 people\./);
    await press(control(page, "Save"));
    expect(textOf(dialog())).toMatch(/18 people will see it who couldn't before: .+ and 15 more\. The \d+ posts that are in it already can be read too/);
    expect(textOf(dialog())).toContain("It was part of Harbour and Studio.");
    expect((await sampleMember({ world, as: "lucia" }).all("inside")).some((s) => s["name"] === "Feedback")).toBe(false);
    await press(control(dialog(), "Save"));
    expect((await sampleMember({ world, as: "lucia" }).all("inside")).some((s) => s["name"] === "Feedback")).toBe(true);
  });
  it("does not take from people what they bought", async () => {
    const world = new World();
    const { page, port } = await openTeam("space", { as: "mara", world, rest: idOf(world, "space:feedback") });
    await press(field(page, "Harbour"));
    expect(textOf(page)).toContain("33 people have Harbour, and this space is part of it");
    const before = (await port.rows("level_spaces")).length;
    await press(control(page, "Save"));
    expect((await port.rows("level_spaces")).length).toBe(before);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
  it("makes a space as a draft, which only the team sees, and opens it", async () => {
    const world = new World();
    const { page, port } = await openTeam("space", { as: "ben", world, rest: "new" });
    await press(control(page, "Keep as a draft"));
    expect(textOf(page)).toContain("Give it a name.");
    await type(field(page, "Name"), "Spring walk");
    await press(control(page, "Keep as a draft"));
    const made = async () => (await port.rows("spaces")).find((s) => s["name"] === "Spring walk")!;
    expect(await made()).toMatchObject({ door: "shut", access: "all" });
    expect(textOf(page.querySelector('tr[data-on="true"]'))).toContain("only the team");
    expect(answer(page)).toContain("Once you open it.");
    await press(control(page, "Open the space"));
    expect((await made())["door"]).toBe("in");
  });
  it("closes one with a word on what goes out of sight, and never the members' own", async () => {
    const world = new World();
    const { page } = await openTeam("space", { as: "mara", world, rest: idOf(world, "space:feedback") });
    await press(control(page, "Close the space"));
    expect(textOf(dialog())).toMatch(/Nothing is deleted\. You can open it again\./);
    expect(textOf(dialog())).toContain("42 people have Harbour or Studio");
    const members = await openTeam("space", { as: "mara", world, rest: idOf(world, "space:members") });
    expect(has(members.page, "Close the space")).toBe(false);
    expect(textOf(members.page)).toContain("Everybody who joined has this space");
  });
  it("names a helper, and says of whom it takes the space with the list", async () => {
    const world = new World();
    const { page, port } = await openTeam("space", { as: "ben", world, rest: idOf(world, "space:hello") });
    await press(control(page, "Name a helper"));
    await type(dialog().querySelector("input"), "Luc");
    await act(async () => { await new Promise((go) => setTimeout(go, 400)); });
    await settle();
    await press(control(dialog(), /Lucía/));
    expect((await port.rows("space_people")).some((r) => String(r["space_id"]) === idOf(world, "space:hello") && r["role"] === "helper" && r["left_at"] == null)).toBe(true);
    expect(textOf(page)).toContain("Lucía can hide with a reason, nothing else.");
    await press(control(page, /^Remove Lucía/));
    expect(textOf(dialog())).toContain("still sees Hello");
  });
  it("leaves to the owner what a level opens", async () => {
    const world = new World();
    const { page } = await openTeam("space", { as: "ben", world, rest: idOf(world, "space:feedback") });
    expect(field(page, "Everybody who joined").disabled).toBe(true);
    expect(textOf(page)).toContain("What a level opens is the owner's to change.");
  });
  it("shows the spaces as one person has them", async () => {
    const world = new World();
    const { page } = await openTeam("space", { as: "mara", world, rest: idOf(world, "space:feedback") });
    await press(control(page, /^Preview as/));
    const rows = () => [...dialog().querySelectorAll("li")].map((l) => textOf(l));
    expect(rows()).toContain("Feedbackdoesn't see it");
    await type(dialog().querySelector("select"), idOf(world, "person:ines"));
    expect(rows()).toContain("Feedbackreads, posts and answers");
  });
});
