/**
 * Every word the manifest shows a person, in the languages the app ships.
 *
 * The manifest is written in English (`tables/`, `pages.ts` …), and each English label is looked up in
 * `translations/manifest/` (one file a language, keyed by the English label) when `manifest.json` is written. A word is
 * changed in the folder. A label with no entry stops the write, but in a language that is still open (`i18n/open.ts`):
 * there it is left out, and Adminium shows the English one.
 */
import ar from "../../translations/manifest/ar-EG.json" with { type: "json" };
import cs from "../../translations/manifest/cs-CZ.json" with { type: "json" };
import da from "../../translations/manifest/da-DK.json" with { type: "json" };
import de from "../../translations/manifest/de-DE.json" with { type: "json" };
import en from "../../translations/manifest/en-US.json" with { type: "json" };
import fr from "../../translations/manifest/fr-FR.json" with { type: "json" };
import zhCn from "../../translations/manifest/zh-CN.json" with { type: "json" };
import zhTw from "../../translations/manifest/zh-TW.json" with { type: "json" };
import { OPEN_LANGUAGES } from "../i18n/open.ts";

export const LOCALES = ["en-US", "de-DE", "fr-FR", "da-DK", "cs-CZ", "ar-EG", "zh-CN", "zh-TW"] as const;
export type Tag = (typeof LOCALES)[number];
export type Labels = Partial<Record<Tag, string>> & { "en-US": string };

/** The languages beside English, as a translation carries them. */
export type Translation = Partial<Record<Exclude<Tag, "en-US">, string>>;

type Words = Readonly<Record<string, string>>;

/** The English labels the folder has, and each other language's words for them. */
const ENGLISH: Words = en;
const WORDS: Readonly<Record<Exclude<Tag, "en-US">, Words>> = { "de-DE": de, "fr-FR": fr, "da-DK": da, "cs-CZ": cs, "ar-EG": ar, "zh-CN": zhCn, "zh-TW": zhTw };

/** English labels asked for while writing, so a missing one is reported with all the others. */
const missing = new Set<string>();

/** Every English label asked for, so a word nobody uses any more can be found. */
const asked = new Set<string>();
export const askedFor = (): string[] => [...asked].sort();

/** One label in every language that has a word for it. */
export function l(label: string): Labels {
  asked.add(label);
  if (ENGLISH[label] === undefined) {
    missing.add(label);
    return { "en-US": label };
  }
  const out: Labels = { "en-US": label };
  for (const tag of LOCALES) {
    if (tag === "en-US") continue;
    const word = WORDS[tag][label];
    if (word === undefined) {
      if (!OPEN_LANGUAGES.includes(tag)) missing.add(label);
    } else out[tag] = word;
  }
  return out;
}

/** A page's titles in the other languages, keyed as `titles` wants them. */
export function titles(en: string): Translation {
  const { "en-US": _en, ...rest } = l(en);
  return rest;
}

/** Every English label that has no translation yet — empty before `manifest.json` may be written. */
export function untranslated(): string[] {
  return [...missing].sort();
}
