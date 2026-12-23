// @vitest-environment happy-dom
/** Both sides on the sample: every address draws a page, whoever comes to it, and nobody is offered what they may not open. */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TEAM_MENU } from "../staff/nav.ts";
import { SURFACE_NAV, SURFACE_PARAMS, type MemberView, type StaffView } from "../surface-nav.ts";
import { clean, control, draw, openMember, openTeam, press, settle, textOf } from "../testing/render.tsx";
import { keepWay, keptWay } from "./way.ts";
import { sampleMember } from "../data/sample/memory.ts";
import { app, EMPTY, go, lapse, refresh } from "../state/app.ts";
import { leadsNowhere } from "./address.ts";
import { MemberApp, OPEN, OWN, ROUTES } from "./MemberApp.tsx";
import { TEAM_ROUTES } from "./TeamApp.tsx";

afterEach(clean);
const all = [...SURFACE_NAV, ...SURFACE_PARAMS];
const MEMBER_VIEWS = [...new Set(all.filter((e) => e.side === "customer").map((e) => e.view as MemberView))];
const TEAM_VIEWS = [...new Set(all.filter((e) => e.side === "staff").map((e) => e.view as StaffView))];

describe("the members' side", () => {
  it("has a page for every address", () => expect(MEMBER_VIEWS.filter((v) => v !== "signin" && ROUTES[v] === undefined)).toEqual([]));
  for (const view of MEMBER_VIEWS)
    it(`${view}: a member, and a visitor`, async () => {
      const { page } = await openMember(view, { as: "jonas" });
      expect(page.querySelectorAll("h1"), textOf(page)).toHaveLength(1);
      expect(page.querySelector("main")).not.toBeNull();
      await openMember(view);
      // What is not open to everybody asks for a sign-in, and keeps where they were going.
      expect(app.get().view).toBe(OPEN.has(view) || view === "home" ? view : "signin");
      if (!OPEN.has(view) && view !== "home") expect(app.get().after).toMatchObject({ view });
    });
  it("somebody who still waits reads how it stands, and opens nothing inside", async () => {
    const { page } = await openMember("space", { as: "malte", rest: "1" });
    expect(OWN.has("space")).toBe(false);
    expect(textOf(page)).not.toContain("The Pier");
  });
  it("an address that names nothing here says so, to a visitor too, and home is one press away", async () => {
    expect(["", "/", "/events", "/events/12", "/legal/terms"].map((p) => leadsNowhere("customer", `/apps/community/customer/${p.slice(1)}`, "/apps/community/customer/"))).toEqual([false, false, false, false, false]);
    expect(["privacy", "today", "s", "pay/a/b"].map((p) => leadsNowhere("customer", `/${p}`, "/"))).toEqual([true, true, true, true]);
    expect([leadsNowhere("staff", "/today", "/"), leadsNowhere("staff", "/account", "/")]).toEqual([false, true]);
    for (const as of ["jonas", null]) {
      const { page } = await openMember("home", { as });
      act(() => app.set({ lost: true }));
      expect(textOf(page)).toContain("This address leads nowhere");
      act(() => go("home"));
      expect(textOf(page)).not.toContain("This address leads nowhere");
    }
  });
  it("in German, and mirrored in Arabic", async () => {
    expect(textOf((await openMember("home", { as: "jonas", locale: "de-DE" })).page)).toContain("Räume");
    expect((await openMember("home", { as: "jonas", locale: "ar-EG" })).page.querySelector(".com")?.getAttribute("dir")).toBe("rtl");
  });
  it("takes everything off the screen when the sign-in runs out, says why, and keeps where they were", async () => {
    const { page } = await openMember("events", { as: "jonas" });
    lapse();
    await settle();
    expect(textOf(page)).toContain("You were away for a while");
    expect(app.get()).toMatchObject({ me: null, spaces: [], after: { view: "events" } });
  });
  it("says so when Adminium does not answer", async () => expect(textOf((await openMember("home", { as: "jonas", offline: true })).page)).toContain("can't be reached"));
});

describe("the team's side", () => {
  it("has a page for every address", () => expect(TEAM_VIEWS.filter((v) => TEAM_ROUTES[v] === undefined)).toEqual([]));
  for (const view of TEAM_VIEWS)
    it(`${view}: the owner`, async () => {
      const { page } = await openTeam(view, { as: "mara" });
      expect(page.querySelectorAll("h1"), textOf(page)).toHaveLength(1);
    });
  it("shows a member of the team the levels, and neither offers nor opens the settings and the start list", async () => {
    const { page } = await openTeam("today", { as: "ben" });
    const menu = [...page.querySelectorAll("nav a")].map((a) => textOf(a));
    expect(menu).toEqual(["Today", "Spaces", "Members", "Events", "Library", "Reports", "Levels"]);
    expect(TEAM_MENU).toHaveLength(8);
    expect(textOf((await openTeam("levels", { as: "ben" })).page.querySelector("h1"))).toBe("Levels");
    for (const view of ["settings", "start"] as const) expect(textOf((await openTeam(view, { as: "ben" })).page.querySelector("nav a[aria-current=page]"))).toBe("Today");
    expect(control(page.ownerDocument, "Today")).toBeDefined();
  });
});

describe("the link in the mail", () => {
  const arrive = async (answer: () => Promise<boolean>) => {
    const port = sampleMember({});
    const enter = vi.fn(answer);
    port.enter = enter;
    app.set({ ...EMPTY, port, view: "signin", link: "a-token" });
    await refresh();
    const page = await draw(<MemberApp />);
    return { page, enter };
  };
  it("signs nobody in by itself: staying signed in needs their own yes", async () => {
    const { page, enter } = await arrive(() => Promise.resolve(true));
    expect(enter).not.toHaveBeenCalled();
    expect(app.get().link).toBeNull();
    const both = [...page.querySelectorAll<HTMLElement>("[data-stay] button")];
    expect(both.map((b) => [textOf(b), b.className, b.getAttribute("aria-pressed")])).toEqual([["Stay signed in on this device", both[0]!.className, null], ["Only this time", both[0]!.className, null]]);
    await press(both[0]!);
    expect(enter).toHaveBeenCalledWith({ token: "a-token" }, true);
    expect(app.get().view).toBe("home");
    await clean();
    const once = await arrive(() => Promise.resolve(true));
    await press(control(once.page, "Only this time"));
    expect(once.enter).toHaveBeenCalledWith({ token: "a-token" }, false);
  });
  it("leads to where they were going when they had to sign in, once", async () => {
    keepWay({ view: "membership", rest: null });
    const { page } = await arrive(() => Promise.resolve(true));
    await press(control(page, "Only this time"));
    // Nobody really came in here, so the page leads to signing in, and from there on to it.
    expect(app.get().after).toEqual({ view: "membership", rest: null });
    expect(keptWay()).toBeNull();
    keepWay({ view: "membership", rest: null }, Date.now() - 21 * 60_000);
    expect(keptWay()).toBeNull();
  });
  it("keeps the link when no answer came, and asks for a new one when it is used up", async () => {
    let answer: () => Promise<boolean> = () => Promise.reject(new Error("no line"));
    const { page } = await arrive(() => answer());
    await press(control(page, "Only this time"));
    expect(textOf(page)).toContain("Your link is here");
    expect(page.querySelector("[role=alert]")).not.toBeNull();
    answer = () => Promise.resolve(false);
    await press(control(page, "Only this time"));
    expect(textOf(page)).toContain("That link or code does not work any more.");
    expect(control(page, "Send me a link")).toBeDefined();
  });
});
