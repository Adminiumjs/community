import { describe, expect, it } from "vitest";

import { mayApproveByHand, whyNotForSale } from "./selling.ts";

const level = { name: "Harbour", price: 19, period: "month", active: true, on_shop: true };
const settings = { joining: "open", legal_name: "Mara", address: "Quay 1", email: "mara@harbour.example" };

describe("putting a level on sale", () => {
  it("takes a monthly level of a community that says who sells", () => {
    expect(whyNotForSale(level, settings)).toBeNull();
  });
  it("refuses a yearly level as long as Adminium knows no month's notice, and takes it afterwards", () => {
    expect(whyNotForSale({ ...level, period: "year" }, settings)).toBe("yearly");
    expect(whyNotForSale({ ...level, period: "year" }, settings, {}, () => false)).toBeNull();
  });
  it("refuses any level while the team lets people in by hand: somebody could pay before the yes", () => {
    expect(whyNotForSale(level, { ...settings, joining: "approval" })).toBe("approval");
    expect(mayApproveByHand([level])).toBe(false);
    expect(mayApproveByHand([{ ...level, on_shop: 0 }])).toBe(true);
    expect(mayApproveByHand([level], () => false)).toBe(true);
  });
  it("refuses one with no price, and one nobody sells", () => {
    expect(whyNotForSale({ ...level, price: "0.00" }, settings)).toBe("no-price");
    expect(whyNotForSale(level, { ...settings, address: "" })).toBe("no-seller");
  });
  it("refuses one that opens nothing, and any while the terms or the text on withdrawing are missing", () => {
    expect(whyNotForSale(level, settings, { opens: 0 })).toBe("opens-nothing");
    expect(whyNotForSale(level, settings, { opens: 1, texts: false })).toBe("no-texts");
    expect(whyNotForSale(level, settings, { opens: 1, texts: true })).toBeNull();
    // Whoever may not know what is published hears nothing of it.
    expect(whyNotForSale(level, settings, { opens: 1 })).toBeNull();
  });
});
