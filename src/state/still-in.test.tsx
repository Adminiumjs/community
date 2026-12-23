// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";

import { clean, openMember, settle } from "../testing/render.tsx";
import { app } from "./app.ts";

afterEach(async () => {
  vi.restoreAllMocks();
  await clean();
});

it("whoever comes back to a page learns that they were shut out, and it stays as it is while nobody answers", async () => {
  const { port, world } = await openMember("members", { as: "jonas" });
  let ahead = 60_000;
  const real = Date.now.bind(Date);
  vi.spyOn(Date, "now").mockImplementation(() => real() + ahead);
  const back = async () => {
    ahead += 60_000;
    window.dispatchEvent(new Event("focus"));
    await settle();
  };
  const mine = world.list("admissions").find((a) => String(world.open("admissions", a)["id"]) === app.get().me!.admissionId)!;
  world.patch("admissions", mine, { state: "banned" });
  const silent = vi.spyOn(port, "page").mockRejectedValue(new Error("offline"));
  await back();
  expect(app.get().me!.standing).toBe("active");
  silent.mockRestore();
  await back();
  expect(app.get().me!.standing).toBe("banned");
  expect(document.body.textContent).not.toContain("Say hello");
});
