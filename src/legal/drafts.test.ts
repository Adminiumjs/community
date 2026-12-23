/** The drafts of the legal texts: what each country's owner starts from, and what none of them may say. */
import { parse } from "@adminiumjs/legal-kit";
import { describe, expect, it } from "vitest";

import { DRAFTS, draftsFor, filled, profileOf } from "./drafts.ts";

const SETTINGS = { name: "Hafenlicht", legal_name: "Hafenlicht GmbH", address: "Musterweg 1, 22765 Hamburg", email: "hallo@community.example", phone: "+49 40 000000", contact_reports: "meldung@community.example", report_days: 5, answers_days: 60 };
const KINDS = ["accessibility", "legal_notice", "privacy", "terms", "withdrawal_info"];

describe("the drafts", () => {
  it("cover every text Adminium asks for, in each of the three countries", () => {
    for (const profile of ["de", "uk", "us"]) expect(draftsFor(profile).map((d) => d.kind).sort(), profile).toEqual(KINDS);
    expect(draftsFor("other")).toEqual([]);
  });
  it("are read by the legal pages' own reader, with no mark left over", () => {
    for (const d of DRAFTS) {
      const text = filled(d, SETTINGS);
      expect(text, `${d.profile} ${d.kind}`).not.toMatch(/[{}]/);
      expect(parse(text).filter((b) => b.kind === "heading").length, `${d.profile} ${d.kind}`).toBeGreaterThan(0);
      expect(text, `${d.profile} ${d.kind}`).not.toMatch(/ [—–] /);
    }
  });
  it("carry the community's own facts, and leave a bracket where it has not said one", () => {
    const [terms, notice] = [draftsFor("de").find((d) => d.kind === "terms")!, draftsFor("de").find((d) => d.kind === "legal_notice")!];
    expect(filled(terms, SETTINGS)).toContain("innerhalb von 5 Tagen");
    expect(filled(notice, SETTINGS)).toContain("meldung@community.example");
    expect(filled(notice, {})).toContain("[Name und Rechtsform]");
  });
  it("exclude no liability for injury, and know no penalty", () => {
    for (const d of DRAFTS) expect(d.body, `${d.profile} ${d.kind}`).not.toMatch(/haftet nicht|keine Haftung|not liable|no liability|I waive|release us|Strafe|penalt/i);
  });
  it("say du in German, but for the law's own withdrawal text", () => {
    for (const d of draftsFor("de").filter((x) => x.kind !== "withdrawal_info")) expect(d.body, d.kind).not.toMatch(/\b(Ihnen|Ihre[mnrs]?|Ihr)\b/);
  });
  it("keep the law's model for the withdrawal information word for word, and say what is ours under a heading of its own", () => {
    const [model, ours] = draftsFor("de").find((d) => d.kind === "withdrawal_info")!.body.split("## Was das für deine Mitgliedschaft heißt");
    // Anlage 1 zu Artikel 246a § 1 Absatz 2 Satz 2 EGBGB, as it stands since 19 June 2026, for a service.
    for (const words of [
      "Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen.",
      "Wenn Sie diese Online-Funktion nutzen, übermitteln wir Ihnen auf einem dauerhaften Datenträger (z. B. durch eine E-Mail) unverzüglich eine Eingangsbestätigung mit Informationen zum Inhalt der Widerrufserklärung sowie dem Datum und der Uhrzeit ihres Eingangs.",
      "einschließlich der Lieferkosten (mit Ausnahme der zusätzlichen Kosten, die sich daraus ergeben, dass Sie eine andere Art der Lieferung als die von uns angebotene, günstigste Standardlieferung gewählt haben), unverzüglich und spätestens binnen vierzehn Tagen",
      "Haben Sie verlangt, dass die Dienstleistungen während der Widerrufsfrist beginnen soll, so haben Sie uns einen angemessenen Betrag zu zahlen",
    ]) expect(model).toContain(words);
    expect(ours).toContain("Du kannst in jedem Fall 14 Tage lang widerrufen");
  });
  it("are those of the law the owner chose, else of the country, else none", () => {
    expect([profileOf({ legal_profile: "uk", country: "DE" }), profileOf({ country: "de" }), profileOf({ country: "US" }), profileOf({ country: "FR" }), profileOf({})]).toEqual(["uk", "de", "us", null, null]);
  });
});
