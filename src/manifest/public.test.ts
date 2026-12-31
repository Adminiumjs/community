/** What the doors must give for the pages to work with it. */
import type { PublicConfig } from "@adminiumjs/public-client";
import { describe, expect, it } from "vitest";

import { livePort } from "../data/core/live.ts";
import type { Door } from "../data/core/port.ts";
import { doorNames } from "./doors.ts";
import { PUBLIC_ACCESS } from "./public.ts";

const FILE = "file_01HZY3K8Q2W4E6R8T0A1S3D5F7";
const listed = (entry: (typeof PUBLIC_ACCESS)[number], what: string) => (entry[what] as string[] | undefined) ?? [];

describe("the public doors", () => {
  // The address of a picture or a file names its record: a door that keeps the id to itself shows none of them.
  it("give the record's id wherever they give a picture, a file or a film", () => {
    const withFiles = PUBLIC_ACCESS.filter((e) => ["pictures", "files", "media"].some((what) => e[what] !== undefined));
    expect(withFiles.length).toBeGreaterThan(10);
    expect(withFiles.filter((e) => !listed(e, "select").includes("id")).map((e) => e.name ?? e.table)).toEqual([]);
  });
  it("lead to a picture's address with a record in it, from nothing but what they answer", () => {
    const names = doorNames("community");
    const open = PUBLIC_ACCESS.filter((e) => e["pictures"] !== undefined);
    const config = { pictures: "/api/v1/public/pictures/key", refs: Object.fromEntries(open.map((e) => [names[e.name ?? e.table]!, { pictures: listed(e, "pictures") }])) } as unknown as PublicConfig;
    const port = livePort({} as never, {} as never, config, { zone: "UTC", currency: "EUR", offsetMs: 0, baseUrl: "https://a.example" });
    for (const entry of open) {
      const door = (entry.name ?? entry.table) as Door;
      const answer = Object.fromEntries(listed(entry, "select").map((column) => [column, column === "id" ? 7 : FILE]));
      for (const column of listed(entry, "pictures"))
        expect(port.picture(door, answer, column)).toBe(`https://a.example/api/v1/public/pictures/key/${names[door]!}/7/${column}/${FILE}`);
    }
  });
});
