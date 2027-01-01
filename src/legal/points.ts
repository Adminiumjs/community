/**
 * What the law or the tax office may ask of a community in its own country, and what the app chose: `points.json`, a line for
 * each. NO LAWYER OR TAX ADVISER HAS READ THEM, and the page that lists them says so. Adminium lists the same ones, beside
 * the legal texts.
 *
 * `key` is never used again for another matter, and `rev` goes up when a point's words or the app's choice change. `where`
 * says what it is about: `legal:<kind>` one of the community's own texts, `email:<template>` an e-mail,
 * `setting:<table>.<column>` something the owner sets.
 */
import { isEuCountry } from "@adminiumjs/legal-kit";

import FILE from "./points.json" with { type: "json" };

export type Words = { "en-US": string } & Partial<Record<string, string>>;
export interface Point {
  key: string;
  ask: "lawyer" | "tax";
  /** Two-letter codes, or `EU` for its members; absent: every country. */
  countries?: string[];
  title: Words;
  does: Words;
  why: Words;
  choice: Words;
  where?: string[];
  rev: number;
}
/** The whole block, as the manifest carries it. */
export const POINTS_BLOCK = FILE;
export const POINTS = FILE.list as Point[];

const OF_PROFILE: Record<string, string> = { de: "DE", uk: "GB", us: "US" };
/** The community's country: as it is written in its settings, else the one its texts are drafted for, else none. */
export function countryOf(written: unknown, profile: string | null): string | null {
  const code = String(written ?? "").trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(code)) return code === "UK" ? "GB" : code;
  return OF_PROFILE[profile ?? ""] ?? null;
}
/** Its own country's first, then those for every country. Another country's are not its own. */
export const pointsFor = (country: string | null): { here: Point[]; everywhere: Point[] } => ({
  here: country === null ? [] : POINTS.filter((p) => p.countries?.some((c) => c === country || (c === "EU" && isEuCountry(country))) === true),
  everywhere: POINTS.filter((p) => p.countries === undefined),
});
export const inWords = (words: Words, locale: string): string => words[locale] ?? words["en-US"];
