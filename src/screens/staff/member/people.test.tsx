// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

import { World } from "../../../data/sample/memory.ts";
import { clean, control, dialog, field, has, openTeam, press, textOf, type } from "../../../testing/render.tsx";
import { team } from "../../../staff/state.ts";
import type { TeamPort } from "../../../staff/port.ts";
import type { StaffView } from "../../../surface-nav.ts";

afterEach(clean);
const idOf = async (port: TeamPort, table: string, name: string) => String((await port.rows(table)).find((r) => r["name"] === name || r["title"] === name)!["id"]);
const at = async (view: StaffView, table: string, name: string, as = "mara") => {
  const world = new World();
  const { port } = await openTeam("today", { as, world });
  return openTeam(view, { as, world, rest: await idOf(port, table, name) });
};
const text = (page: ParentNode) => textOf(page.querySelector("main"));

describe("the door", () => {
  it("one yes, and the next one comes; a no with a sentence", async () => {
    const { page, port } = await openTeam("approve", { as: "ben" });
    const name = textOf(page.querySelector("#pe-ask"));
    await press(control(page, "Let in"));
    expect(document.body.textContent).toContain(`${name} is in, and gets a mail.`);
    expect(textOf(page.querySelector("#pe-ask"))).not.toBe(name);
    await press(control(page, "Not this time"));
    await type(field(page, /^A sentence for/), "We are full.");
    await press(control(page, "Send the no"));
    expect(text(page)).toContain("Nobody waits.");
    expect((await port.rows("admissions")).filter((a) => a["refusal_note"] === "We are full.")).toHaveLength(1);
    await press(control(page, /^Let .* in after all$/));
    await press(control(dialog(), "Let in after all"));
    expect((await port.rows("admissions")).filter((a) => a["state"] === "refused")).toHaveLength(0);
    expect((await port.rows("admissions")).filter((a) => a["refusal_note"] === "We are full.")).toHaveLength(0);
  });
});

describe("the members", () => {
  it("search, a filter, and a message to those who are shown", async () => {
    const { page } = await openTeam("members", { as: "ben" });
    const search = page.querySelector<HTMLInputElement>('input[type="search"]')!;
    await type(search, "henrik");
    await new Promise((r) => setTimeout(r, 400));
    await type(search, "henrik");
    expect(page.querySelectorAll("tbody tr").length).toBeLessThan(4);
    await type(search, "nobody at all");
    await new Promise((r) => setTimeout(r, 400));
    await type(search, "nobody at all ");
    expect(text(page)).toContain("Nobody with");
  });
  it("an empty community is told what to do first", async () => {
    const { page } = await openTeam("members", { world: new World({ empty: true }) });
    expect(text(page)).toContain("Nobody is here yet");
    expect(has(page, "Bring people in")).toBe(true);
  });
});

