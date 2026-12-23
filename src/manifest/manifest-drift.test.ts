/** `manifest.json` and the doors' names are written from `src/manifest/`: this keeps them from drifting apart. */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { validateManifest } from "@adminiumjs/manifest";
import { describe, expect, it } from "vitest";

import { buildManifest, doorPagesText, doorPicturesText, doorsText, manifestText } from "./build.ts";

describe("manifest.json is what src/manifest/ writes", () => {
  it("is byte for byte what the modules write: run `npm run manifest` after changing them", () => {
    expect(readFileSync(join(import.meta.dirname, "..", "..", "manifest.json"), "utf8") === manifestText()).toBe(true);
  });
  it("comes with the doors' names on the wire", () => {
    expect(readFileSync(join(import.meta.dirname, "..", "data", "core", "doors.json"), "utf8")).toBe(doorsText());
    expect(readFileSync(join(import.meta.dirname, "..", "data", "core", "door-pages.json"), "utf8")).toBe(doorPagesText());
    expect(readFileSync(join(import.meta.dirname, "..", "data", "core", "door-pictures.json"), "utf8")).toBe(doorPicturesText());
  });
  it("is taken by Adminium's own validator", () => {
    const checked = validateManifest(buildManifest()) as { ok: boolean; issues?: { path: string; message: string }[] };
    expect(checked.issues ?? []).toEqual([]);
    expect(checked.ok).toBe(true);
  });
});
