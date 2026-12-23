// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

import { sampleTeam, World } from "../../../data/sample/memory.ts";
import { draw, clean, control, dialog, field, has, openTeam, press, textOf, type } from "../../../testing/render.tsx";
import { team } from "../../../staff/state.ts";
import Today from "./Today.tsx";

afterEach(clean);
const heads = (page: ParentNode) => [...page.querySelectorAll("h2")].map((h) => textOf(h));

describe("today", () => {
  it("says what waits, and leads there", async () => {
    const { page } = await openTeam("today", { as: "mara" });
    expect(textOf(page.querySelector("h1"))).toBe("Tuesday, 12 January");
    expect(heads(page)).toEqual(["Decide", "To settle", "Say hello", "Waiting for an answer, 4", "Want to join, 2", "Messages, 2", "Gone quiet, 6", "This week"]);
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
    const broken = { ...port, ask: (async (asked) => { const said = await port.ask(asked); for (const [k, q] of Object.entries(asked)) if ((q as { table: string }).table === "reports") said[k as keyof typeof said] = { ok: false }; return said; }) as typeof port.ask };
    team.set({ port: broken, view: "today", rest: null });
    const page = await draw(<Today port={broken} rest={null} />);
    expect(textOf(page.querySelector('[role="alert"]'))).toContain("This part could not be loaded.");
    expect(heads(page)).toContain("Want to join, 2");
  });
  it("settles a withdrawal the payment service could not end: one way, and the sum of that day", async () => {
    const world = new World();
    const noor = world.list("memberships").map((m) => world.open("memberships", m)).find((m) => m["status"] === "active" && Number(m["last_price"]) === 49 && String(m["joined_at"]) > "2027-01-01")!;
    world.insert("withdrawals", { membership_id: noor["id"]!, person_id: noor["person_id"]! });
    world.now += 4 * 86_400_000;
    const { page, port } = await openTeam("today", { as: "mara", world });
    const line = () => [...page.querySelectorAll("li, .rn-line")].find((l) => textOf(l).includes("withdrew from Studio"));
    await press(control(line()!, "Settle"));
    expect(textOf(dialog())).toContain("Goes back€37.93");
    expect(textOf(dialog())).not.toMatch(/run out|Leave it/);
    await press(control(dialog(), "End it and give back €37.93"));
    expect(line()).toBeUndefined();
    expect(await port.money(String(noor["id"]))).toMatchObject({ status: "ended" });
  });
  it("calls a withdrawal after the fourteen days late, and leaves the choice", async () => {
    const world = new World();
    const old = world.list("memberships").map((m) => world.open("memberships", m)).find((m) => m["status"] === "active" && String(m["joined_at"]) < "2026-12-01")!;
    world.insert("withdrawals", { membership_id: old["id"]!, person_id: old["person_id"]! });
    const { page } = await openTeam("today", { as: "mara", world });
    const line = () => [...page.querySelectorAll("li, .rn-line")].find((l) => textOf(l).includes("too late"));
    expect(textOf(line())).toContain("you don't have to give anything back");
    await press(control(line()!, "Settle"));
    await press(field(dialog(), /^Leave it as it is/));
    await type(dialog().querySelector("textarea"), "Told by mail that it came too late.");
    await press(control(dialog(), "Settle"));
    expect(line()).toBeUndefined();
  });
  it("settles the level of somebody who is not in, or leaves it with a reason", async () => {
    const world = new World();
    const level = world.list("levels").find((l) => Number(l["price"] ?? 0) > 0)!;
    const person = world.idOf(world.insert("people", { email: "out@example.org", name: "Pia", adult: true })["@label"]!);
    world.insert("admissions", { person_id: person, state: "refused" });
    world.insert("memberships", { person_id: person, level_id: world.idOf(level["@label"]!), status: "active", renews_at: "2027-02-01T11:00:00.000Z" });
    const { page, port } = await openTeam("today", { as: "mara", world });
    const line = () => [...page.querySelectorAll("li, .rn-line")].find((l) => textOf(l).includes("Pia was not let in and has"));
    expect(textOf(line())).toMatch(/It opens nothing for them, and .+ is charged on/);
    await press(control(line()!, "Settle"));
    await press(field(dialog(), /^Leave it as it is/));
    await press(control(dialog(), "Settle"));
    expect(textOf(dialog())).toContain("Write why.");
    await type(dialog().querySelector("textarea"), "A friend of the house.");
    await press(control(dialog(), "Settle"));
    expect(line()).toBeUndefined();
    expect((await port.rows("memberships", { where: [{ column: "person_id", op: "eq", value: person }] }))[0]).toMatchObject({ let_run_reason: "A friend of the house." });
    const ben = await openTeam("today", { as: "ben", world });
    expect(textOf(ben.page)).toContain("The owner settles this");
  });
});