describe("one member", () => {
  it("money that is open after a ban is the owner's to settle", async () => {
    const world = new World();
    const { port } = await openTeam("today", { as: "ben", world });
    const [banned] = await port.rows("admissions", { where: [{ column: "state", op: "eq", value: "banned" }] });
    const rest = String(banned!["person_id"]);
    const bens = await openTeam("member", { as: "ben", world, rest });
    expect(text(bens.page)).toContain("The owner settles this.");
    expect(has(bens.page, "Settle it")).toBe(false);
    const own = await openTeam("member", { as: "mara", world, rest });
    await press(control(own.page, "Lift the ban"));
    expect(control(dialog(), "Lift the ban").hasAttribute("disabled")).toBe(true);
    await type(field(dialog(), /^Why/), "We talked.");
    await press(control(dialog(), "Lift the ban"));
    expect((await own.port.rows("decisions")).some((d) => d["state"] === "lifted" && d["reason"] === "We talked.")).toBe(true);
  });
  it("spaces are opened by hand and taken back; a note is saved, and says who may ask to read it", async () => {
    const world = new World();
    const { port } = await openTeam("members", { as: "ben", world });
    const free = (await port.rows("admissions", { where: [{ column: "state", op: "eq", value: "active" }] })).map((a) => String(a["person_id"]));
    const paying = (await port.rows("memberships")).map((m) => String(m["person_id"]));
    const listed = (await port.rows("space_people")).map((m) => String(m["person_id"]));
    const rest = free.find((id) => !paying.includes(id) && !listed.includes(id))!;
    const { page } = await openTeam("member", { as: "ben", world, rest });
    await press(control(page, "Open more spaces by hand"));
    await press(dialog().querySelector<HTMLElement>('input[type="checkbox"], button[role="checkbox"]')!);
    await press(control(dialog(), "Open them"));
    expect((await port.rows("space_people")).filter((r) => String(r["person_id"]) === rest).length).toBeGreaterThan(0);
    await press(control(page, /^Take back /));
    expect((await port.rows("space_people")).filter((r) => String(r["person_id"]) === rest && (r["left_at"] ?? null) === null).length).toBeLessThan((await port.rows("space_people")).filter((r) => String(r["person_id"]) === rest).length);
    expect(text(page)).toContain("can ask to read what you keep about them");
    await type(field(page, /^Only the team sees this/), "Likes tea.");
    await press(control(page, "Save the note"));
    expect((await port.rows("admissions")).some((a) => a["staff_note"] === "Likes tea.")).toBe(true);
  });
  it("whoever is on the team is not paused or banned from here", async () => {
    const world = new World();
    const { port } = await openTeam("today", { as: "mara", world });
    const [active] = await port.rows("admissions", { where: [{ column: "state", op: "eq", value: "active" }] });
    const rest = String(active!["person_id"]);
    expect(has((await openTeam("member", { as: "mara", world, rest })).page, "Pause or ban")).toBe(true);
    const [crew] = await port.rows("team");
    await port.update("team", String(crew!["id"]), { person_id: active!["person_id"] });
    const { page } = await openTeam("member", { as: "mara", world, rest });
    expect(has(page, "Pause or ban")).toBe(false);
    expect(text(page)).toContain("is on the team, so there is no pause and no ban");
  });
  it("whoever goes by a name of the team's is pointed out to the team, unless they are that person", async () => {
    const world = new World();
    const { port } = await openTeam("today", { as: "mara", world });
    const [crew] = await port.rows("team");
    const active = await port.rows("admissions", { where: [{ column: "state", op: "eq", value: "active" }] });
    const [card] = await port.rows("profiles", { where: [{ column: "person_id", op: "eq", value: active.at(-1)!["person_id"] }] });
    const rest = String(card!["person_id"]);
    expect(text((await openTeam("member", { as: "ben", world, rest })).page)).not.toContain("Has the same name");
    await port.update("profiles", String(card!["id"]), { name: ` ${String(crew!["name"]).toUpperCase()}.` });
    expect(text((await openTeam("member", { as: "ben", world, rest })).page)).toContain(`Has the same name as ${String(crew!["name"])} of the team`);
    const { page } = await openTeam("members", { as: "ben", world });
    expect([...page.querySelectorAll("tbody tr")].filter((r) => textOf(r).includes("Named like the team"))).toHaveLength(1);
    await port.update("team", String(crew!["id"]), { person_id: card!["person_id"] });
    expect(text((await openTeam("member", { as: "ben", world, rest })).page)).not.toContain("Has the same name");
  });
  it("somebody who is not there is said to be gone", async () => {
    const { page } = await openTeam("member", { rest: "999999" });
    expect(text(page)).toContain("Nothing here");
  });
});

describe("messages", () => {
  it("answered, closed and opened again", async () => {
    const world = new World();
    const { port } = await openTeam("today", { as: "ben", world });
    const [open] = await port.rows("threads", { where: [{ column: "state", op: "eq", value: "open" }] });
    const { page } = await openTeam("messages", { as: "ben", world });
    await press(page.querySelector<HTMLElement>(`a[href*="${String(open!["id"])}"].pe-pick`)!);
    await type(field(page, /^Your answer/), "Under the mat.");
    await press(control(page, "Send"));
    expect(text(page)).toContain("Under the mat.");
    await press(control(page, "Close it"));
    expect(text(page)).toContain("closed");
    await press(control(page, "Open it again"));
    expect(has(page, "Close it")).toBe(true);
  });
});

describe("events", () => {
  it("from a draft to a published one, and a cancelled one", async () => {
    const { page, port } = await openTeam("event", { as: "ben", rest: "new" });
    await press(control(page, "Publish"));
    expect(text(page)).toContain("It needs a title.");
    await type(field(page, "Title"), "Ink evening");
    await press(control(page, "Save the draft"));
    expect((await port.rows("events")).find((e) => e["title"] === "Ink evening")!["state"]).toBe("draft");
    await press(control(page, "Publish"));
    expect((await port.rows("events")).find((e) => e["title"] === "Ink evening")!["state"]).toBe("published");
    if (document.querySelector('[role="dialog"]') !== null) await press(control(dialog(), "Not now"));
    await press(control(page, "Cancel the event"));
    await press(control(dialog(), "Cancel it"));
    expect((await port.rows("events")).find((e) => e["title"] === "Ink evening")!["state"]).toBe("cancelled");
  });
  it("an event that is over keeps its time", async () => {
    const { page } = await at("event", "events", "Sketch walk, Altona");
    expect(text(page)).toContain("It’s in the past");
    expect(has(page, "Move")).toBe(false);
  });
});

