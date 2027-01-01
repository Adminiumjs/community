/** What we don't know: whole in every language, and about places there are. */
import { describe, expect, it } from "vitest";

import { buildManifest } from "../manifest/build.ts";
import { LOCALES as TAGS } from "../manifest/labels.ts";
import { countryOf, inWords, POINTS, POINTS_BLOCK, pointsFor } from "./points.ts";

const TEXTS = ["title", "does", "why", "choice"] as const;

describe("the open points", () => {
  it("are each named once, in all eight languages, within the length Adminium takes", () => {
    expect(new Set(POINTS.map((p) => p.key)).size).toBe(POINTS.length);
    for (const p of POINTS) {
      expect(p.key).toMatch(/^[a-z][a-z0-9-]*$/);
      expect(p.rev).toBeGreaterThanOrEqual(1);
      expect(["lawyer", "tax"]).toContain(p.ask);
      for (const field of TEXTS) {
        expect(Object.keys(p[field]).sort(), `${p.key} ${field}`).toEqual([...TAGS].sort());
        for (const [tag, text] of Object.entries(p[field])) {
          expect(text!.length, `${p.key} ${field} ${tag}`).toBeLessThanOrEqual(field === "title" ? 120 : 1000);
          expect(text, `${p.key} ${field} ${tag}`).not.toMatch(/\bpenalt|strafe|bu(ß|ss)geld|amende|sanction|bøde|pokut|غرامة|罚款|罰款|—/i);
          expect(text, `${p.key} ${field} ${tag}`).not.toMatch(/no lawyer|kein(en)? anwalt/i);
        }
        expect(p[field]["de-DE"]).not.toBe(p[field]["en-US"]);
      }
      expect(p.where?.length ?? 0).toBeLessThanOrEqual(6);
    }
  });
  it("reach Adminium as the app shows them", () => {
    expect((buildManifest() as unknown as { points: unknown }).points).toEqual(POINTS_BLOCK);
    expect(POINTS_BLOCK.country).toEqual({ table: "settings", column: "country" });
  });
  it("are about a text, an e-mail or a setting there is", () => {
    const m = buildManifest() as unknown as { requiredSchema: { tables: { ref: string; columns: { ref: string }[] }[] }; emailTemplates: { key: string }[]; legal: { kinds: string[] } };
    for (const p of POINTS) for (const where of p.where ?? []) {
      const [kind, name = ""] = where.split(":");
      if (kind === "legal") expect(m.legal.kinds, where).toContain(name);
      else if (kind === "email") expect(m.emailTemplates.map((t) => t.key), where).toContain(name);
      else {
        expect(kind, where).toBe("setting");
        const [table, column] = name.split(".");
        expect(m.requiredSchema.tables.find((t) => t.ref === table)?.columns.map((c) => c.ref), where).toContain(column);
      }
    }
  });
  it("begin with the community's own country, and leave out another's", () => {
    const keys = (c: string | null) => pointsFor(c).here.map((p) => p.key);
    expect(keys("DE")).toEqual(expect.arrayContaining(["withdrawal", "teaching", "legal-notice", "reports"]));
    expect(keys("GB")).toEqual(expect.arrayContaining(["uk-safety", "withdrawal"]));
    expect(keys("GB")).not.toContain("legal-notice");
    expect(keys("US")).toEqual(["us-pictures", "us-copyright", "us-states"]);
    expect(keys("JP")).toEqual([]);
    expect(pointsFor(null).everywhere).toEqual(pointsFor("DE").everywhere);
  });
  it("are read in the language of the page, and take the country as it is written", () => {
    expect([inWords(POINTS[0]!.title, "fr-FR"), inWords(POINTS[0]!.title, "nl-NL")]).toEqual([POINTS[0]!.title["fr-FR"], POINTS[0]!.title["en-US"]]);
    expect([countryOf("at", "de"), countryOf("UK", null), countryOf("", "uk"), countryOf("Germany", "de"), countryOf("", null)]).toEqual(["AT", "GB", "GB", "DE", null]);
  });
});
