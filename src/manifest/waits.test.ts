import { describe, expect, it } from "vitest";

import { MIN_ADMINIUM } from "./build.ts";
import { WAITS, type Waits } from "./waits.ts";

const order = (version: string) => version.split(".").reduce((sum, part) => sum * 1000 + Number(part), 0);

describe("what waits for Adminium", () => {
  for (const [name, wait] of Object.entries(WAITS as Record<string, Waits>))
    it(`${name}: the release that brings it is newer than the one the app asks for`, () => {
      // Once the app asks for that release, the word goes in and the line here goes out.
      if (wait.comesWith !== undefined) expect(order(wait.comesWith)).toBeGreaterThan(order(MIN_ADMINIUM));
      expect(wait.goesInto.length).toBeGreaterThan(0);
    });
});
