// @vitest-environment happy-dom
/** The same pages with what a later Adminium brings. */
import { afterEach, describe, expect, it, vi } from "vitest";

import { MemberApp } from "../../../app/MemberApp.tsx";
import { withMoney } from "../../../data/join/money-testing.ts";
import { World } from "../../../data/sample/memory.ts";
import { app, EMPTY, refresh } from "../../../state/app.ts";
import type { MemberView } from "../../../surface-nav.ts";
import { clean, control, draw, press, textOf, type } from "../../../testing/render.tsx";

vi.mock("../../../app/features.ts", async (real) => ({ ...(await real<object>()), LEAVING_CHOICE: true, WEEKLY_MAIL: true }));
const main = () => document.querySelector("main")!;
async function open(view: MemberView, as: string, w = new World()) {
  const port = withMoney({ world: w, as });
  app.set({ ...EMPTY, port, view, rest: null });
  await refresh();
  await draw(<MemberApp />);
  return port;
}
afterEach(clean);

describe("with the next Adminium", () => {
  it("whoever leaves says what happens to their posts, and nothing is picked for them", async () => {
    const port = await open("account", "lucia");
    const forget = vi.spyOn(port, "forget");
    await press(control(main(), "Delete my account"));
    const radios = () => [...main().querySelectorAll<HTMLInputElement>("input[type=radio]")];
    expect(radios().map((r) => r.checked)).toEqual([false, false]);
    await press(control(main(), "Send me the code by mail"));
    expect(textOf(main())).toContain("Pick one of the two.");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await press(radios()[0]!);
    await press(control(main(), "Send me the code by mail"));
    const sheet = document.querySelector('[role="dialog"]')!;
    await type(sheet.querySelector("input"), "123456");
    await press(control(sheet, "Delete my account"));
    expect(forget).toHaveBeenCalledOnce();
  });
  it("the Monday mail is asked for and can be switched", async () => {
    const w = new World();
    w.patch("settings", w.list("settings")[0]!, { weekly_on: true, joining: "open" });
    await open("account", "jonas", w);
    expect(textOf(main())).toContain("The Monday mail");
    const port = await open("join", "nobody", w);
    await port.enter({ email: "wanda@example.com", code: "123456" }, false);
    await refresh();
    await draw(<MemberApp />);
    expect(textOf(main())).toContain("A mail on Monday with the week's best?");
    expect([control(main(), "Yes"), control(main(), "No")].map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "false"]);
  });
});
