/** `npm run manifest:check`: what Adminium's validator says about the manifest as it is written now, without writing it. */
import { manifestWarnings, validateManifest } from "@adminiumjs/manifest";

import { buildManifest } from "../src/manifest/build.ts";

const manifest = JSON.parse(JSON.stringify(buildManifest()));
const checked = validateManifest(manifest) as { ok: boolean; issues?: { path: string; message: string }[] };
for (const issue of checked.issues ?? []) console.info(`${String(issue.path)}: ${issue.message}`);
if (checked.ok) for (const { path, message } of (manifestWarnings(manifest) as { path: string; message: string }[]).filter((w) => !w.message.includes("required at install"))) console.info(`warning: ${path}: ${message}`);
console.info(checked.ok ? "[manifest] accepted" : `[manifest] refused: ${String(checked.issues?.length ?? 0)}`);
if (!checked.ok) process.exitCode = 1;
