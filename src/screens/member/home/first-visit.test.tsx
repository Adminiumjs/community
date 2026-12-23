// @vitest-environment happy-dom
/** The first time somebody is in: the team's letter with its heading, and one small thing to do, asked for once. */
import { afterEach, beforeEach, expect, it } from "vitest";

import { World } from "../../../data/sample/memory.ts";
import { clean, openMember, textOf } from "../../../testing/render.tsx";

const first = () => {
  const w = new World();
  const lucia = w.list("people").find((p) => p["@label"] === "person:lucia")!;
  w.patch("people", lucia, { seen_at: null, seen_before: null });
  return w;
};
const main = () => document.querySelector("main")!;
beforeEach(() => localStorage.clear());
afterEach(clean);

it("shows the letter, with the question everybody starts with and a box to answer it", async () => {
  const w = first();
  w.rows.set("posts", w.list("posts").filter((p) => p["person_id"] !== "→person:lucia"));
  const letter = w.list("posts").find((p) => p["pinned_at"] != null && p["by_team"] === true && String(p["space_id"]).endsWith("announcements"))!;
  await openMember("home", { as: "lucia", world: w });
  expect([...main().querySelectorAll(".card h2")].map(textOf)).toContain(String(letter["title"]));
  expect(main().querySelector("textarea")).not.toBeNull();
});
it("does not ask somebody to say hello who has", async () => {
  const w = first();
  const hello = w.list("posts").find((p) => p["person_id"] !== null && String(p["space_id"]).endsWith("hello"))!;
  w.patch("posts", hello, { person_id: "→person:lucia" });
  await openMember("home", { as: "lucia", world: w });
  expect(textOf(main())).not.toContain("Say hello, if you like.");
});
