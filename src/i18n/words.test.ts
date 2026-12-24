/** Every language has every word and none English lacks; no word sits in two parts. */
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { EN } from "./en.ts";
import { addWords, fill, listText, richly, speak, translator } from "./index.tsx";
import { LANGUAGES } from "./locale.ts";
import { MESSAGES, PARTS, type Part } from "./messages.ts";
import { apart, formsOf, type Form, type Word } from "./word.ts";

const holes = (s: string) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
const stars = (s: string) => s.match(/\*/g)?.length ?? 0;
const textsOf = (word: Word): string[] => (typeof word === "string" ? [word] : Object.values(word));
/** What is wrong with a word beside the English one; nothing, when all is well. */
function faultOf(word: Word, english: Word, tag: string): string | null {
  const like = typeof english === "string" ? english : english.other!;
  const said = (text: string, spare: boolean): string | null => {
    const [mine, theirs] = [holes(text), holes(like)];
    if (text.trim() === "") return "empty";
    if (stars(text) !== stars(like)) return "bold marks";
    // "One person has it." says its number itself.
    return mine.join() === theirs.join() || (spare && mine.join() === theirs.filter((h) => h !== "{n}").join()) ? null : `holes ${mine.join()}`;
  };
  const forms = formsOf(tag);
  if (typeof english === "string" || forms.size === 1) return typeof word === "string" ? said(word, false) : "forms nobody asks for";
  if (typeof word === "string") return `one text for ${[...forms.keys()].join(", ")}`;
  const lacking = [...forms.keys()].filter((form) => word[form] === undefined);
  if (lacking.length > 0) return `no ${lacking.join(", ")}`;
  const known = new Intl.PluralRules(tag).resolvedOptions().pluralCategories;
  for (const [form, text] of Object.entries(word) as [Form, string][]) {
    if (!known.includes(form)) return `this language has no ${form}`;
    const wrong = said(text, forms.get(form)?.length === 1);
    if (wrong !== null) return `${form}: ${wrong}`;
  }
  return null;
}


describe("the words", () => {
  it("come in the eight languages", () => {
    expect(Object.keys(MESSAGES).sort()).toEqual([...LANGUAGES].sort());
  });
  for (const tag of LANGUAGES)
    it(`${tag}: every word and none English lacks, each with its holes, its bold marks and the forms its numbers need`, () => {
      const wrong: string[] = [];
      for (const [part, en] of Object.entries(PARTS["en-US"]!)) {
        const words = PARTS[tag]![part as Part];
        for (const key of new Set([...Object.keys(en), ...Object.keys(words)])) {
          const fault = en[key] === undefined ? "not in English" : words[key] === undefined ? "missing" : faultOf(words[key], en[key], tag);
          if (fault !== null) wrong.push(`${key}: ${fault}`);
        }
      }
      expect(wrong).toEqual([]);
    });
  it("a number picks the form its language has for it", () => {
    addWords("cs-CZ", { "post.answers": { one: "{n} odpověď", few: "{n} odpovědi", many: "{n} odpovědi", other: "{n} odpovědí" } });
    const cs = translator("cs-CZ");
    expect([1, 3, 5, 1.5].map((n) => cs("post.answers", { n }))).toEqual(["1 odpověď", "3 odpovědi", "5 odpovědí", "1,5 odpovědi"]);
    expect([1, 2].map((n) => translator("en-US")("post.answers", { n }))).toEqual(["1 answer", "2 answers"]);
    // Whatever shows the number: a word, or a mark-up around it.
    expect(renderToStaticMarkup(speak("en-US").rich("post.answers", { n: createElement("b", null, 1) }) as ReactElement)).toBe("<b>1</b> answer");
    expect([...formsOf("ar-EG").keys()].sort()).toEqual(["few", "many", "one", "other", "two", "zero"]);
  });
  it("each key sits in one part", () => {
    const all = Object.values(PARTS["en-US"]!).flatMap((words) => Object.keys(words));
    expect(all.filter((k, i) => all.indexOf(k) !== i)).toEqual([]);
  });
  it("promises nothing we may not promise", () => {
    const never = /\bcompliant\b|legally safe|age.?checked|checked by adminium|\banonymous(ly)?\b|rechtssicher|geprüft von adminium|\banonym\b/i;
    for (const [tag, words] of Object.entries(MESSAGES)) for (const [k, word] of Object.entries(words)) for (const v of textsOf(word)) expect(never.test(v), `${tag} ${k}: ${v}`).toBe(false);
    for (const [k, word] of Object.entries(EN)) for (const v of textsOf(word)) expect(/ [—–] /.test(v), k).toBe(false);
  });
  it("a language with no words reads English, never a key", () => {
    expect(translator("pt-PT")("nav.home")).toBe("Home");
    expect(fill("{a} {b}", { a: 1 })).toBe("1 {b}");
  });
  it("a day cut short ends its sentence with one full stop", () => {
    expect(fill("Bis {day}. Dann {day}, und {b}.", { day: "27. Jan." })).toBe("Bis 27. Jan. Dann 27. Jan., und {b}.");
    expect(fill("Until {day}.", { day: "27 Jan" })).toBe("Until 27 Jan.");
    const inside = speak("de-DE").rich("common.sentence", { words: speak("de-DE").rich("jn.nextPayment", { price: "19,00 €", day: "Di., 19. Jan." }) });
    expect(renderToStaticMarkup(inside as ReactElement).replace(/<[^>]*>/g, "")).toMatch(/[^.] 19\. Jan\.$/);
    const other = speak("en-US").rich("common.sentence", { words: speak("en-US").rich("jn.nextPayment", { price: "€19.00", day: "Tue 19 Jan" }) });
    expect(renderToStaticMarkup(other as ReactElement).replace(/<[^>]*>/g, "")).toMatch(/19 Jan\.$/);
    expect(renderToStaticMarkup(richly("{name}.", { name: "\u2068Sam Jr.\u2069" }) as ReactElement)).not.toMatch(/\.$/);
    expect(renderToStaticMarkup(richly("Dann am {day}. *Ja {day}.*", { day: "27. Jan." }))).toBe('Dann am <bdi class="num">27. Jan.</bdi> <b>Ja <bdi class="num">27. Jan.</bdi></b>');
  });
});

describe("somebody's words in a sentence of the page", () => {
  it("are held apart where the two run in different directions", () => {
    expect(apart("ar-EG", "Mara")).toBe("\u2068Mara\u2069");
    expect(apart("en-US", "مارا")).toBe("\u2068مارا\u2069");
    expect(apart("en-US", "Mara")).toBe("Mara");
    // What holds such words already runs the page's way.
    expect(apart("ar-EG", "\u2068Mara\u2069 و\u2068Ben\u2069")).toBe("\u2067\u2068Mara\u2069 و\u2068Ben\u2069\u2069");
  });
  it("stand in a list as the language writes one", () => {
    expect(listText("de-DE", ["Hallo", "Atelier"])).toBe("Hallo, Atelier");
    expect(listText("zh-CN", ["甲", "乙", "丙"])).toBe("甲、乙和丙");
    expect(listText("ar-EG", ["Hello", "The Pier"])).toContain("\u2068Hello\u2069");
  });
});
