/** The file somebody loads: what Adminium made, what the pages show of them, and their pictures. */
import { afterEach, describe, expect, it, vi } from "vitest";

import { unzipped } from "../../testing/unzip.ts";
import type { MemberPort } from "../core/port.ts";
import { sampleMember, World } from "../sample/memory.ts";
import { everything } from "./archive.ts";
import { addToZip } from "./zip.ts";

const text = (s: string) => new TextEncoder().encode(s) as Uint8Array<ArrayBuffer>;
afterEach(() => vi.unstubAllGlobals());

describe("everything in one file", () => {
  it("is a zip that opens, and takes more in without touching what was there", async () => {
    const first = addToZip(null, [{ name: "people.json", bytes: text("[1]") }]);
    const both = await unzipped(addToZip(new Uint8Array(await first.arrayBuffer()), [{ name: "pictures/Fähre.png", bytes: new Uint8Array([1, 2, 3]) }]));
    expect([...both].map(([name, bytes]) => [name, [...bytes].length])).toEqual([["people.json", 3], ["pictures/Fähre.png", 3]]);
    expect(both.get("people.json")!.toString()).toBe("[1]");
    expect(() => addToZip(text("no zip at all, only words, and more of them"), [])).toThrow();
  });
  it("holds the posts, the pictures, the payments and the decisions, and nobody else's", async () => {
    // The sample's pictures are files of the page itself.
    vi.stubGlobal("fetch", async () => new Response(new Blob([new Uint8Array(9)], { type: "image/jpeg" })));
    const { file, missing } = await everything(sampleMember({ world: new World(), as: "jonas", pictures: new Proxy({}, { get: () => "https://a.example/one.jpg" }) }));
    const files = await unzipped(file);
    expect(missing).toBe(0);
    for (const name of ["pages/people.json", "pages/my-posts.json", "pages/memberships.json", "pages/membership-periods.json"]) expect([...files.keys()]).toContain(name);
    expect([...files.keys()].some((name) => /^pictures\/my-(posts|card|answers)-/.test(name))).toBe(true);
    const posts = JSON.parse(files.get("pages/my-posts.json")!.toString()) as { person_id: unknown }[];
    expect(new Set(posts.map((p) => String(p.person_id))).size).toBe(1);
  });
  it("says how many pictures did not come, and brings the rest", async () => {
    const other: MemberPort = {
      ...sampleMember({ world: new World(), as: "jonas" }),
      all: async (door) => (door === "my_posts" ? [{ id: "1", pictures: ["a", "b"], files: null }] : []),
      file: async (_door, _id, _column, f) => {
        if (f === "a") throw new Error("gone");
        return "data:image/png;base64,AAAA";
      },
    };
    const { file, missing } = await everything(other);
    expect(missing).toBe(1);
    expect([...(await unzipped(file)).keys()]).toEqual(["pages/my-posts.json", "pictures/my-posts-1-2.png"]);
  });
});
