/**
 * One text, or one a form where a number changes the words: `{"one": "{n} job", "other": "{n} jobs"}`. `{n}` is what is
 * counted, and the language's own rule picks the form, so Czech has three and Arabic six. A language whose words never
 * change with a number (Chinese) has one text. Read by the build too, so nothing here may touch the page.
 */
export type Form = Intl.LDMLPluralRule;
export type Word = string | Partial<Record<Form, string>>;
export type Words = Record<string, Word>;

const rules = new Map<string, Intl.PluralRules>();
function ruleOf(locale: string): Intl.PluralRules {
  let rule = rules.get(locale);
  if (rule === undefined) rules.set(locale, (rule = new Intl.PluralRules(locale)));
  return rule;
}
/** The text for this many; without a number, as it is said of many. */
export function formOf(word: Word, locale: string, many: number | null): string {
  if (typeof word === "string") return word;
  return (many === null ? undefined : word[ruleOf(locale).select(many)]) ?? word.other ?? "";
}
/** The forms a language needs for whole numbers, each with the first numbers it is said of. */
export function formsOf(locale: string): Map<Form, number[]> {
  const out = new Map<Form, number[]>();
  for (let n = 0; n <= 200; n += 1) {
    const form = ruleOf(locale).select(n);
    out.set(form, [...(out.get(form) ?? []), n]);
  }
  return out;
}

const RTL = new Set(["ar", "he", "fa", "ur"]);
export const dirFor = (tag: string): "ltr" | "rtl" => (RTL.has(tag.split("-")[0]!.toLowerCase()) ? "rtl" : "ltr");
/**
 * A name, a number or somebody's words put into a sentence that runs the other way: held apart from it by marks nobody sees,
 * or the full stop, the bracket or the next figure lands on its wrong side. Something that holds such words already (a list
 * of names) is the page's own and runs the page's way.
 */
export function apart(locale: string, value: string): string {
  const rtl = dirFor(locale) === "rtl";
  if (value === "" || (!rtl && !/[\u0590-\u08ff\ufb1d-\ufefc]/.test(value))) return value;
  return `${!/[\u2066-\u2068]/.test(value) ? "\u2068" : rtl ? "\u2067" : "\u2066"}${value}\u2069`;
}

const COMMA: Record<string, string> = { ar: "، ", zh: "，" };
const COLON: Record<string, string> = { fr: "\u00a0: ", zh: "：" };
/** What stands between two things said in one breath, and before what a word tells. */
export const commaIn = (locale: string): string => COMMA[locale.split("-")[0]!] ?? ", ";
export const colonIn = (locale: string): string => COLON[locale.split("-")[0]!] ?? ": ";
