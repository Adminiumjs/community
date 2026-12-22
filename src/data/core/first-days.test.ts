import { describe, expect, it } from "vitest";

import { firstDays } from "./first-days.ts";

/** 23:30 in Hamburg, on 12 January. */
const NOW = Date.parse("2027-01-12T22:30:00Z");
const ZONE = "Europe/Berlin";

describe("when a level opens and is first charged", () => {
  it("today, when they ask to start now", () => expect(firstDays({}, true, NOW, ZONE)).toEqual({ opens: "2027-01-12", charged: "2027-01-12", freeUntil: null }));
  it("after the fourteen days, when they do not", () => expect(firstDays({ trial_days: 0 }, false, NOW, ZONE)).toEqual({ opens: "2027-01-27", charged: "2027-01-27", freeUntil: null }));
  it("free days run from today either way, and are charged when they end", () => {
    for (const startNow of [true, false]) expect(firstDays({ trial_days: 7 }, startNow, NOW, ZONE)).toEqual({ opens: "2027-01-12", charged: "2027-01-19", freeUntil: "2027-01-19" });
  });
  it("nobody has free days twice", () => expect(firstDays({ trial_days: 7 }, false, NOW, ZONE, true).charged).toBe("2027-01-27"));
});
