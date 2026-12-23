import { expect, it } from "vitest";

import { marked, plain } from "./marked.ts";

it("marks what stands between stars, else the last word", () => {
  expect(marked("A *big table* for people who draw")).toEqual({ before: "A ", mark: "big table", after: " for people who draw" });
  expect(marked("A big table for people who draw")).toEqual({ before: "A big table for people who ", mark: "draw", after: "" });
  expect(marked("*Drawing*")).toEqual({ before: "", mark: "Drawing", after: "" });
  expect(marked("Drawing")).toEqual({ before: "Drawing", mark: null, after: "" });
  // One star alone, or stars around nothing, are left out.
  expect(marked("Five * stars")).toEqual({ before: "Five  ", mark: "stars", after: "" });
  expect(plain("A *big table*")).toBe("A big table");
});
