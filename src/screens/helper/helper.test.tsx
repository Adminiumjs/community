// @vitest-environment happy-dom
/** What somebody who keeps order in a space sees and does, and what stays the team's. */
import { afterEach, describe, expect, it } from "vitest";

import { clean, control, dialog, field, has, openMember, press, textOf, type } from "../../testing/render.tsx";

afterEach(clean);

describe("reported in your spaces", () => {
  it("shows the words and nothing about who said so, no address, no payment, no ban", async () => {
    const { page } = await openMember("reported", { as: "tomasz" });
    expect(textOf(page)).toContain("You keep order here: The Pier.");
    expect(textOf(page)).toContain("Then stop talking as if you were.");
    expect(textOf(page)).not.toMatch(/Lucía|@|€|Ban\b|Remove/);
  });
  it("hides with a reason, says who decides, and tells the team when it was the wrong one", async () => {
    const { page, world } = await openMember("reported", { as: "tomasz" });
    await press(control(page, "Hide with a reason"));
    expect((control(dialog(), "Hide it") as HTMLButtonElement).disabled).toBe(true);
    await press(field(dialog(), "Insult"));
    await press(control(dialog(), "Hide it"));
    expect(world.list("hides").at(-1)).toMatchObject({ reason: "Insult.", target: "comment" });
    expect(world.list("comments").filter((c) => c["state"] === "hidden")).not.toHaveLength(0);
    expect(textOf(page)).toContain("Oskar was told why, not by whom.");
    expect(textOf(page)).toContain("Nothing else is reported.");
    await press(control(page, "Was that the wrong one?"));
    await type(dialog().querySelector("textarea"), "Sorry, I meant another one.");
    await press(control(dialog(), "Tell the team"));
    // The team reads which one it was, too.
    expect(String(world.list("thread_messages").at(-1)!["body"])).toMatch(/^Sorry, I meant another one\.[^]*Then stop talking/);
  });
  it("says so to somebody who keeps no order, and to nobody else", async () => {
    const { page } = await openMember("reported", { as: "jonas" });
    expect(textOf(page)).toContain("You don't keep order in a space at the moment");
    expect(has(page, "Hide with a reason")).toBe(false);
  });
});
