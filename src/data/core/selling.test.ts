import { describe, expect, it } from "vitest";

import { whyNotForSale } from "./selling.ts";

const level = { name: "Harbour", price: 19, period: "month", active: true, on_shop: true };
const settings = { joining: "open", legal_name: "Mara", address: "Quay 1", email: "mara@harbour.example" };

describe("putting a level on sale", () => {
  it("takes a monthly level of a community that says who sells", () => {
    expect(whyNotForSale(level, settings)).toBeNull();
  });
  it("takes a yearly one, and any while the team lets people in by hand: Adminium starts none before the yes", () => {
    expect(whyNotForSale({ ...level, period: "year" }, settings)).toBeNull();
    expect(whyNotForSale(level, { ...settings, joining: "approval" })).toBeNull();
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
