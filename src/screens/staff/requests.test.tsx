// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

import type { StaffView } from "../../surface-nav.ts";
import { TeamApp } from "../../app/TeamApp.tsx";
import { counting, crowded } from "../../data/run/testing.ts";
import { sampleTeam, World } from "../../data/sample/memory.ts";
import { enter } from "../../staff/enter.ts";
import { changed, team } from "../../staff/state.ts";
import { clean, draw, settle } from "../../testing/render.tsx";

afterEach(clean);
/** Adminium answers one person three hundred requests a minute: a look at a page is to cost so little that nobody meets that. */
const MOST = 17;

async function look(world: World, view: StaffView) {
  const { port, sent, reset } = counting(sampleTeam({ world }));
  team.set({ port, view, rest: null, lost: false, settings: null, embedded: false, theme: "light", toast: null, menuOpen: false, version: 0 });
  // The very first visit of all makes the settings and the spaces, once.
  await enter(port);
  reset();
  await enter(port);
  await draw(<TeamApp />);
  const first = sent();
  reset();
  changed();
  await settle();
  return { first, again: sent() };
}
describe("a look at a page of the team, with the frame around it", () => {
  const worlds = { "nobody in it": () => new World({ empty: true }), "the sample": () => new World(), "some hundreds more": () => crowded(new World(), 400) };
  for (const [name, make] of Object.entries(worlds))
    it.each(["today", "start", "spaces", "write", "levels", "members"] as const)(`${name}: %s`, async (view) => {
      const cost = await look(make(), view);
      // The start list shows ten faces and the members a page of twenty-four, each a picture of its own.
      const most = name === "nobody in it" ? MOST : MOST + (view === "start" ? 10 : view === "members" ? 24 : 0);
      if (process.env["SAY"] !== undefined) process.stderr.write(`${name} ${view} ${JSON.stringify(cost)}\n`);
      expect(cost.first).toBeLessThanOrEqual(most);
      expect(cost.again).toBeLessThanOrEqual(cost.first);
    }, 60_000);
});
