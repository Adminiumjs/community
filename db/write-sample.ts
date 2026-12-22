/** `npm run sample`: write the bundle an owner adds from Adminium. `src/data/sample/sample.test.ts` fails when it is out of date. */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { buildSample, SAMPLE_FILE } from "../src/data/sample/bundle.ts";

const root = join(import.meta.dirname, "..");
const bundle = buildSample((name) => createHash("sha256").update(readFileSync(join(root, "seeds", "pictures", `${name}.jpg`))).digest("hex"));
writeFileSync(join(root, SAMPLE_FILE), `${JSON.stringify(bundle)}\n`);
console.info(`wrote ${SAMPLE_FILE}: ${String(bundle.tables.length)} tables, ${String(bundle.tables.reduce((n, t) => n + t.rows.length, 0))} rows`);
