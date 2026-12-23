/** For tests: everybody of the sample who can sign in, by their key. */
import type { World } from "../sample/memory.ts";

export const askable = (world: World): string[] => world.list("people").map((p) => String(p["@label"])).filter((l) => l.startsWith("person:")).map((l) => l.slice("person:".length));
