// @vitest-environment happy-dom
/** A screen that does not come: the page says so, and one press tries again. What is typed beside it is never thrown away. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { piece } from "../lib/pieces.tsx";
import { clean, control, draw, press, settle, textOf } from "../testing/render.tsx";
import { Caught, CaughtHere } from "./Caught.tsx";

// Nobody answers when the page asks whether it was updated.
beforeEach(() => void vi.stubGlobal("fetch", () => Promise.reject(new TypeError("offline"))));
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await clean();
});

it("says that a screen did not come, and shows it at the next try", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  let there = false;
  const Screen = piece(async () => {
    if (!there) throw new Error("the line broke");
    return { default: () => <p>The screen</p> };
  });
  const page = await draw(<Caught at="home" page={(said) => <main>{said}</main>}><Screen /></Caught>);
  await vi.waitFor(() => expect(textOf(page)).toMatch(/again/i), 3000);
  expect(textOf(page)).not.toBe("");
  there = true;
  const button = [...page.querySelectorAll("button")].at(-1)!;
  await press(button);
  await settle();
  await vi.waitFor(() => expect(textOf(page)).toContain("The screen"), 3000);
});
it("a piece that fails leaves what stands beside it", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const Broken = () => {
    throw new Error("a fault of ours");
  };
  const page = await draw(<><textarea defaultValue="A long letter" /><CaughtHere><Broken /></CaughtHere></>);
  expect(page.querySelector("textarea")!.value).toBe("A long letter");
  expect(control(page, "Load again")).toBeTruthy();
});
