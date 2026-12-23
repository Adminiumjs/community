// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

import { sampleTeam, World } from "../../../data/sample/memory.ts";
import { draw, clean, control, dialog, has, openTeam, press, textOf } from "../../../testing/render.tsx";
import { team } from "../../../staff/state.ts";
import Today from "./Today.tsx";

afterEach(clean);
const heads = (page: ParentNode) => [...page.querySelectorAll("h2")].map((h) => textOf(h));

describe("today", () => {
  it("says what waits, and leads there", async () => {
    const { page } = await openTeam("today", { as: "mara" });
    expect(textOf(page.querySelector("h1"))).toBe("Tuesday, 12 January");
    expect(heads(page)).toEqual(["Decide", "To settle", "Say hello", "Waiting for an answer, 4", "Want to join, 2", "Messages, 2", "Gone quiet, 6", "This week"]);
    await press(control(page, /^Does this need a second line\?/));
    expect(textOf(dialog())).toContain("Nobody has answered yet");
  });
  it("leaves the money to the owner", async () => {
    const { page } = await openTeam("today", { as: "ben" });
    expect(textOf(page)).toContain("The owner settles this");
    expect(has(page, "Settle")).toBe(false);
  });
  it("is a friendly page when nothing waits", async () => {
    const world = new World({ empty: true });
    const { port } = await openTeam("today", { as: "mara", world });
    // Somebody was here once: from then on Today is Today, not the start list.
    const person = await port.create("people", { email: "a@example.com", name: "Ada" }).catch(() => world.insert("people", { email: "a@example.com", name: "Ada" }));
    world.insert("admissions", { person_id: person["id"], state: "left" });
    const page = await draw(<Today port={sampleTeam({ world })} rest={null} />);
    expect(heads(page)[0]).toBe("Nothing waits for you.");
    expect(textOf(page)).toContain("Pick a date for something");
  });
  it("says of one part that it could not be read, and shows the others", async () => {
    const port = sampleTeam();
    const broken = { ...port, rows: (table: string, asked?: Parameters<typeof port.rows>[1]) => (table === "reports" ? Promise.reject(new Error("no")) : port.rows(table, asked)) };
    team.set({ port: broken, view: "today", rest: null });
    const page = await draw(<Today port={broken} rest={null} />);
    expect(textOf(page.querySelector('[role="alert"]'))).toContain("This part could not be loaded.");
    expect(heads(page)).toContain("Want to join, 2");
  });
});
