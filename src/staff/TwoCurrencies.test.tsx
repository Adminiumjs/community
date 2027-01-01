// @vitest-environment happy-dom
/** Two currencies: who is asked, who is only told, what is left once members pay, and that one answer is written in both places. */
import { describe, expect, it } from "vitest";

import type { Row } from "../data/core/rows.ts";
import { World } from "../data/sample/memory.ts";
import { PAYING } from "../data/run/who.ts";
import { control, openTeam, press, textOf } from "../testing/render.tsx";
import { chooseCurrency } from "./TwoCurrencies.tsx";

const pounds = (mayChange = false) => ({ adminium: { currency: "GBP", mayChange } });
/** The sample, with nobody's membership running unless `running`. */
function community(currency = "EUR", running = false): World {
  const world = new World();
  world.rows.get("settings")![0]!["currency"] = currency;
  if (!running) for (const m of world.rows.get("memberships")!) if (PAYING.includes(String(m["status"]))) m["status"] = "ended";
  return world;
}
const sold = async (port: { rows: (t: "settings") => Promise<Row[]> }) => (await port.rows("settings"))[0]!["currency"];
const buttons = (page: Element) => [...page.querySelectorAll("button")].map(textOf).filter((name) => /\([A-Z]{3}\)$/.test(name));

describe("two currencies", () => {
  it("say nothing while there is one, or while Adminium has none of its own", async () => {
    expect(textOf((await openTeam("today")).page)).not.toContain("Two currencies");
    expect(textOf((await openTeam("today", { adminium: { currency: null, mayChange: true } })).page)).not.toContain("Two currencies");
  });
  it("ask the owner, who can take the one the screens show", async () => {
    const { page, port } = await openTeam("today", { world: community(), ...pounds() });
    expect(textOf(page)).toContain("Your screens show British Pound (GBP), but members are asked to pay in Euro (EUR).");
    expect([buttons(page), textOf(page).includes("has to set it there")]).toEqual([["British Pound (GBP)"], true]);
    await press(control(page, "British Pound (GBP)"));
    expect([await sold(port), port.currency()]).toEqual(["GBP", "GBP"]);
    expect(textOf(page)).not.toContain("Two currencies");
  });
  it("become the other one in both places, for whoever looks after Adminium", async () => {
    const { page, port } = await openTeam("today", { world: community(), ...pounds(true) });
    await press(control(page, "Euro (EUR)"));
    expect([await sold(port), port.currency()]).toEqual(["EUR", "EUR"]);
    expect(textOf(page)).not.toContain("Two currencies");
  });
  it("leave only the one that memberships are paid in, once some are", async () => {
    const { page } = await openTeam("today", { world: community("EUR", true), ...pounds(true) });
    expect(textOf(page)).toContain("Memberships are paid in Euro (EUR), or somebody is signing up for one, and they stay in it.");
    expect(buttons(page)).toEqual(["Euro (EUR)"]);
    const other = await openTeam("today", { world: community("EUR", true), ...pounds() });
    expect([buttons(other.page), textOf(other.page).includes("has to set it there")]).toEqual([[], true]);
  });
  it("offer the one the memberships were sold in, where somebody has changed the settings since", async () => {
    // Sold in euros; the settings say dollars today, and Adminium pounds.
    const world = community("USD", true);
    const { page, port } = await openTeam("today", { world, ...pounds(true) });
    expect(textOf(page)).toContain("Memberships are paid in Euro (EUR), or somebody is signing up for one, and they stay in it.");
    expect(buttons(page)).toEqual(["Euro (EUR)"]);
    await expect(chooseCurrency(port, (await port.rows("settings"))[0]!, "GBP")).rejects.toThrow("paid in EUR");
    await press(control(page, "Euro (EUR)"));
    expect([await sold(port), port.currency()]).toEqual(["EUR", "EUR"]);
    // Adminium has the right one: whoever owns the community sets it back, with nobody else asked.
    const back = await openTeam("today", { world: community("USD", true), adminium: { currency: "EUR", mayChange: false } });
    expect([buttons(back.page), textOf(back.page).includes("has to set it there")]).toEqual([["Euro (EUR)"], false]);
    // Sold in both, before and after the change: each goes on in its own, and either may be chosen.
    const both = community("USD", true);
    both.rows.get("memberships")!.find((m) => PAYING.includes(String(m["status"])))!["currency"] = "USD";
    expect(buttons((await openTeam("today", { world: both, ...pounds(true) })).page).sort()).toEqual(["Euro (EUR)", "US Dollar (USD)"]);
  });
  it("count somebody who is signing up, or pays late", async () => {
    for (const status of ["pending", "lapsed"]) {
      const world = community();
      world.rows.get("memberships")![0]!["status"] = status;
      const { page, port } = await openTeam("today", { world, ...pounds(true) });
      expect(buttons(page), status).toEqual(["Euro (EUR)"]);
      await expect(chooseCurrency(port, (await port.rows("settings"))[0]!, "GBP")).rejects.toThrow("paid in EUR");
      expect([await sold(port), port.currency()]).toEqual(["EUR", "GBP"]);
    }
  });
  it("tell a helper why nobody can buy, with nothing to press", async () => {
    const { page } = await openTeam("today", { world: community(), as: "ben", ...pounds() });
    expect(textOf(page)).toContain("The owner can choose the right one here.");
    expect(buttons(page)).toEqual([]);
  });
  it("are read as Adminium reads them, and what is no currency can only be replaced", async () => {
    expect(textOf((await openTeam("today", { world: community(" gbp "), ...pounds(true) })).page)).not.toContain("Two currencies");
    for (const typed of ["£", "GB", "EURO"]) {
      const { page, port } = await openTeam("today", { world: community(typed), ...pounds(true) });
      expect(textOf(page)).toContain(`but members are asked to pay in ${typed}.`);
      expect(buttons(page)).toEqual(["British Pound (GBP)"]);
      await press(control(page, "British Pound (GBP)"));
      expect(await sold(port)).toBe("GBP");
    }
  });
});
