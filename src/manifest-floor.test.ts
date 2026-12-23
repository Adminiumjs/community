/**
 * The manifest validator is the one of this app's floor: its exact pin and
 * `compatibility.minAdminiumVersion` move together, in the commit that raises
 * the floor (with the engine ref of `.github/workflows/contract.yml`). The
 * suite is the kit's.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { manifestFloorTests } from "@adminiumjs/app-kit/testing";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("..", import.meta.url));

const pin = (JSON.parse(readFileSync(`${root}package.json`, "utf8")) as { devDependencies: Record<string, string> }).devDependencies["@adminiumjs/manifest"]!;
if (pin.startsWith("file:")) {
  // Built from the coming release's own source, until npm has it (`vendor/README.md`).
  const floor = (JSON.parse(readFileSync(`${root}manifest.json`, "utf8")) as { compatibility: { minAdminiumVersion: string } }).compatibility.minAdminiumVersion;
  it("the manifest validator is the one of this app's floor", () => expect(pin).toBe(`file:vendor/adminiumjs-manifest-${floor}.tgz`));
} else manifestFloorTests({ vitest: { describe, expect, it }, root });
