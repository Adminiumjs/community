import { describe, expect, it } from "vitest";

import { DECISION_STATES, REPORT_REASONS } from "../../manifest/tables/order.ts";
import { usualStep } from "./usual.ts";

describe("the step that is usual here", () => {
  it("is one a decision can take, for every reason somebody may give", () => {
    for (const reason of Object.keys(REPORT_REASONS)) for (const target of ["post", "comment", "card"]) expect([null, ...Object.keys(DECISION_STATES)]).toContain(usualStep(reason, target));
  });
  it("empties a card, bans for intimate pictures, and says nothing where nobody can know", () => {
    expect([usualStep("rude", "card"), usualStep("rude", "post"), usualStep("intimate", "card"), usualStep("other", "post"), usualStep("rude", null)]).toEqual(["card_emptied", "removed", "banned", null, null]);
  });
});
