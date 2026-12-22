/**
 * Which of the app's eight languages a page speaks: the person's own choice (the language menu, kept in this browser),
 * else the language on their account or in Adminium, else the browser's, else English. A tag is matched to one of the
 * eight by its language and, for Chinese, by its script or region.
 */
import { createStore, useStore } from "../state/store.ts";
import { matchLanguage, type Language } from "./languages.ts";

export { LANGUAGES, matchLanguage, NATIVE, pickLanguage, SHORT, type Language } from "./languages.ts";

const KEPT = "community-language";

/** The choice this browser kept, or null. */
export function keptLanguage(): Language | null {
  try {
    return matchLanguage(globalThis.localStorage?.getItem(KEPT));
  } catch {
    return null;
  }
}

/** The browser's languages, in its order. */
export const browserLanguages = (): readonly string[] => (typeof navigator === "undefined" ? [] : (navigator.languages ?? [navigator.language]));

export const languageStore = createStore<{ language: Language }>({ language: "en-US" });
export const useLanguage = (): Language => useStore(languageStore, (s) => s.language);

/**
 * Speak this language, once its words are here; `keep`: the person chose it, so the browser keeps it. Words that can't be
 * fetched leave the page in the language it has.
 */
export async function setLanguage(language: Language, keep = false): Promise<void> {
  try {
    await (await import("./load.ts")).loadWords(language);
  } catch {
    return;
  }
  languageStore.set({ language });
  if (typeof document !== "undefined") document.documentElement.lang = language;
  if (!keep) return;
  try {
    globalThis.localStorage?.setItem(KEPT, language);
  } catch {
    // no storage: the choice lasts for this page
  }
}
