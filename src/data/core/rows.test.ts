import { describe, expect, it } from "vitest";

import { pictureWords, pictureWordsOf } from "./rows.ts";

describe("words for a post's pictures", () => {
  it("keep to their picture when another has none", () => {
    const kept = pictureWordsOf([null, "A heron\non a post", "", "Rain"]);
    expect(kept).toBe("2. A heron on a post\n4. Rain");
    expect(pictureWords(kept)).toEqual({ 1: "A heron on a post", 3: "Rain" });
  });
  it("are nothing when nobody wrote any, and fit the column", () => {
    expect(pictureWordsOf(["  ", null])).toBeNull();
    expect(pictureWords(null)).toEqual({});
    expect(pictureWordsOf(Array(4).fill("x".repeat(900)))!.length).toBeLessThanOrEqual(1300);
  });
});
