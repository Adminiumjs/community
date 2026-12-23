// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

import { World } from "../../../data/sample/memory.ts";
import { teamHref } from "../../../app/address.ts";
import { clean, control, dialog, field, has, openMember, openTeam, press, textOf, type } from "../../../testing/render.tsx";
import { goTeam } from "../../../staff/state.ts";
import { act } from "react";

afterEach(clean);

describe("an install with nothing in it", () => {
  it("goes from nothing to a community a first member can join, on the pages alone", async () => {
    const world = new World({ empty: true });
    const { page, port } = await openTeam("today", { as: "mara", world });
    // Today is the start list while nobody ever knocked.
    expect(textOf(page.querySelector("h1"))).toBe("Good evening, Mara.");
    expect(textOf(page.querySelector(".rn-step.yellow h3"))).toBe("Show who you are");

    await press(control(page, "Do it"));
    await type(field(dialog(), "Your name"), "");
    await press(control(dialog(), "Save"));
    expect(textOf(dialog())).toContain("Give it a name first.".slice(0, 9));
    await type(field(dialog(), "What is your community called?"), "The Tuesday Choir");
    await type(field(dialog(), "Your name"), "Mara");
    await press(control(dialog(), "Save"));
    expect(textOf(page)).toContain("The Tuesday Choir");

    await press(control(page, "Write it"));
    await type(field(dialog(), "Your welcome"), "I started this because I sing in the car.");
    await press(control(dialog(), "Put it up"));
    expect(textOf(page)).toContain("Your welcome, in Announcements");

    await press(control(page, "Use this one"));
    expect(textOf(page)).toContain("Your question, in Hello");
    expect(textOf(page.querySelector("h1"))).toBe("One more thing.");

    await press(control(page, "Make the link"));
    const [invitation] = await port.rows("invitations");
    expect(invitation).toMatchObject({ label: "The first ones", state: "active" });
    expect(page.querySelector<HTMLInputElement>("input[readonly]")!.value).toContain(`/join/${String(invitation!["code"] ?? "")}`);
    expect(textOf(page)).toContain("Nobody has used it yet.");
    // What only selling needs stays open, and says what it is for.
    expect(textOf(page)).toContain("Make your levels");

    // The visitor's page has the name; no one was asked for anything else.
    const visitor = await openMember("home", { world, as: null });
    expect(textOf(visitor.page)).toContain("The Tuesday Choir");
  });
  it("says that a link is off, and makes another", async () => {
    const world = new World({ empty: true });
    const { page, port } = await openTeam("start", { as: "mara", world });
    await press(control(page, "Make the link"));
    const [row] = await port.rows("invitations");
    await port.update("invitations", String(row!["id"]), { state: "over" });
    await act(async () => goTeam("start"));
    const again = await openTeam("start", { as: "mara", world });
    expect(textOf(again.page)).toContain("This link was switched off. Nobody can come in with it.");
    await press(control(again.page, "Make a new link"));
    expect(has(again.page, "Copy the link")).toBe(true);
  });
  it("is the owner's alone", async () => {
    const { page } = await openTeam("start", { as: "ben" });
    expect(textOf(page)).not.toContain("Show who you are");
    expect(teamHref("start")).toContain("start");
  });
});
