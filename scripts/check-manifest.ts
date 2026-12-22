/** `npm run manifest:check`: what Adminium's validator says about the manifest as it is written now, without writing it. */
import { validateManifest } from "@adminiumjs/manifest";

import { buildManifest } from "../src/manifest/build.ts";

const checked = validateManifest(JSON.parse(JSON.stringify(buildManifest()))) as { ok: boolean; issues?: { path: string; message: string }[] };
for (const issue of checked.issues ?? []) console.info(`${String(issue.path)}: ${issue.message}`);
console.info(checked.ok ? "[manifest] accepted" : `[manifest] refused: ${String(checked.issues?.length ?? 0)}`);
if (!checked.ok) process.exitCode = 1;
