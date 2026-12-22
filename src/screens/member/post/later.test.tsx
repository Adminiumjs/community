// @vitest-environment happy-dom
/** The same pages once other people's answers can be read: taking the line out of `waits.ts` is all it needs. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MemberApp } from "../../../app/MemberApp.tsx";
import { sampleMember, World } from "../../../data/sample/memory.ts";
import { forgetMemory } from "../../../data/talk/drafts.ts";
import { app, EMPTY, refresh } from "../../../state/app.ts";
import type { MemberView } from "../../../surface-nav.ts";
import { clean, control, draw, has, press, textOf, type } from "../../../testing/render.tsx";

vi.mock("../../../app/features.ts", async (real) => ({ ...(await real<object>()), ANSWERS: true, WEEKLY_MAIL: true }));
const main = () => document.querySelector("main")!;
const open = async (view: MemberView, w: World, as: string, rest: string | null = null) => {
  const port = sampleMember({ world: w, as });
  app.set({ ...EMPTY, port, view, rest });
  await refresh();
  await draw(<MemberApp />);
};
beforeEach(() => {
  forgetMemory();
  localStorage.clear();
});
afterEach(clean);

describe("answers", () => {
  it("stand under the post, and one's own joins them once", async () => {
    const w = new World();
    const post = w.idOf("post:P4");
    await open("post", w, "jonas", post);
    const before = Number(w.find("posts", post)!["comments"]);
    expect(textOf(main())).toContain(`${String(before)} answers`);
    await type(main().querySelector(".tk-foot textarea"), "Draw the bones first.");
    await press(control(main().querySelector(".tk-foot")!, "Answer"));
    expect(w.list("comments").filter((c) => c["body"] === "Draw the bones first.")).toHaveLength(1);
    expect(textOf(main())).toContain("Draw the bones first.");
    expect(main().querySelector<HTMLTextAreaElement>(".tk-foot textarea")!.value).toBe("");
  });
  it("cannot be written where somebody may only read", async () => {
    const w = new World();
    await open("post", w, "oskar", w.idOf("post:P3"));
    expect(main().querySelector("textarea") === null).toBe(true);
  });
  it("are not there for somebody outside the space", async () => {
    const w = new World();
    await open("post", w, "lucia", w.idOf("post:P4"));
    expect(textOf(main())).toContain("This post isn't here any more.");
    expect(main().querySelector("textarea") === null).toBe(true);
  });
  it("by somebody hidden say only that", async () => {
    const w = new World();
    const post = w.idOf("post:P4");
    const said = w.list("comments").map((c) => w.open("comments", c)).filter((c) => c["post_id"] === post && c["state"] === "shown" && c["person_id"] !== w.idOf("person:jonas") && c["person_id"] !== w.idOf("person:samuel") && c["by_team"] !== true);
    const one = said[0]!;
    const jonas = sampleMember({ world: w, as: "jonas" });
    const card = (await jonas.all("cards")).find((c) => c["person_id"] === one["person_id"])!;
    await jonas.make("hidden_people", { profile_id: card["id"] });
    await open("post", w, "jonas", post);
    expect(textOf(main())).toContain("An answer by someone you hid");
    expect(textOf(main())).not.toContain(String(one["body"]).slice(0, 40));
  });
  it("bring back what needs them: the filters, asking, following, and what is new by name", async () => {
    const w = new World();
    await open("space", w, "jonas", w.idOf("space:feedback"));
    expect(has(main(), "Ask")).toBe(true);
    expect(has(main(), "Waiting for an answer")).toBe(true);
    await open("post", w, "jonas", w.idOf("post:P4"));
    expect(has(main(), "Follow") || has(main(), "Following")).toBe(true);
    await open("replies", w, "jonas");
    expect(textOf(main())).toContain("answered your question");
  });
});
