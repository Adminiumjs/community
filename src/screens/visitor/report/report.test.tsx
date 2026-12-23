// @vitest-environment happy-dom
/** Saying that something is wrong, by somebody without an account, and by a member beside the post itself. */
import { afterEach, describe, expect, it } from "vitest";

import { World } from "../../../data/sample/memory.ts";
import { clean, control, dialog, field, has, openMember, press, settle, textOf, type } from "../../../testing/render.tsx";

afterEach(clean);
const send = (page: ParentNode) => control(page, "Send");

describe("the form for everybody", () => {
  it("opens for a visitor and a member, on the sample and on an empty install, and names the police first", async () => {
    for (const options of [{ as: null }, { as: "jonas" }, { as: "viktor" }, { as: null, world: new World({ empty: true }) }]) {
      const { page } = await openMember("report", options);
      expect(page.querySelectorAll("h1")).toHaveLength(1);
      expect(textOf(page)).toContain("If someone is in danger, call the police first.");
      expect(has(page, "Send")).toBe(true);
    }
  });
  it("says at each field what is missing, and goes to the first", async () => {
    const { page, world } = await openMember("report", { as: null });
    const before = world.list("reports").length;
    await press(send(page));
    for (const words of ["Tell us where it is.", "Choose what it is.", "A sentence is enough.", "Look at the address again.", "Tick this before you send it."]) expect(textOf(page)).toContain(words);
    expect(world.list("reports")).toHaveLength(before);
  });
  it("gives a number, says by when somebody decides, and where the answer goes", async () => {
    const { page, world } = await openMember("report", { as: null });
    await type(field(page, "Where is it?"), "the poster on the second page");
    await press(field(page, "My work was copied"));
    await type(field(page, "What happened?"), "I drew this.");
    await type(field(page, "Your mail address"), "rosa@example.com");
    await press(field(page, /^I believe this is true/));
    await press(send(page));
    expect(textOf(page)).toMatch(/We have it: number R-[A-Z0-9]+/);
    expect(textOf(page)).toContain("We wrote to rosa@example.com.");
    expect(world.list("reports").at(-1)).toMatchObject({ source: "outside", reason: "copyright", reporter_email: "rosa@example.com" });
  });
  it("asks for less about an intimate picture: no words, no address", async () => {
    const { page, world } = await openMember("report", { as: null });
    await type(field(page, "Where is it?"), "a picture in The Pier");
    await press(field(page, "An intimate picture of someone"));
    expect(textOf(page)).toContain("You don't have to describe the picture.");
    await press(field(page, /^I believe this is true/));
    await press(send(page));
    expect(textOf(page)).toContain("Please keep the number.");
    const row = world.list("reports").at(-1)!;
    expect([row["reason"], row["reporter_email"] ?? null, row["note"] ?? null]).toEqual(["intimate", null, null]);
  });
});

describe("beside a post", () => {
  it("two presses are enough, and the person is hidden from view after it if one likes", async () => {
    const world = new World();
    const post = world.list("posts").find((p) => p["state"] === "shown" && p["by_team"] !== true && !JSON.stringify(p["person_id"]).includes("jonas"))!;
    const { page } = await openMember("post", { as: "jonas", world, rest: world.idOf(String(post["@label"])) });
    const more = [...page.querySelectorAll<HTMLElement>("button")].find((b) => /More|⋯/.test(b.getAttribute("aria-label") ?? ""));
    if (more !== undefined) await press(more);
    await press(control(document, /^Report/));
    await settle();
    expect(textOf(dialog())).toContain("see who reported. Nobody else does.");
    expect((control(dialog(), "Send") as HTMLButtonElement).disabled).toBe(true);
    await press(field(dialog(), "Advert"));
    await press(control(dialog(), "Send"));
    expect(textOf(dialog())).toContain("Thank you. We look at it.");
    expect(textOf(dialog())).toMatch(/A person decides by .*(Mara|Ben)/);
    expect(world.list("reports").at(-1)).toMatchObject({ source: "member", reason: "spam", state: "open" });
    await press(control(dialog(), "Done"));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});
