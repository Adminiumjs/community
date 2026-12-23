/** English and German have every word; an open language has none of its own making; no word sits in two parts. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { EN } from "./en.ts";
import { fill, richly, translator } from "./index.tsx";
import { LANGUAGES } from "./locale.ts";
import { MESSAGES, PARTS } from "./messages.ts";
import { OPEN_LANGUAGES } from "./open.ts";

const holes = (s: string) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join();
const bold = (s: string) => s.match(/\*/g)?.length ?? 0;

describe("the words", () => {
  it("come in the eight languages, English and German finished", () => {
    expect(Object.keys(MESSAGES).sort()).toEqual([...LANGUAGES].sort());
    expect(OPEN_LANGUAGES).not.toContain("en-US");
    expect(OPEN_LANGUAGES).not.toContain("de-DE");
  });
  for (const tag of LANGUAGES)
    it(`${tag}: every key, with its holes and its bold marks`, () => {
      for (const [part, en] of Object.entries(PARTS["en-US"]!)) {
        const words = PARTS[tag]![part as "shared"];
        // Never a word English does not have, whether the language is open or not.
        expect(Object.keys(words).filter((k) => !(k in en)), part).toEqual([]);
        if (!OPEN_LANGUAGES.includes(tag)) expect(Object.keys(en).filter((k) => (words[k] ?? "").trim() === ""), part).toEqual([]);
        expect(Object.entries(words).filter(([k, v]) => holes(v) !== holes(en[k]!) || bold(v) !== bold(en[k]!)).map(([k]) => k), part).toEqual([]);
      }
    });
  it("each key sits in one part", () => {
    const all = Object.values(PARTS["en-US"]!).flatMap((words) => Object.keys(words));
    expect(all.filter((k, i) => all.indexOf(k) !== i)).toEqual([]);
  });
  it("promises nothing we may not promise", () => {
    const never = /\bcompliant\b|legally safe|age.?checked|checked by adminium|\banonymous(ly)?\b|rechtssicher|geprüft von adminium|\banonym\b/i;
    for (const [tag, words] of Object.entries(MESSAGES)) for (const [k, v] of Object.entries(words)) expect(never.test(v), `${tag} ${k}: ${v}`).toBe(false);
    for (const [k, v] of Object.entries(EN)) expect(/ [—–] /.test(v), k).toBe(false);
  });
  it("a language with no words reads English, never a key", () => {
    expect(translator("pt-PT")("nav.home")).toBe("Home");
    expect(fill("{a} {b}", { a: 1 })).toBe("1 {b}");
  });
  it("a day cut short ends its sentence with one full stop", () => {
    expect(fill("Bis {day}. Dann {day}, und {b}.", { day: "27. Jan." })).toBe("Bis 27. Jan. Dann 27. Jan., und {b}.");
    expect(fill("Until {day}.", { day: "27 Jan" })).toBe("Until 27 Jan.");
    expect(renderToStaticMarkup(richly("Dann am {day}. *Ja {day}.*", { day: "27. Jan." }))).toBe('Dann am <bdi class="num">27. Jan.</bdi> <b>Ja <bdi class="num">27. Jan.</bdi></b>');
  });
});
