import { describe, expect, it, vi } from "vitest";

import { Shots, type ShotLink } from "./shots.ts";

const link = (id: string, n = 0, lasts = 600_000): ShotLink => ({ id, n, url: `/${id}-${String(n)}`, small: `/${id}-${String(n)}-s`, expiresAt: Date.now() + lasts });

describe("the addresses of pictures", () => {
  it("are asked for once for a page of rows, and kept while they last", async () => {
    const ask = vi.fn((_d: string, _c: string, ids: string[]) => Promise.resolve(ids.flatMap((id) => [link(id), link(id, 1)])));
    const shots = new Shots(ask);
    expect(await Promise.all([shots.of("feed", "pictures", "1", 0, true), shots.of("feed", "pictures", "1", 1, false), shots.of("feed", "pictures", "2", 0, false), shots.of("cards", "picture", "1", 0, true)])).toEqual(["/1-0-s", "/1-1", "/2-0", "/1-0-s"]);
    expect(ask.mock.calls).toEqual([["feed", "pictures", ["1", "2"]], ["cards", "picture", ["1"]]]);
    await shots.of("feed", "pictures", "2", 1, true);
    expect(ask).toHaveBeenCalledTimes(2);
    await shots.of("feed", "pictures", "2", 1, true, true);
    expect(ask).toHaveBeenCalledTimes(3);
  });
  it("are asked for anew near their end, a hundred rows at a time", async () => {
    const ask = vi.fn((_d: string, _c: string, ids: string[]) => Promise.resolve(ids.map((id) => link(id, 0, 30_000))));
    const shots = new Shots(ask);
    await Promise.all(Array.from({ length: 150 }, (_, i) => shots.of("cards", "picture", String(i), 0, true)));
    expect(ask.mock.calls.map((c) => c[2].length)).toEqual([100, 50]);
    await shots.of("cards", "picture", "7", 0, true);
    expect(ask).toHaveBeenCalledTimes(3);
  });
  it("are null for a picture that is not theirs, and an error is said to each who asked", async () => {
    expect(await new Shots(() => Promise.resolve([])).of("feed", "pictures", "1", 0, true)).toBeNull();
    await expect(new Shots(() => Promise.reject(new Error("away"))).of("feed", "pictures", "1", 0, true)).rejects.toThrow("away");
  });
});
