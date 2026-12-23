// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

import { World } from "../../../data/sample/memory.ts";
import { teamHref } from "../../../app/address.ts";
import { clean, control, dialog, draw, field, has, openMember, openTeam, press, textOf, type } from "../../../testing/render.tsx";
import { goTeam } from "../../../staff/state.ts";
import { act } from "react";

import { SampleBand } from "./parts/SampleBand.tsx";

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
  it("begins with whether anybody can get here, and shows no link before", async () => {
    const world = new World({ empty: true });
    const { page, port } = await openTeam("start", { as: "mara", world, reach: { open: false, address: null, mails: true } });
    expect(textOf(page.querySelector(".rn-step.yellow h3"))).toBe("Can people reach you?");
    expect(control(page, "Open Server settings").getAttribute("href")).toBe("/studio/settings");
    expect(control(page, "Open Server settings").getAttribute("href")).toBe("/studio/settings");
    expect(has(page, "Make the link")).toBe(false);
    expect(textOf(page)).toContain("The link comes here once people can reach you.");
    // Also where one was made before, and in the settings.
    await port.create("invitations", { label: "x", state: "active" });
    const again = await openTeam("start", { as: "mara", world, reach: { open: true, address: null, mails: true } });
    expect(again.page.querySelector("input[readonly]")).toBeNull();
    const settings = await openTeam("settings", { as: "mara", world, rest: "joining", reach: { open: true, address: null, mails: true } });
    expect(textOf(settings.page)).toContain("The links show here once people can reach you.");
    expect(textOf(settings.page)).not.toContain("/join/");
    expect(has(settings.page, "Copy the link")).toBe(false);
  });
  it("stays to be found under Settings", async () => {
    const { page } = await openTeam("settings", { as: "mara" });
    await press(control(page, /^The start list/));
    expect(textOf(page)).toContain("Before you sell");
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
  it("says what goes with the sample, and that a trial of payments counts as one", async () => {
    const world = new World();
    const { port } = await openTeam("today", { as: "mara", world });
    const page = await draw(<SampleBand port={port} trial />);
    expect(textOf(page)).toContain("You tried out payments.");
    await press(control(page, "Remove it"));
    expect(textOf(dialog())).toContain("and spaces, levels and posts too");
  });
});
