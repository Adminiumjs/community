/**
 * Every word in every language, for the build (Adminium's sidebar labels) and the tests. A page never imports this file: it
 * loads the one language it speaks (`load.ts`).
 *
 * The words stand in `translations/<part>/<language>.json`: `shared` for all pages, and a part of its own for each group of
 * pages, each key in one part only. A word a language does not have yet is the English one (`open.ts`, `words.test.ts`).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

type Words = Record<string, string>;
export const PART_NAMES = ["shared", "join", "talk", "run", "people", "order"] as const;
export type Part = (typeof PART_NAMES)[number];
const TAGS = ["en-US", "de-DE", "fr-FR", "da-DK", "cs-CZ", "ar-EG", "zh-CN", "zh-TW"];
const read = (part: Part, tag: string) => JSON.parse(readFileSync(join(process.cwd(), "translations", part, `${tag}.json`), "utf8")) as Words;

/** Each part in each language, as it is written. */
export const PARTS: Record<string, Record<Part, Words>> = Object.fromEntries(TAGS.map((tag) => [tag, Object.fromEntries(PART_NAMES.map((part) => [part, read(part, tag)])) as Record<Part, Words>]));
const flat = (tag: string): Words => Object.assign({}, ...Object.values(PARTS[tag]!)) as Words;
/** Every language's words, flattened, with the English one where a word is not written yet. */
export const MESSAGES: Record<string, Words> = Object.fromEntries(TAGS.map((tag) => [tag, { ...flat("en-US"), ...flat(tag) }]));