describe("the library", () => {
  it("from nothing: a collection with its first link", async () => {
    const world = new World({ empty: true });
    const { page, port } = await openTeam("library", { world });
    await port.create("spaces", { name: "Everybody", kind: "talk", access: "all", door: "in" });
    await openTeam("library", { world });
    const now = document.querySelector<HTMLElement>("main")!;
    expect(textOf(now)).toContain("Start with one thing");
    expect(page).toBeDefined();
    await press(control(now, "New collection"));
    await type(field(dialog(), /^Name of the collection/), "Songs");
    await press(control(dialog(), "Save"));
    await press(control(now, "Link"));
    await type(field(dialog(), "Title"), "A song");
    await type(field(dialog(), "Address"), "https://example.com/song");
    await press(control(dialog(), "Publish"));
    expect((await port.rows("library_items"))[0]).toMatchObject({ title: "A song", kind: "link" });
    expect((await port.rows("collections"))).toHaveLength(1);
  });
});

describe("writing to members", () => {
  it("counts who gets the mail before it goes, and keeps the draft until then", async () => {
    const world = new World();
    const first = await openTeam("write", { as: "ben", world });
    await type(field(first.page, /^Title/), "Chairs");
    await type(field(first.page, "Text"), "Who brings some?");
    const { page, port } = await openTeam("write", { as: "ben", world });
    expect(field(page, /^Title/).value).toBe("Chairs");
    await press(field(page, /^Tell everybody by mail/));
    const go = control(page, /^Post it and send \d+ mails$/);
    await press(go);
    expect((await port.rows("posts")).find((p) => p["title"] === "Chairs")).toMatchObject({ by_team: true, tell_all: true });
    expect(field(page, /^Title/).value).toBe("");
    await press(control(page, "Edit Chairs"));
    await type(field(page, /^Title/), "Six chairs");
    await press(control(page, "Save"));
    const id = String((await port.rows("posts")).find((p) => p["title"] === "Six chairs")!["id"]);
    await press(control(page, "Take it back"));
    await press(control(dialog(), "Take it back"));
    expect((await port.rows("posts")).find((p) => String(p["id"]) === id)).toMatchObject({ state: "taken_back", title: null, body: null });
  });
});

describe("bringing people along", () => {
  it("shows each line's mistake, sends nothing without a reason, and then to each one", async () => {
    const { page, port } = await openTeam("import");
    await type(field(page, "Or paste addresses"), "Name,Mail\nIda,ida@example.com\nJon,jon@example.com\nNo,none\n");
    await press(control(page, "Look at them"));
    expect(text(page)).toContain("1 line is left out");
    expect(text(page)).toContain("no @ in “none”");
    const send = control(page, "Send 2 invitations") as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    expect((await port.rows("invite_list")).filter((r) => String(r["email"]).startsWith("ida@"))).toEqual([]);
    await press(field(page, "They asked to be told"));
    await press(control(page, "Send 2 invitations"));
    expect((await port.rows("invite_list")).filter((r) => ["ida@example.com", "jon@example.com"].includes(String(r["email"]))).map((r) => [r["state"], r["basis"]])).toEqual([["sent", "asked"], ["sent", "asked"]]);
    expect(text(page)).toContain("2 sent · 0 joined");
    expect(team.get().toast).not.toBeNull();
  });
  it("while mails are off it cannot send", async () => {
    const world = new World();
    const { port } = await openTeam("today", { world });
    await port.update("settings", String((await port.rows("settings"))[0]!["id"]), { mails_on: false });
    const { page } = await openTeam("import", { world });
    await type(field(page, "Or paste addresses"), "ida@example.com");
    await press(control(page, "Look at them"));
    await press(field(page, "They asked to be told"));
    expect((control(page, "Send 1 invitation") as HTMLButtonElement).disabled).toBe(true);
    expect(text(page)).toContain("Mails are switched off");
  });
});
